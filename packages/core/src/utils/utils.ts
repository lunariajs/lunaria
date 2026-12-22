import { readFile, stat } from 'node:fs/promises';
import { join as joinPOSIX } from 'node:path/posix';
import type { z } from 'zod';
import type { LunariaConfig } from '../config/types.ts';
import { errorMap } from '../errors/zod-map.ts';

export function isRelative(path: string) {
	return path.startsWith('./') || path.startsWith('../');
}

export function stripTrailingSlash(path: string) {
	return path.replace(/\/+$/, '');
}

export function stringFromFormat(format: string, placeholders: Record<string, string>) {
	let formatResult = format;
	for (const key of Object.keys(placeholders) as Array<keyof typeof placeholders>) {
		formatResult = formatResult.replace(key, placeholders[key] ?? '');
	}
	return formatResult;
}

export function parseWithFriendlyErrors<T extends z.ZodType>(
	schema: T,
	input: z.input<T>,
	message: (issues: string) => string,
): z.output<T> {
	const parsedConfig = schema.safeParse(input, { error: errorMap, reportInput: true });

	if (!parsedConfig.success) {
		const issues = parsedConfig.error.issues.map((i) => `- ${i.message}`).join('\n');
		throw new Error(message(issues));
	}

	return parsedConfig.data;
}

export async function exists(path: string) {
	try {
		await stat(path);
		return true;
	} catch {
		return false;
	}
}

/** Reads a file without the byte order mark some start with, which isn't part of their text. */
export async function readTextFile(path: string) {
	return new TextDecoder().decode(await readFile(path));
}

export function createGitHostingLinks(repository: LunariaConfig['repository']) {
	const { name, branch, hosting, rootDir } = repository;
	const isGitLab = hosting === 'gitlab';
	// We use the POSIX version of `join` to ensure the URLs match what is expected
	// of the browser.
	const url = `https://${joinPOSIX(`${hosting}.com`, name)}`;

	const link = (page: string, ...paths: string[]) =>
		`${url}/${isGitLab ? '-/' : ''}${page}/${encodePath(joinPOSIX(...paths))}`;

	return {
		create: (path: string) =>
			`${link('new', branch)}?${isGitLab ? 'file_name' : 'filename'}=${encodePath(joinPOSIX(rootDir, path))}`,
		source: (path: string) => link('blob', branch, rootDir, path),
		edit: (path: string) => link('edit', branch, rootDir, path),
		history: (path: string, since?: string) =>
			`${link('commits', branch, rootDir, path)}${since ? `?since=${since}` : ''}`,
		clone: () => `${url}.git`,
	};
}

/** Escapes characters like `#` and `%` in a path, but not its slashes. */
export function encodePath(path: string) {
	return path.split('/').map(encodeURIComponent).join('/');
}
