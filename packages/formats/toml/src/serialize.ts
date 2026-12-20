import type { Dictionary, DictionaryFormat } from '@lunariajs/core';

/**
 * Writes the whole file again, without its comments.
 * The dashboard runs this function in the browser from its source alone, so it can't use anything
 * outside of its own body.
 */
export function serialize({
	dictionary,
	contents,
	source,
}: Parameters<NonNullable<DictionaryFormat['serialize']>>[0]) {
	const model = contents ?? source;
	const lineBreak = model.includes('\r\n') ? '\r\n' : '\n';
	const isLiteral =
		(model.match(/=[ \t]*'/g)?.length ?? 0) > (model.match(/=[ \t]*"/g)?.length ?? 0);

	// The texts outside a table come first, as they'd belong to the table before them otherwise.
	const tables = new Map<string, string[]>([['[]', []]]);
	addTexts(dictionary, []);

	const blocks = [...tables].flatMap(([table, lines]) => {
		const key: string[] = JSON.parse(table);
		if (lines.length === 0) return [];

		return [key.length > 0 ? [`[${key.map(quotedKey).join('.')}]`, ...lines] : lines];
	});

	return `${blocks.map((lines) => lines.join('\n')).join('\n\n')}\n`.replaceAll('\n', lineBreak);

	function addTexts(group: Dictionary, parents: string[]) {
		for (const [name, value] of Object.entries(group)) {
			if (typeof value !== 'string') {
				addTexts(value, [...parents, name]);
				continue;
			}

			const table = JSON.stringify(parents);
			const lines = tables.get(table) ?? [];
			lines.push(`${quotedKey(name)} = ${quotedText(value)}`);
			tables.set(table, lines);
		}
	}

	function quotedKey(name: string) {
		return /^[\w-]+$/.test(name) ? name : quotedText(name, false);
	}

	function quotedText(text: string, canSpread = true) {
		// A literal string has no escapes.
		if (isLiteral && canSpread && !/'|(?!\t)\p{Cc}/u.test(text)) return `'${text}'`;

		const escapes: Record<string, string> = {
			'\b': '\\b',
			'\t': '\\t',
			'\n': '\\n',
			'\f': '\\f',
			'\r': '\\r',
			'"': '\\"',
			'\\': '\\\\',
		};
		const escaped = (character: string) =>
			escapes[character] ??
			`\\u${character.charCodeAt(0).toString(16).padStart(4, '0').toUpperCase()}`;

		// A text with Windows line breaks would read back with them, so it keeps its escapes instead.
		if (canSpread && text.includes('\n') && lineBreak === '\n') {
			return `"""\n${text.replace(/\\|(?![\t\n])\p{Cc}|"(?="|$)/gu, escaped)}"""`;
		}

		return `"${text.replace(/[\\"\p{Cc}]/gu, escaped)}"`;
	}
}
