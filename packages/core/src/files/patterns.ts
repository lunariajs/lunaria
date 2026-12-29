/**
 * A port of the parts of `path-to-regexp` v6.3.0 used by Lunaria, since newer versions removed
 * the syntax our patterns rely on. It matches file paths instead of URLs, and rejects the patterns
 * that can't build correct paths for other locales.
 *
 * Based on https://github.com/pillarjs/path-to-regexp/tree/v6.3.0
 * Copyright (c) 2014 Blake Embrey (hello@blakeembrey.com) — MIT License.
 */

interface Key {
	name: string | number;
	prefix: string;
	suffix: string;
	pattern: string;
	modifier: string;
}

type Token = string | Key;

type Params = Record<string | number, string | string[]>;

export class PatternError extends TypeError {
	readonly reason: string;
	readonly index: number;

	constructor(reason: string, index: number) {
		super(`${reason} at position ${index}`);
		this.name = 'PatternError';
		this.reason = reason;
		this.index = index;
	}
}

interface LexToken {
	type: 'OPEN' | 'CLOSE' | 'PATTERN' | 'NAME' | 'CHAR' | 'ESCAPED_CHAR' | 'MODIFIER' | 'END';
	index: number;
	value: string;
}

const singleCharTokens: Record<string, LexToken['type']> = {
	'*': 'MODIFIER',
	'+': 'MODIFIER',
	'?': 'MODIFIER',
	'{': 'OPEN',
	'}': 'CLOSE',
};

export function escapeString(str: string) {
	return str.replace(/([.+*?=^!:${}()[\]|/\\])/g, '\\$1');
}

/** Named groups are also capturing. */
function groupKind(str: string, index: number): 'capturing' | 'lookbehind' | 'other' {
	if (str.charAt(index + 1) !== '?') return 'capturing';
	if (str.charAt(index + 2) !== '<') return 'other';
	const next = str.charAt(index + 3);
	return next === '=' || next === '!' ? 'lookbehind' : 'capturing';
}

function lexer(str: string): LexToken[] {
	const tokens: LexToken[] = [];
	let i = 0;

	while (i < str.length) {
		const char = str.charAt(i);

		const type = singleCharTokens[char];
		if (type) {
			tokens.push({ type, index: i, value: char });
			i++;
			continue;
		}

		if (char === '\\') {
			if (i + 1 >= str.length) {
				throw new PatternError('Missing character to escape after "\\"', i);
			}
			tokens.push({ type: 'ESCAPED_CHAR', index: i, value: str.charAt(i + 1) });
			i += 2;
			continue;
		}

		if (char === ':') {
			const name = /^\w*/.exec(str.slice(i + 1))?.[0] ?? '';

			if (!name) {
				throw new PatternError('Missing parameter name after ":"', i);
			}

			tokens.push({ type: 'NAME', index: i, value: name });
			i += name.length + 1;
			continue;
		}

		if (char === '(') {
			let count = 1;
			let pattern = '';
			let j = i + 1;

			if (str.charAt(j) === '?') {
				throw new PatternError('Regular expression cannot start with "?"', j);
			}

			while (j < str.length) {
				if (str.charAt(j) === '\\') {
					pattern += str.charAt(j) + str.charAt(j + 1);
					j += 2;
					continue;
				}

				if (str.charAt(j) === ')') {
					count--;
					if (count === 0) {
						j++;
						break;
					}
				} else if (str.charAt(j) === '(') {
					count++;
					const kind = groupKind(str, j);
					if (kind === 'capturing') {
						throw new PatternError(
							'Capturing groups are not allowed, use a non-capturing group "(?:...)" instead',
							j,
						);
					}
					// Values are checked on their own when building paths, so lookbehinds would always fail.
					if (kind === 'lookbehind') {
						throw new PatternError('Lookbehinds are not allowed', j);
					}
				}

				pattern += str.charAt(j);
				j++;
			}

			if (count) throw new PatternError('Unbalanced parentheses', i);
			if (!pattern) throw new PatternError('Missing regular expression between parentheses', i);

			tokens.push({ type: 'PATTERN', index: i, value: pattern });
			i = j;
			continue;
		}

		tokens.push({ type: 'CHAR', index: i, value: char });
		i++;
	}

	tokens.push({ type: 'END', index: i, value: '' });

	return tokens;
}

function displayToken(token: LexToken) {
	if (token.type === 'NAME') return `:${token.value}`;
	if (token.type === 'PATTERN') return `(${token.value})`;
	if (token.type === 'ESCAPED_CHAR') return `\\${token.value}`;
	return token.value;
}

export function parse(str: string): Token[] {
	const tokens = lexer(str);
	const result: Token[] = [];
	let key = 0;
	let i = 0;
	let path = '';

	const tryConsume = (type: LexToken['type']): string | undefined => {
		const token = tokens[i];
		if (token && token.type === type) {
			i++;
			return token.value;
		}
		return undefined;
	};

	const nextIndex = () => tokens[i]?.index ?? str.length;

	const consumeText = (): string => {
		let text = '';
		while (true) {
			const value = tryConsume('CHAR') || tryConsume('ESCAPED_CHAR');
			if (!value) return text;
			text += value;
		}
	};

	const safePattern = (prefix: string, index: number) => {
		const prev = result.at(-1);
		const prevText = prefix || (typeof prev === 'string' ? prev : '');

		if (typeof prev === 'object' && !prevText) {
			throw new PatternError(
				`Missing text between the parameter "${prev.name}" and the next one`,
				index,
			);
		}

		if (!prevText || prevText.includes('/')) return '[^\\/]+?';
		return `(?:(?!${escapeString(prevText)})[^\\/])+?`;
	};

	const pushPath = () => {
		if (path) result.push(path);
		path = '';
	};

	const pushKey = (token: Key, index: number) => {
		if ((token.modifier === '+' || token.modifier === '*') && !token.prefix && !token.suffix) {
			throw new PatternError(
				`Cannot repeat the parameter "${token.name}" without a prefix or suffix to separate each repetition`,
				index,
			);
		}

		result.push(token);
	};

	while (i < tokens.length) {
		const char = tryConsume('CHAR');
		const paramIndex = nextIndex();
		const name = tryConsume('NAME');
		const pattern = tryConsume('PATTERN');

		if (name || pattern) {
			const prefix = char === '.' || char === '/' ? char : '';
			if (char && !prefix) path += char;

			pushPath();
			pushKey(
				{
					name: name || key++,
					prefix,
					suffix: '',
					pattern: pattern || safePattern(prefix, paramIndex),
					modifier: tryConsume('MODIFIER') || '',
				},
				paramIndex,
			);
			continue;
		}

		const value = char || tryConsume('ESCAPED_CHAR');
		if (value) {
			path += value;
			continue;
		}

		pushPath();

		const openIndex = nextIndex();
		if (tryConsume('OPEN')) {
			const prefix = consumeText();
			const groupParamIndex = nextIndex();
			const name = tryConsume('NAME') || '';
			const pattern = tryConsume('PATTERN') || '';
			const suffix = consumeText();

			const close = tokens[i];
			if (!close || close.type === 'END') {
				throw new PatternError('Missing "}" to close the group', openIndex);
			}
			if (close.type !== 'CLOSE') {
				throw new PatternError(
					`Unexpected "${displayToken(close)}" in a group, which can only contain a prefix, one parameter, and a suffix`,
					close.index,
				);
			}
			i++;

			if (!name && !pattern) {
				throw new PatternError('Groups must contain a parameter', openIndex);
			}

			pushKey(
				{
					name: name || key++,
					pattern: name && !pattern ? safePattern(prefix, groupParamIndex) : pattern,
					prefix,
					suffix,
					modifier: tryConsume('MODIFIER') || '',
				},
				groupParamIndex,
			);
			continue;
		}

		const token = tokens[i];
		if (!token || token.type === 'END') {
			i++;
			continue;
		}

		// Only modifiers and stray closing braces can be left here.
		throw new PatternError(
			`Unexpected "${displayToken(token)}", escape it with a backslash to match it literally`,
			token.index,
		);
	}

	return result;
}

export function match(tokens: Token[]) {
	const keys = tokens.filter((token) => typeof token !== 'string');
	const route = tokens.map((token) => {
		if (typeof token === 'string') return escapeString(token);

		const { pattern, modifier } = token;
		const prefix = escapeString(token.prefix);
		const suffix = escapeString(token.suffix);

		if (!prefix && !suffix) return `(${pattern})${modifier}`;
		if (!isRepeated(token)) return `(?:${prefix}(${pattern})${suffix})${modifier}`;

		return `(?:${prefix}((?:${pattern})(?:${suffix}${prefix}(?:${pattern}))*)${suffix})${modifier === '*' ? '?' : ''}`;
	});
	const regexp = new RegExp(`^${route.join('')}$`);

	return (path: string) => {
		const result = regexp.exec(path);
		if (!result) return undefined;

		const params: Params = Object.create(null);

		for (const [index, key] of keys.entries()) {
			const value = result[index + 1];
			if (value === undefined) continue;

			// Repeated values are matched as `value(suffix + prefix + value)*`, so that's the separator.
			params[key.name] = isRepeated(key) ? value.split(key.suffix + key.prefix) : value;
		}

		return params;
	};
}

export function compile(tokens: Token[]) {
	const parts = tokens.map((token) =>
		typeof token === 'string'
			? token
			: { key: token, regexp: new RegExp(`^(?:${token.pattern})$`) },
	);

	return (params: Params) => {
		let path = '';

		for (const part of parts) {
			if (typeof part === 'string') {
				path += part;
				continue;
			}

			const { key, regexp } = part;
			const value = params[key.name];
			const values = [value ?? []].flat();

			if (Array.isArray(value) && !isRepeated(key)) {
				throw new TypeError(`Expected "${key.name}" to not repeat, but got an array`);
			}

			if (values.length === 0 && !['?', '*'].includes(key.modifier)) {
				const expected = value ? 'not be empty' : `be ${isRepeated(key) ? 'an array' : 'a string'}`;
				throw new TypeError(`Expected "${key.name}" to ${expected}`);
			}

			for (const item of values) {
				if (!regexp.test(item)) {
					throw new TypeError(
						`Expected "${key.name}" to match "${key.pattern}", but got "${item}"`,
					);
				}

				path += key.prefix + item + key.suffix;
			}
		}

		return path;
	};
}

function isRepeated({ modifier }: Key) {
	return modifier === '*' || modifier === '+';
}
