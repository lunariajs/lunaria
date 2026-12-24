import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allFormats } from '../dictionaries/dictionaries.ts';
import type { DictionaryFormat } from '../dictionaries/types.ts';
import type { Lunaria } from '../index.ts';
import type { LunariaStatus } from '../status/types.ts';
import { isUrl } from '../utils/utils.ts';
import { sprite } from './components/icons.tsx';
import { renderPage } from './components/layout.tsx';
import { localeData, overviewData, readHistory, readKeys } from './data/pages.ts';
import { logoImages } from './data/paths.ts';
import type { DashboardPage } from './types.ts';

/**
 * Builds the dashboard into a directory, e.g. to include it in another site. Links are relative, or
 * start and end like the `url` of the dashboard, e.g. `/status/`.
 */
export async function buildDashboard({
	lunaria,
	status,
	outDir,
	url,
}: {
	lunaria: Lunaria;
	status: LunariaStatus;
	outDir: string;
	url?: string | undefined;
}) {
	const { config } = lunaria;
	const { dashboard: options } = config;
	if (!options) return;

	// Both the source and the build are two directories below the root.
	const packageDir = fileURLToPath(new URL('../../', import.meta.url));
	const assetsDir = join(outDir, '_lunaria');
	const links = lunaria.gitHostingLinks();
	const now = new Date();
	const head = await lunaria.git.getHeadCommit();

	// Components can't change the order for other pages.
	const readonlyStatus = Object.freeze([...status]);

	const writePage = async (page: DashboardPage) => {
		await mkdir(dirname(join(outDir, page.path)), { recursive: true });
		await writeFile(
			join(outDir, page.path),
			await renderPage({ config, status: readonlyStatus, page, links, options, now }, { head }),
		);
	};

	await mkdir(assetsDir, { recursive: true });

	// GitHub Pages needs this to serve directories that start with an underscore.
	await writeFile(join(outDir, '.nojekyll'), '');
	await copyFile(join(packageDir, 'assets', 'dashboard.css'), join(assetsDir, 'dashboard.css'));
	await copyFile(join(packageDir, 'assets', 'badge.svg'), join(assetsDir, 'badge.svg'));
	await writeFile(join(assetsDir, 'icons.svg'), sprite());

	const clientDir = join(packageDir, 'dist', 'dashboard', 'client');

	for (const script of await readdir(clientDir)) {
		await copyFile(join(clientDir, script), join(assetsDir, script));
	}

	for (const [index, { serialize }] of allFormats(config.dictionary.formats).entries()) {
		if (serialize) await writeFile(join(assetsDir, `format-${index}.js`), toModule(serialize));
	}

	for (const [index, path] of options.customCss.entries()) {
		await copyFile(resolve(path), join(assetsDir, `custom-${index}.css`));
	}

	for (const [index, path] of options.favicon.entries()) {
		if (isUrl(path)) continue;

		await copyFile(resolve(path), join(assetsDir, `favicon-${index}${extname(path)}`));
	}

	for (const { theme, file } of logoImages(options.logo)) {
		if (file) await copyFile(resolve(file), join(assetsDir, `logo${theme}${extname(file)}`));
	}

	const keys = await readKeys(lunaria, status);
	const overview = overviewData({ config, status, keys, url });

	await writePage(overview);
	if (options.layout === 'one-page') return;

	const history = await readHistory(lunaria, status);

	const filePages: DashboardPage[] = [];

	for (const locale of overview.locales) {
		const { page, filePages: localeFilePages } = localeData({
			status,
			history,
			keys,
			options,
			locale,
			url,
		});

		// A single dictionary doesn't need a page for each locale.
		if (status.length > 1 || status[0]?.type !== 'dictionary') await writePage(page);
		filePages.push(...localeFilePages);
	}

	// Writing all pages at once would open too many files.
	const pending = filePages.values();

	await Promise.all(
		Array.from({ length: 32 }, async () => {
			for (const page of pending) await writePage(page);
		}),
	);
}

/** Methods aren't valid expressions by themselves. */
function toModule(serialize: NonNullable<DictionaryFormat['serialize']>) {
	const source = serialize.toString();

	try {
		new Function(`(${source})`);
		return `export default ${source};\n`;
	} catch {
		return `export default { ${source} }.serialize;\n`;
	}
}
