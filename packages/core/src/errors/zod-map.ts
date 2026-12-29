/**
 * This is a modified version of Starlight's error map (which itself is a modified version of Astro's).
 * Source: https://github.com/withastro/starlight/blob/main/packages/starlight/src/utils/error-map.ts
 */

import { locales, type z } from 'zod';

const zodErrorMap = locales.en().localeError;

export const errorMap: z.core.$ZodErrorMap = (issue) => {
	const path = (issue.path ?? []).join('.');

	if (issue.code === 'invalid_union' && issue.errors.length > 0) {
		/*
		 * Type and literal errors for keys that are common across ALL union types are combined into
		 * one. For example, a union between `{ key: z.literal('tutorial') }` and
		 * `{ key: z.literal('blog') }` raises this single error when `key` does not match.
		 * > Did not match union.
		 * > key: Expected `'tutorial' | 'blog'`, received 'foo'
		 */
		const unionErrors = issue.errors.flat();
		const typeErrors = Map.groupBy(
			unionErrors.filter((error) => error.code === 'invalid_type'),
			(error) => [path, ...error.path].join('.'),
		);
		const details = [...typeErrors]
			// Leave out a type error that isn't common to ALL union types, since it can be confusing noise.
			.filter(([, errors]) => errors.length === unionErrors.length)
			.map(([key, errors]) => {
				const message = typeMessage(
					issue.input,
					errors.map(({ expected }) => expected),
					errors[0]?.message,
				);

				// Avoid printing the key again if it's a base error.
				return `> ${key === path ? message : prefix(key, message)}`;
			});

		if (details.length > 0) return [prefix(path, 'Did not match union.'), ...details].join('\n');

		const shapes: string[] = [];

		for (const errors of issue.errors) {
			const shape: string[] = [];

			for (const error of errors) {
				// A nested union shows its own error instead.
				if (error.code === 'invalid_union') {
					return errorMap({ ...error, input: error.input, path: [path, ...error.path] });
				}

				const key = error.path.join('.').replace(path, '').replace(/^\./, '');

				// An expected type of `never` is noisy and not helpful, so it's skipped.
				if (error.code === 'invalid_type' && error.expected !== 'never') {
					shape.push(key ? `${key}: ${error.expected}` : error.expected);
				} else if (error.code === 'custom') {
					shape.push(key);
				}
			}

			// A single type without a key is probably a literal, like `['string']`, not an object.
			if (shape.length === 1 && !shape[0]?.includes(':')) shapes.push(shape.join(''));
			else if (shape.length > 0) shapes.push(`{ ${shape.join('; ')} }`);
		}

		return [
			prefix(path, 'Did not match union.'),
			...(shapes.length > 0
				? [`> Expected type \`${shapes.join(' | ')}\``, `> Received \`${stringify(issue.input)}\``]
				: []),
		].join('\n');
	}

	if (issue.code === 'invalid_type') {
		return prefix(path, typeMessage(issue.input, [issue.expected], issue.message));
	}

	// Zod's own message doesn't include the path.
	const message = issue.message ?? zodErrorMap(issue);
	if (!message) return;

	return prefix(path, typeof message === 'string' ? message : message.message);
};

function typeMessage(input: unknown, expected: string[], message: string | undefined) {
	if (input === undefined) return message ?? 'Required';

	return `Expected type \`${[...new Set(expected)].map(stringify).join(' | ')}\`, received \`${stringify(typeName(input))}\``;
}

function prefix(key: string, message: string) {
	return key ? `${key}: ${message}` : message;
}

function stringify(value: unknown) {
	return JSON.stringify(value, null, 1).replace(/\n\s*/g, ' ');
}

/** Uses the same names as Zod. */
function typeName(value: unknown) {
	if (Number.isNaN(value)) return 'NaN';
	if (Array.isArray(value)) return 'array';
	if (value === null) return 'null';
	if (typeof value !== 'object' || Object.getPrototypeOf(value) === Object.prototype) {
		return typeof value;
	}

	return value.constructor?.name ?? 'object';
}
