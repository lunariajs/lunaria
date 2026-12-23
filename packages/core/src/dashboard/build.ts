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
 * Builds the dashboard of a status into a directory, as `lunaria build` does, for example to put it
 * in another site. Builds nothing while `dashboard` is `false`. Links are relative, or start and end
 * like the `url` of the dashboard, like `/status/`.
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

	// Both this file and its build are two folders below the package root.
	const packageDir = fileURLToPath(new URL('../../', import.meta.url));
	const assetsDir = join(outDir, '_lunaria');
	const links = lunaria.gitHostingLinks();
	const now = new Date();
	const head = await lunaria.git.getHeadCommit();

	// A slot or override that sorts it in place would reorder later pages.
	const readonlyStatus = Object.freeze([...status]);

	const writePage = async (page: DashboardPage) => {
		await mkdir(dirname(join(outDir, page.path)), { recursive: true });
		await writeFile(
			join(outDir, page.path),
			await renderPage({ config, status: readonlyStatus, page, links, options, now }, { head }),
		);
	};

	await mkdir(assetsDir, { recursive: true });

	// GitHub Pages leaves out folders that start with an underscore, unless it finds this file.
	await writeFile(join(outDir, '.nojekyll'), '');
	await copyFile(join(packageDir, 'assets', 'dashboard.css'), join(assetsDir, 'dashboard.css'));
	await copyFile(join(packageDir, 'assets', 'badge.svg'), join(assetsDir, 'badge.svg'));
	await writeFile(join(assetsDir, 'icons.svg'), sprite());

	const clientDir = join(packageDir, 'dist', 'dashboard', 'client');

	for (const script of await readdir(clientDir)) {
		await copyFile(join(clientDir, script), join(assetsDir, script));
	}

	// Written as scripts, since sites can block `eval()`.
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

		// The only dictionary's page takes the place of the locale's.
		if (status.length > 1 || status[0]?.type !== 'dictionary') await writePage(page);
		filePages.push(...localeFilePages);
	}

	// 32 at a time, since writing all at once runs out of file handles.
	const pending = filePages.values();

	await Promise.all(
		Array.from({ length: 32 }, async () => {
			for (const page of pending) await writePage(page);
		}),
	);
}

/** The source of a method, unlike other functions, isn't an expression by itself. */
function toModule(serialize: NonNullable<DictionaryFormat['serialize']>) {
	const source = serialize.toString();

	try {
		new Function(`(${source})`);
		return `export default ${source};\n`;
	} catch {
		return `export default { ${source} }.serialize;\n`;
	}
}
