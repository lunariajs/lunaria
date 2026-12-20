import type { DictionaryFormat } from '../types.ts';

export const json: DictionaryFormat = {
	name: 'json',
	extensions: ['.json'],
	parse: (contents) => {
		const dictionary = JSON.parse(contents);

		// `$schema` is for editors, not a text to localize.
		if (typeof dictionary === 'object' && dictionary !== null) delete dictionary.$schema;

		return dictionary;
	},
	serialize: ({ dictionary, contents, source }) => {
		const model = contents ?? source;
		const { $schema } = JSON.parse(model);
		const indent = /\n([ \t]+)"/.exec(model)?.[1] ?? '\t';

		return `${JSON.stringify({ $schema, ...dictionary }, null, indent)}\n`;
	},
};
