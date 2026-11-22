import { resolve } from 'node:path';
import type { GetTextTranslations } from 'gettext-parser';
import { createJiti } from 'jiti';
import type { DictionaryFormat, OptionalKeys } from '../config/types.ts';
import { InvalidDictionaryStructure, UnsupportedDictionaryFileFormat } from '../errors/errors.ts';
import { DictionarySchema } from './schema.ts';
import type { Dictionary, KeyPath } from './types.ts';

export async function getMissingDictionaryKeys(
	sourceDictionary: { fsPath: string; contents: string },
	localeDictionary: { fsPath: string; contents: string },
	baseDictionaries?: { fsPath: string; contents: string }[],
	optionalKeys?: OptionalKeys,
	configFormats?: DictionaryFormat[],
) {
	const sourceDict = await loadDictionary(
		sourceDictionary.fsPath,
		sourceDictionary.contents,
		configFormats,
	);
	const localeDict = await loadDictionary(
		localeDictionary.fsPath,
		localeDictionary.contents,
		configFormats,
	);

	const parsedSourceDict = DictionarySchema.safeParse(sourceDict);
	if (parsedSourceDict.error) {
		throw new Error(InvalidDictionaryStructure.message(sourceDictionary.fsPath));
	}

	const parsedLocaleDict = DictionarySchema.safeParse(localeDict);
	if (parsedLocaleDict.error) {
		throw new Error(InvalidDictionaryStructure.message(localeDictionary.fsPath));
	}

	const effectiveLocaleDict =
		baseDictionaries && baseDictionaries.length > 0
			? mergeBaseDictionaries(
					parsedLocaleDict.data,
					await Promise.all(
						baseDictionaries.map(async (base) => {
							const baseDict = await loadDictionary(base.fsPath, base.contents, configFormats);
							const parsedBaseDict = DictionarySchema.safeParse(baseDict);

							if (parsedBaseDict.error) {
								throw new Error(InvalidDictionaryStructure.message(base.fsPath));
							}

							return parsedBaseDict.data;
						}),
					),
				)
			: parsedLocaleDict.data;

	return findMissingKeys(optionalKeys, parsedSourceDict.data, effectiveLocaleDict);
}

/**
 * Builds an effective locale dictionary by merging base dictionaries into the locale dictionary.
 * The locale's own keys always take precedence; base dictionaries (in order) fill in the rest.
 * Each base dictionary fills gaps not covered by the locale or by earlier base dictionaries.
 *
 * Used to implement the `merge` field on dictionary file entries, where keys present in a base
 * locale's `lang` count as covered for the target locale. A key is only considered missing if it
 * is absent from the target locale **and** from every base locale in the list.
 *
 * @example
 * // Keys present in `es` are treated as already covered for `es-419`:
 * merge: { 'es-419': ['es'] }
 */
export function mergeBaseDictionaries(localeDict: Dictionary, baseDicts: Dictionary[]): Dictionary {
	return baseDicts.reduce<Dictionary>((acc, base) => deepMergeUnder(acc, base), { ...localeDict });
}

/**
 * Deep-merges `base` into `target`, adding only keys absent from `target`.
 * Keys already present in `target` (at any depth) are never overwritten.
 */
function deepMergeUnder(target: Dictionary, base: Dictionary): Dictionary {
	const result: Dictionary = { ...target };

	for (const key of Object.keys(base)) {
		const baseVal = base[key];
		const targetVal = target[key];

		if (!Object.hasOwn(target, key) && baseVal !== undefined) {
			// Key entirely absent from target — take from base.
			result[key] = baseVal;
		} else if (
			typeof targetVal === 'object' &&
			targetVal !== null &&
			typeof baseVal === 'object' &&
			baseVal !== null
		) {
			// Both are nested dicts — recurse.
			result[key] = deepMergeUnder(targetVal, baseVal);
		}
		// Otherwise target already has a string value — leave it.
	}

	return result;
}

export function findMissingKeys(
	optionalKeys: OptionalKeys | undefined,
	sourceDict: Dictionary,
	localeDict: Dictionary,
) {
	return textsOf(sourceDict)
		.map(([key]) => key)
		.filter((key) => valueAt(localeDict, key) === undefined && !isOptionalKey(optionalKeys, key));
}

function textsOf(dictionary: Dictionary, parents: KeyPath = []): [KeyPath, string][] {
	return Object.entries(dictionary).flatMap(([key, value]) =>
		typeof value === 'object'
			? textsOf(value, [...parents, key])
			: [[[...parents, key], value] satisfies [KeyPath, string]],
	);
}

/** Only own keys count, not inherited ones like `constructor`. */
function valueAt(dictionary: Dictionary | OptionalKeys, key: KeyPath) {
	return key.reduce<unknown>(
		(value, part) =>
			typeof value === 'object' && value !== null && Object.hasOwn(value, part)
				? (value as Record<string, unknown>)[part]
				: undefined,
		dictionary,
	);
}

function isOptionalKey(optionalKeys: OptionalKeys | undefined, path: KeyPath) {
	return path.some((_, index) => valueAt(optionalKeys ?? {}, path.slice(0, index + 1)) === true);
}

const formats: DictionaryFormat[] = [
	{
		name: 'module',
		extensions: ['.js', '.mjs', '.cjs', '.ts', '.mts', '.cts'],
		parse: async (contents, path) => {
			const jiti = createJiti(import.meta.url);
			// The module is evaluated from its contents, which are not always the ones in the file,
			// like when they come from an earlier commit.
			const module = (await jiti.evalModule(contents, { filename: resolve(path) })) as {
				default?: Dictionary;
			};

			return module?.default ?? (module as Dictionary);
		},
	},
	// The parsers of the formats below are loaded when a dictionary first needs them.
	{
		name: 'yaml',
		extensions: ['.yml', '.yaml'],
		parse: async (contents) => (await import('yaml')).parse(contents),
	},
	{
		name: 'json',
		extensions: ['.json'],
		parse: (contents) => {
			const dictionary = JSON.parse(contents);

			// `$schema` is for editors, not a text to localize.
			if (typeof dictionary === 'object' && dictionary !== null) delete dictionary.$schema;

			return dictionary;
		},
	},
	{
		name: 'gettext',
		extensions: ['.po', '.pot'],
		parse: async (contents, path) =>
			parsePoFile((await import('gettext-parser')).po.parse(contents), path),
	},
];

export async function loadDictionary(
	path: string,
	contents: string,
	configFormats: DictionaryFormat[] = [],
) {
	// The last format that reads the file wins. The config's formats come before core's, and later
	// ones before earlier ones.
	const format = [...formats, ...configFormats]
		.reverse()
		.find(({ extensions }) => extensions.some((extension) => path.endsWith(extension)));

	if (!format) throw new Error(UnsupportedDictionaryFileFormat.message(path));
	return format.parse(contents, path);
}

function parsePoFile(parsed: GetTextTranslations, path: string): Dictionary {
	const isTemplate = path.endsWith('.pot');
	const dict: Dictionary = {};

	for (const [context, entries] of Object.entries(parsed.translations)) {
		for (const [msgid, entry] of Object.entries(entries)) {
			if (msgid === '') continue;

			const isFuzzy = entry.comments?.flag?.includes('fuzzy') ?? false;
			const allFormsTranslated = entry.msgstr.length > 0 && entry.msgstr.every((s) => s !== '');

			if (!isTemplate && (isFuzzy || !allFormsTranslated)) continue;

			const value = isTemplate ? msgid : (entry.msgstr[0] as string);

			if (context === '') {
				dict[msgid] = value;
			} else {
				if (!dict[context]) dict[context] = {};
				(dict[context] as Dictionary)[msgid] = value;
			}
		}
	}

	return dict;
}
