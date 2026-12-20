import type { DictionaryFormat } from '@lunariajs/core';

/** Reads Flutter ARB files, like `app_es.arb`, as Lunaria dictionaries. */
export default function arb(): DictionaryFormat {
	return {
		name: 'arb',
		extensions: ['.arb'],
		parse: (contents) => {
			const file: Record<string, unknown> = JSON.parse(contents.replace(/^\uFEFF/, ''));

			// Keys that start with `@` are metadata.
			return Object.fromEntries(
				Object.entries(file).filter(
					(entry): entry is [string, string] =>
						!entry[0].startsWith('@') && typeof entry[1] === 'string',
				),
			);
		},
		serialize,
	};
}

/**
 * Keeps the metadata of the file. A new file only gets `@@locale`, written like Flutter's `pt_BR`.
 */
function serialize({
	lang,
	dictionary,
	contents,
	source,
}: Parameters<NonNullable<DictionaryFormat['serialize']>>[0]) {
	const indent = /\n([ \t]+)"/.exec(contents ?? source)?.[1] ?? '  ';
	const file: Record<string, unknown> =
		contents === undefined ? {} : JSON.parse(contents.replace(/^\uFEFF/, ''));
	const result: Record<string, unknown> = {};

	for (const [key, value] of Object.entries(file)) {
		// Metadata can also be of the whole file or a section, e.g. `@@locale` and `@_HOME`.
		const name = key.startsWith('@') ? key.slice(1) : key;
		const isRemoved = typeof file[name] === 'string' && typeof dictionary[name] !== 'string';

		if (!isRemoved) result[key] = value;
	}

	if (contents === undefined) result['@@locale'] = lang.replaceAll('-', '_');

	for (const [key, text] of Object.entries(dictionary)) {
		if (typeof text === 'string') result[key] = text;
	}

	// The line breaks in texts are escaped, so these are all between entries.
	const lineBreak = (contents ?? source).includes('\r\n') ? '\r\n' : '\n';

	return `${JSON.stringify(result, null, indent).replaceAll('\n', lineBreak)}${lineBreak}`;
}
