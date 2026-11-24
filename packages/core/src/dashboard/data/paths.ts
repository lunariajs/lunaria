import { encodePath, isUrl } from '../../utils/utils.ts';
import type { DashboardOptions } from '../types.ts';

export function collapsePath(path: string, basesToHide: string[]) {
	return basesToHide.reduce((collapsedPath, base) => collapsedPath.replace(base, ''), path);
}

/** The first folder of a path, or `.` for a file outside of one. */
export function topFolder(path: string) {
	return path.includes('/') ? path.slice(0, path.indexOf('/')) : '.';
}

export function groupByFolder<File>(files: readonly File[], folderOf: (file: File) => string) {
	// After a folder, loose files would read as part of it.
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

/**
 * The page of a root `index.html` would replace the locale's, so it gets a `-file` suffix. Each
 * `..` becomes `_`, so that pages stay in the dashboard.
 */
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

/**
 * Returns the link to a file's page from the root of the dashboard, like
 * `ja/src/content/docs/en/guide.mdx/`, or from its URL. The one-page layout has no such pages.
 */
export function getFilePageHref(lang: string, sourcePath: string, url?: string) {
	const { root, home } = rootLinks('index.html', url);

	return root + pageHref(filePagePath(lang, sourcePath), home);
}

/**
 * Names a file by the pattern of its paths, like `ui/{lang}.json` for `ui/en.json` and
 * `ui/ja.json`.
 */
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

	// Widen to whole words, for locales that start or end alike, like `en` and `es`.
	while (/[\p{L}\p{N}]/u.test(sourcePath[start - 1] ?? '')) start--;
	while (end > 0 && /[\p{L}\p{N}]/u.test(sourcePath.at(-end) ?? '')) end--;

	return `${sourcePath.slice(0, start)}{lang}${sourcePath.slice(sourcePath.length - end)}`;
}

/** `theme` is a suffix for file names, and `file` is empty when the logo is a URL. */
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
