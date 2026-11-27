import { resolve } from 'node:path';
import { createJiti } from 'jiti';
import type { DictionaryFormat, OptionalKeys } from '../config/types.ts';
import {
	DictionaryNotRead,
	InvalidDictionaryStructure,
	UnsupportedDictionaryFileFormat,
} from '../errors/errors.ts';
import { DictionarySchema } from './schema.ts';
import type { Dictionary, KeyPath } from './types.ts';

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
];

export async function readDictionary(
	path: string,
	contents: string,
	configFormats?: DictionaryFormat[],
) {
	const parsed = DictionarySchema.safeParse(await loadDictionary(path, contents, configFormats));
	if (parsed.error) throw new Error(InvalidDictionaryStructure(path));

	return parsed.data;
}

/** The locale's own keys always win. Base dictionaries, in order, fill in the rest. */
export function mergeBaseDictionaries(localeDict: Dictionary, baseDicts: Dictionary[]): Dictionary {
	return baseDicts.reduce<Dictionary>((acc, base) => deepMergeUnder(acc, base), { ...localeDict });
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

export function getDictionaryKeys(dictionary: Dictionary, optionalKeys?: OptionalKeys) {
	return textsOf(dictionary).map(([key, text]) => ({
		key,
		text,
		optional: isOptionalKey(optionalKeys, key),
	}));
}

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

	if (!format) throw new Error(UnsupportedDictionaryFileFormat(path));

	try {
		return await format.parse(contents, path);
	} catch (error) {
		// A parser tells what is wrong, but rarely in which file.
		throw new Error(
			DictionaryNotRead(path, format.name, error instanceof Error ? error.message : String(error)),
			{ cause: error },
		);
	}
}

function deepMergeUnder(target: Dictionary, base: Dictionary): Dictionary {
	const result: Dictionary = { ...target };

	for (const key of Object.keys(base)) {
		const baseVal = base[key];
		const targetVal = target[key];

		if (!Object.hasOwn(target, key) && baseVal !== undefined) {
			result[key] = baseVal;
		} else if (
			typeof targetVal === 'object' &&
			targetVal !== null &&
			typeof baseVal === 'object' &&
			baseVal !== null
		) {
			result[key] = deepMergeUnder(targetVal, baseVal);
		}
	}

	return result;
}

function textsOf(dictionary: Dictionary, parents: KeyPath = []): [KeyPath, string][] {
	return Object.entries(dictionary).flatMap(([key, value]) =>
		typeof value === 'object' ? textsOf(value, [...parents, key]) : [[[...parents, key], value]],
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
