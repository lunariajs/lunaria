import type { Locale, Pattern } from '../config/types.ts';
import {
	InvalidFilesPattern,
	InvalidPatternSyntax,
	MismatchedPatternParameters,
	PathNotMatched,
} from '../errors/errors.ts';
import { compile, escapeString, match, PatternError, parse } from './patterns.ts';
import type { PathResolver } from './types.ts';

/** Returns the replaced pattern, and the original position of each character for errors. */
function replacePlaceholders(pattern: string, placeholders: Record<string, string>) {
	// The longest names come first, e.g. `@langTag` before `@lang`.
	const names = Object.keys(placeholders).sort((a, b) => b.length - a.length);
	// Escaped characters are matched too, so `\@lang` isn't replaced.
	const parts = [...pattern.matchAll(new RegExp(`\\\\.|${names.join('|')}|.`, 'gs'))].map(
		({ 0: text, index }) => ({ text: placeholders[text] ?? text, index }),
	);

	return {
		result: parts.map(({ text }) => text).join(''),
		origins: parts.flatMap(({ text, index }) => new Array<number>(text.length).fill(index)),
	};
}

function preparePattern(
	original: string,
	placeholders: Record<string, string>,
	validNames: string[],
) {
	const { result: pattern, origins } = replacePlaceholders(original, placeholders);

	try {
		const tokens = parse(pattern);

		const hasValidParameter = tokens.some(
			(token) =>
				typeof token !== 'string' &&
				typeof token.name === 'string' &&
				validNames.includes(token.name),
		);

		if (!hasValidParameter) {
			throw new Error(InvalidFilesPattern(original));
		}

		const names = tokens.flatMap((token) => (typeof token === 'string' ? [] : [token.name]));

		return { pattern, names, match: match(tokens), compile: compile(tokens) };
	} catch (error) {
		if (error instanceof PatternError) {
			const index = origins[error.index] ?? original.length;
			throw new Error(InvalidPatternSyntax(original, error.reason, index));
		}

		// Invalid regular expression in a parameter, e.g. `:name([a-z)`.
		if (error instanceof SyntaxError) {
			throw new Error(InvalidPatternSyntax(original, error.message));
		}

		throw error;
	}
}

export function createPathResolver(
	pattern: Pattern,
	sourceLocale: Locale,
	locales: Locale[],
): PathResolver {
	// All locales have the same parameters.
	const parameterNames = Object.keys(sourceLocale.parameters ?? {});

	// Sorted so `pt-BR` is tried before `pt`. A parameter's regex can't be empty.
	const anyOf = (values: string[]) =>
		values
			.sort((a, b) => b.length - a.length)
			.map(escapeString)
			.join('|') || '|';

	const placeholders = (patternLocales: Locale[]) =>
		Object.fromEntries([
			['@lang', `:lang(${anyOf(patternLocales.map(({ lang }) => lang))})`],
			['@path', ':path(.*)'],
			...parameterNames.map((name) => [
				`@${name}`,
				`:${name}(${anyOf(patternLocales.map(({ parameters }) => parameters?.[name] ?? ''))})`,
			]),
		]);

	// A pattern needs at least one of these.
	const validNames = ['lang', 'path', ...parameterNames];
	const source = preparePattern(
		typeof pattern === 'string' ? pattern : pattern.source,
		placeholders([sourceLocale]),
		validNames,
	);
	const localized = preparePattern(
		typeof pattern === 'string' ? pattern : pattern.locales,
		placeholders(locales),
		validNames,
	);

	// Other parameters come from the path, so both patterns need them.
	if (typeof pattern !== 'string') {
		const fromConfig = new Set<string | number>(['lang', ...parameterNames]);
		const sourceOnly = source.names.find(
			(name) => !fromConfig.has(name) && !localized.names.includes(name),
		);
		const localesOnly = localized.names.find(
			(name) => !fromConfig.has(name) && !source.names.includes(name),
		);
		const mismatch = sourceOnly ?? localesOnly;

		if (mismatch !== undefined) {
			const parameter =
				typeof mismatch === 'string' ? `\`:${mismatch}\`` : `unnamed parameter ${mismatch + 1}`;
			throw new Error(
				MismatchedPatternParameters(
					pattern.source,
					pattern.locales,
					parameter,
					sourceOnly !== undefined ? 'source' : 'locales',
				),
			);
		}
	}

	const parametersOf = new Map(
		[sourceLocale, ...locales].map(({ lang, parameters }) => [lang, parameters]),
	);
	const localeLangs = new Set(locales.map(({ lang }) => lang));

	return {
		// Both patterns can match, e.g. `docs/@path` and `docs/@lang/@path`.
		isSourcePath: (path: string) => !!source.match(path) && !localized.match(path),
		isLocalesPath: (path: string) => !!localized.match(path),
		toPath: (fromPath: string, toLang: string) => {
			const params = localized.match(fromPath) ?? source.match(fromPath);

			if (!params) {
				throw new Error(PathNotMatched(fromPath, describePattern(pattern)));
			}

			return (localeLangs.has(toLang) ? localized : source).compile({
				...params,
				...parametersOf.get(toLang),
				lang: toLang,
			});
		},
		sourcePattern: source.pattern,
		localesPattern: localized.pattern,
	};
}

export function describePattern(pattern: Pattern) {
	if (typeof pattern === 'string') return pattern;

	return `${pattern.source} (source) - ${pattern.locales} (locales)`;
}
