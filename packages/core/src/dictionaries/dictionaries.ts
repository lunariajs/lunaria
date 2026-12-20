import type { OptionalKeys } from '../config/types.ts';
import {
	DictionaryNotRead,
	InvalidDictionaryStructure,
	UnsupportedDictionaryFileFormat,
} from '../errors/errors.ts';
import { json } from './formats/json.ts';
import { module } from './formats/module.ts';
import { yaml } from './formats/yaml.ts';
import { DictionarySchema } from './schema.ts';
import type { Dictionary, DictionaryFormat, KeyPath } from './types.ts';

const formats = [module, yaml, json];

export async function readDictionary(
	path: string,
	contents: string,
	configFormats?: DictionaryFormat[],
) {
	const format = findFormat(path, configFormats);
	if (!format) throw new Error(UnsupportedDictionaryFileFormat(path));

	let dictionary: unknown;
	try {
		dictionary = await format.parse(contents, path);
	} catch (error) {
		throw new Error(
			DictionaryNotRead(path, format.name, error instanceof Error ? error.message : String(error)),
			{ cause: error },
		);
	}

	const parsed = DictionarySchema.safeParse(dictionary);
	if (parsed.error) throw new Error(InvalidDictionaryStructure(path));

	return parsed.data;
}

/** Later formats win, and the config's come after core's. */
export function findFormat(path: string, configFormats: DictionaryFormat[] = []) {
	return allFormats(configFormats).findLast(({ extensions }) =>
		extensions.some((extension) => path.endsWith(extension)),
	);
}

export function allFormats(configFormats: DictionaryFormat[]) {
	return [...formats, ...configFormats];
}

/** The locale's own keys always win. Base dictionaries fill in the rest, in order. */
export function mergeBaseDictionaries(localeDict: Dictionary, baseDicts: Dictionary[]): Dictionary {
	return baseDicts.reduce((merged, base) => deepMergeUnder(merged, base), localeDict);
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

function deepMergeUnder(target: Dictionary, base: Dictionary): Dictionary {
	const result: Dictionary = { ...target };

	for (const [key, baseValue] of Object.entries(base)) {
		const value = target[key];

		if (!Object.hasOwn(target, key)) result[key] = baseValue;
		else if (typeof value === 'object' && typeof baseValue === 'object') {
			result[key] = deepMergeUnder(value, baseValue);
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
export function valueAt(dictionary: Dictionary | OptionalKeys, key: KeyPath) {
	return key.reduce<Dictionary | OptionalKeys | string | boolean | undefined>(
		(value, part) =>
			typeof value === 'object' && Object.hasOwn(value, part) ? value[part] : undefined,
		dictionary,
	);
}

function isOptionalKey(optionalKeys: OptionalKeys | undefined, path: KeyPath) {
	return path.some((_, index) => valueAt(optionalKeys ?? {}, path.slice(0, index + 1)) === true);
}
