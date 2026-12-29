import { readFile } from 'node:fs/promises';
import { isAbsolute, relative, sep } from 'node:path';

export function isUrl(path: string) {
	return /^https?:\/\//.test(path);
}

export function stripTrailingSlash(path: string) {
	return path.replace(/\/+$/, '');
}

/** Checks if an absolute path is a directory or inside of it. */
export function isInside(directory: string, path: string) {
	const fromDirectory = relative(directory, path);

	return (
		fromDirectory !== '..' && !fromDirectory.startsWith(`..${sep}`) && !isAbsolute(fromDirectory)
	);
}

/** Removes the byte order mark. */
export async function readTextFile(path: string) {
	return new TextDecoder().decode(await readFile(path));
}

/** Returns the name of a language in itself, e.g. `Español`. */
export function getLanguageName(lang: string) {
	try {
		// Without English, some names would use the machine's language.
		const names = new Intl.DisplayNames([lang, 'en'], { type: 'language', fallback: 'none' });
		const name = names.of(lang);

		return name ? `${name.charAt(0).toLocaleUpperCase(lang)}${name.slice(1)}` : lang;
	} catch {
		// Invalid language tag.
		return lang;
	}
}

/** Escapes a path for a URL, except for its slashes. */
export function encodePath(path: string) {
	return path.split('/').map(encodeURIComponent).join('/');
}
