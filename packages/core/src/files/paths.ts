import type { LunariaConfig, Pattern } from '../config/types.ts';
import {
	InvalidFilesPattern,
	InvalidPatternSyntax,
	MismatchedPatternParameters,
	PathNotMatched,
} from '../errors/errors.ts';
import { compile, escapeString, match, PatternError, parse } from './patterns.ts';
import type { PathResolver } from './types.ts';

/**
 * Prefers the longest name, like `@langTag` over `@lang`. `origins` has the original index of each
 * character, so errors can point to what the user wrote.
 */
function replacePlaceholders(pattern: string, placeholders: Record<string, string>) {
	const keys = Object.keys(placeholders).sort((a, b) => b.length - a.length);
	const origins: number[] = [];
	let result = '';
	let index = 0;

	while (index < pattern.length) {
		// Escaped characters are copied as-is, so `\@lang` isn't replaced.
		if (pattern.charAt(index) === '\\') {
			const escaped = pattern.slice(index, index + 2);
			result += escaped;
			origins.push(...Array.from({ length: escaped.length }, (_, i) => index + i));
			index += escaped.length;
			continue;
		}

		const key = keys.find((key) => pattern.startsWith(key, index));

		if (key) {
			const replacement = placeholders[key] ?? '';
			result += replacement;
			origins.push(...new Array(replacement.length).fill(index));
			index += key.length;
			continue;
		}

		result += pattern.charAt(index);
		origins.push(index);
		index++;
	}

	origins.push(pattern.length);

	return { result, origins };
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

		// An invalid regular expression in a parameter, like `:name([a-z)`.
		if (error instanceof SyntaxError) {
			throw new Error(InvalidPatternSyntax(original, error.message));
		}

		throw error;
	}
}

export function createPathResolver(
	pattern: Pattern,
	sourceLocale: LunariaConfig['sourceLocale'],
	locales: LunariaConfig['locales'],
): PathResolver {
	// Every locale has the same ones, which validation ensures.
	const parameterNames = Object.keys(sourceLocale.parameters ?? {});

	// Longest first, so `pt-BR` matches before `pt`. Without values, there is an empty alternative,
	// since a parameter's regex can't be empty.
	const placeholders = (of: LunariaConfig['sourceLocale'][]) => {
		const values = (value: (locale: LunariaConfig['sourceLocale']) => string) =>
			of
				.map(value)
				.sort((a, b) => b.length - a.length)
				.map(escapeString)
				.join('|') || '|';

		return Object.fromEntries([
			['@lang', `:lang(${values(({ lang }) => lang)})`],
			['@path', ':path(.*)'],
			...parameterNames.map((name) => [
				`@${name}`,
				`:${name}(${values(({ parameters }) => parameters?.[name] ?? '')})`,
			]),
		]);
	};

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

	// Paths are built from the values matched by the other pattern, so both need the same parameters,
	// except for `lang` and custom parameters, which come from the target locale's configuration.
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
		// With `docs/@path` and `docs/@lang/@path`, a localized path matches both.
		isSourcePath: (path: string) => !!source.match(path) && !localized.match(path),
		isLocalesPath: (path: string) => !!localized.match(path),
		toPath: (fromPath: string, toLang: string) => {
			const params = localized.match(fromPath) ?? source.match(fromPath);

			if (!params) {
				const displayPattern =
					typeof pattern === 'string'
						? pattern
						: `${pattern.source} (source) - ${pattern.locales} (locales)`;
				throw new Error(PathNotMatched(fromPath, displayPattern));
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
