import { readFile, stat } from 'node:fs/promises';
import { join as joinPOSIX } from 'node:path/posix';
import type { LunariaConfig } from '../config/types.ts';

export function isRelative(path: string) {
	return path.startsWith('./') || path.startsWith('../');
}

export function isUrl(path: string) {
	return /^https?:\/\//.test(path);
}

export function stripTrailingSlash(path: string) {
	return path.replace(/\/+$/, '');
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

/** Returns the name of a language in itself, like `Español`, or its `lang` if it has none. */
export function getLanguageName(lang: string) {
	try {
		// Without the English fallback, some languages would be named in the computer's language.
		const names = new Intl.DisplayNames([lang, 'en'], { type: 'language', fallback: 'none' });
		const name = names.of(lang);

		return name ? `${name.charAt(0).toLocaleUpperCase(lang)}${name.slice(1)}` : lang;
	} catch {
		// Not every `lang` is a language tag that `Intl` can read.
		return lang;
	}
}

export function createGitHostingLinks(repository: LunariaConfig['repository']) {
	const { name, branch, hosting, rootDir } = repository;
	const isGitLab = hosting === 'gitlab';
	// We use the POSIX version of `join` so the URLs match what the browser
	// expects.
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
