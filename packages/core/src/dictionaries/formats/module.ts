import { resolve } from 'node:path';
import { createJiti } from 'jiti';
import type { Dictionary, DictionaryFormat } from '../types.ts';

export const module: DictionaryFormat = {
	name: 'module',
	extensions: ['.js', '.mjs', '.cjs', '.ts', '.mts', '.cts'],
	parse: async (contents, path) => {
		// With a cache, earlier versions could be used in place of the current files.
		const jiti = createJiti(import.meta.url, { moduleCache: false });
		// The contents can be from an earlier commit, so we can't import the file.
		const module = (await jiti.evalModule(contents, {
			filename: resolve(path),
			async: true,
		})) as { default?: Dictionary };

		return module?.default ?? (module as Dictionary);
	},
	serialize,
};

/**
 * Replaces the object the file exports, and keeps the code around it. A module of named exports
 * gets named exports again, and a CommonJS one `module.exports`.
 */
function serialize({
	path,
	dictionary,
	contents,
	source,
}: Parameters<NonNullable<DictionaryFormat['serialize']>>[0]) {
	const model = contents ?? source;
	// Without its strings and comments, which can have braces and code too.
	const code = model.replace(
		/(["'])(?:\\[\s\S]|(?!\1)[^\\\n])*\1|`(?:\\[\s\S]|[^\\`])*`|\/\/.*|\/\*[\s\S]*?\*\//g,
		(match) => '#'.repeat(match.length),
	);
	const unit = /\n([ \t]+)\S/.exec(code)?.[1] ?? '\t';
	// Single quotes, unless the file mostly has double ones.
	const quote = (model.match(/"/g)?.length ?? 0) > (model.match(/'/g)?.length ?? 0) ? '"' : "'";

	// The object after `export default` or `module.exports =`, maybe given to a function.
	const opening =
		/\b(?:export\s+default|module\.exports\s*=)\s*(?:[\w$.]+\s*(?:<[^>]*>)?\s*\(\s*)?\{/.exec(code);
	const start = opening ? opening.index + opening[0].length - 1 : -1;
	const end = start === -1 ? -1 : closingBrace(start);

	if (end !== -1) {
		const indent = /^[ \t]*/.exec(model.slice(model.lastIndexOf('\n', start) + 1))?.[0] ?? '';
		return model.slice(0, start) + object(dictionary, indent) + model.slice(end + 1);
	}

	const firstExport = /^export\s+(?:const|let|var)\s/m.exec(code);
	if (firstExport) {
		const exports = Object.entries(dictionary).map(
			([name, value]) =>
				`export const ${name} = ${typeof value === 'string' ? quoted(value) : object(value, '')};`,
		);

		return `${model.slice(0, firstExport.index)}${exports.join('\n')}\n`;
	}

	const isCommonJs =
		/\.c[jt]s$/.test(path) || /\b(?:module\.exports|exports\.[\w$]+)\s*=/.test(code);

	return `${isCommonJs ? 'module.exports =' : 'export default'} ${object(dictionary, '')};\n`;

	function object(texts: Dictionary, indent: string): string {
		const entries = Object.entries(texts).map(([name, value]) => {
			const key = /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(name) ? name : quoted(name);
			const text = typeof value === 'string' ? quoted(value) : object(value, `${indent}${unit}`);

			return `${indent}${unit}${key}: ${text},`;
		});

		return entries.length > 0 ? `{\n${entries.join('\n')}\n${indent}}` : '{}';
	}

	/** Uses the other quotes when that saves escaping the text, like most formatters. */
	function quoted(text: string) {
		const other = quote === "'" ? '"' : "'";
		const like = text.includes(quote) && !text.includes(other) ? other : quote;
		const escaped = JSON.stringify(text)
			.slice(1, -1)
			.replace(/\\"/g, '"')
			.replaceAll(like, `\\${like}`);

		return `${like}${escaped}${like}`;
	}

	function closingBrace(from: number) {
		let depth = 0;

		for (let index = from; index < code.length; index++) {
			if (code[index] === '{') depth++;
			else if (code[index] === '}' && --depth === 0) return index;
		}

		return -1;
	}
}
