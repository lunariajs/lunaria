import type { DictionaryFormat } from '@lunariajs/core';
import { parse, type TomlTable } from 'smol-toml';
import { serialize } from './serialize.ts';

/** Reads TOML files as Lunaria dictionaries. */
export default function toml(): DictionaryFormat {
	return {
		name: 'toml',
		extensions: ['.toml'],
		parse: (contents, path) => {
			const dictionary = parse(contents);
			checkTable(dictionary, [], path);

			// The parsed tables have no prototype, so we copy them as plain objects.
			return JSON.parse(JSON.stringify(dictionary));
		},
		serialize,
	};
}

function checkTable(table: TomlTable, parents: string[], path: string) {
	for (const [name, value] of Object.entries(table)) {
		if (typeof value === 'string') continue;

		const key = [...parents, name].join('.');
		if (Array.isArray(value)) {
			throw new Error(
				`The TOML file \`${path}\` has a list at \`${key}\`, which isn't a text. Lunaria reads strings and tables only.`,
			);
		}
		if (typeof value !== 'object' || value instanceof Date) {
			throw new Error(
				`The TOML file \`${path}\` has a value at \`${key}\` that isn't a text, \`${String(value)}\`. Write it as a string, in quotes.`,
			);
		}

		checkTable(value, [...parents, name], path);
	}
}
