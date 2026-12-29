import { join as joinPOSIX } from 'node:path/posix';
import type { LunariaConfig } from '../config/types.ts';
import { encodePath } from '../utils/utils.ts';

export function createGitHostingLinks(repository: LunariaConfig['repository']) {
	const { name, branch, hosting, rootDir } = repository;
	const isGitLab = hosting === 'gitlab';
	/*
	 * We use the POSIX version of `join` so the URLs match what the browser
	 * expects.
	 */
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
