import type { Dictionary, DictionaryFormat } from '../types.ts';

export const yaml: DictionaryFormat = {
	name: 'yaml',
	extensions: ['.yml', '.yaml'],
	// Only projects with a YAML dictionary load the parser.
	parse: async (contents) => (await import('yaml')).parse(contents),
	serialize: ({ dictionary, contents, source }) => {
		const unit = /\n( +)\S/.exec(contents ?? source)?.[1] ?? '  ';

		return `${lines(dictionary, '').join('\n')}\n`;

		function lines(texts: Dictionary, indent: string): string[] {
			return Object.entries(texts).flatMap(([name, value]) =>
				typeof value === 'string'
					? [`${indent}${quoted(name)}: ${quoted(value)}`]
					: [`${indent}${quoted(name)}:`, ...lines(value, `${indent}${unit}`)],
			);
		}

		function quoted(text: string) {
			// Line breaks and other control characters only have escapes in double quotes.
			if (/\p{Cc}/u.test(text)) return JSON.stringify(text);

			const isPlain =
				/^[\p{L}\p{N}_][^:#{}[\],]*$/u.test(text) &&
				text === text.trim() &&
				!/^(?:true|false|yes|no|on|off|null|y|n|~|[\d.+-]+(?:e[\d+-]+)?|0x[\da-f]+|0o[0-7]+)$/i.test(
					text,
				);

			return isPlain ? text : `'${text.replaceAll("'", "''")}'`;
		}
	},
};
