import { encodePath, isUrl } from '../../utils/utils.ts';
import type { DashboardOptions } from '../types.ts';

export function collapsePath(path: string, basesToHide: string[]) {
	return basesToHide.reduce((collapsedPath, base) => collapsedPath.replace(base, ''), path);
}

/** Returns the first folder of a path, or `.` if there's none. */
export function topFolder(path: string) {
	return path.includes('/') ? path.slice(0, path.indexOf('/')) : '.';
}

export function groupByFolder<File>(files: readonly File[], folderOf: (file: File) => string) {
	// Files without a folder come first.
	return [...Map.groupBy(files, folderOf)].sort(
		([a], [b]) => Number(b === '.') - Number(a === '.'),
	);
}

/** Returns the start of a page's links, and its link to the overview. */
export function rootLinks(pagePath: string, url?: string) {
	if (url !== undefined) {
		return { root: url.replace(/\/?(\/index\.html)?$/, '/'), home: url };
	}

	const root = '../'.repeat(pagePath.split('/').length - 1);
	return { root, home: root || './' };
}

/** Keeps the page from replacing the locale's page or leaving the dashboard. */
export function filePagePath(lang: string, sourcePath: string) {
	const path = sourcePath.replaceAll('../', '_/');

	return `${lang}/${path}${path.toLowerCase() === 'index.html' ? '-file' : ''}/index.html`;
}

/** Returns the link to a page from the root, which ends like the link to the overview. */
export function pageHref(page: string, home: string) {
	const path = encodePath(page);
	if (home.endsWith('/index.html')) return path;

	return path.replace(home.endsWith('/') ? /index\.html$/ : /\/?index\.html$/, '');
}

/** Returns the link to a file's page from the root of the dashboard, or from its URL. */
export function getFilePageHref(lang: string, sourcePath: string, url?: string) {
	const { root, home } = rootLinks('index.html', url);

	return root + pageHref(filePagePath(lang, sourcePath), home);
}

/** Returns the pattern of a dictionary's paths, e.g. `ui/{lang}.json`. */
export function patternName(sourcePath: string, localizationPaths: string[]) {
	if (localizationPaths.every((path) => path === sourcePath)) return sourcePath;

	const paths = [sourcePath, ...localizationPaths];
	let start = 0;
	let end = 0;

	while (paths.every((path) => path[start] === sourcePath[start])) start++;
	while (
		paths.every(
			(path) => path.length - end > start && path.at(-1 - end) === sourcePath.at(-1 - end),
		)
	) {
		end++;
	}

	// Locales can share letters, like `en` and `es`.
	while (/[\p{L}\p{N}]/u.test(sourcePath[start - 1] ?? '')) start--;
	while (end > 0 && /[\p{L}\p{N}]/u.test(sourcePath.at(-end) ?? '')) end--;

	return `${sourcePath.slice(0, start)}{lang}${sourcePath.slice(sourcePath.length - end)}`;
}

/** `theme` is a file name suffix, and `file` is empty for URLs. */
export function logoImages(logo: DashboardOptions['logo']) {
	const images = logo?.src
		? [{ theme: '', src: logo.src }]
		: [
				{ theme: '-light', src: logo?.light },
				{ theme: '-dark', src: logo?.dark },
			];

	return images.flatMap(({ theme, src }) =>
		src ? [{ theme, src, file: isUrl(src) ? undefined : src }] : [],
	);
}
