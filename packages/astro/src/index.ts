import { rm } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration, AstroIntegrationLogger } from 'astro';
import { readTexts } from './i18n/index.ts';
import type { Pages } from './runtime.ts';

export interface LunariaAstroOptions {
	notice?: string | Record<string, string>;
	route?: string | false;
}

const MODULE_ID = 'virtual:lunaria/notice';

/** Adds Lunaria to your Astro site. */
export default function lunaria(options: LunariaAstroOptions = {}): AstroIntegration {
	const { notice, route = '/lunaria' } = options;

	const dashboardPath = route === false ? undefined : route.replace(/^\/|\/$/g, '');
	if (dashboardPath === '') {
		throw new Error(
			'The `route` of `@lunariajs/astro` is empty, but the dashboard needs a folder of its own in your site, like `/lunaria`. Set `route` to `false` to build none.',
		);
	}

	// Virtual modules can't use relative imports.
	const runtime = fileURLToPath(new URL('./runtime', import.meta.url))
		.split(sep)
		.join('/');

	let read: () => ReturnType<typeof readStatus>;
	let dashboardUrl: string | undefined;
	let devDashboardDir: string | undefined;
	let clientDir: URL | undefined;

	/** Returns whether the dashboard was built. */
	async function build(outDir: string) {
		const { lunaria, status } = await read();
		if (!lunaria.config.dashboard) return false;

		const { buildDashboard } = await import('@lunariajs/core/dashboard');
		await buildDashboard({ lunaria, status, outDir, url: dashboardUrl });

		return true;
	}

	async function buildInto(dir: URL, logger: AstroIntegrationLogger) {
		if (!dashboardPath) return;

		const isBuilt = await build(fileURLToPath(new URL(`${dashboardPath}/`, dir)));
		if (isBuilt) logger.info(`Built the dashboard at /${dashboardPath}/.`);
	}

	return {
		name: '@lunariajs/astro',
		hooks: {
			'astro:config:setup': ({
				command,
				config,
				updateConfig,
				addWatchFile,
				createCodegenDir,
				logger,
			}) => {
				const root = fileURLToPath(config.root);
				const dev = command === 'dev';

				let state: ReturnType<typeof readStatus> | undefined;
				read = () => (state ??= readStatus({ root, dashboardUrl, dev }));

				if (dev) {
					devDashboardDir = fileURLToPath(new URL('dashboard/', createCodegenDir()));
				}

				// Restarts the dev server when the configuration changes.
				for (const extension of ['mjs', 'js', 'ts', 'mts']) {
					addWatchFile(resolve(`lunaria.config.${extension}`));
				}

				updateConfig({
					vite: {
						plugins: [
							{
								name: 'lunaria-notice',
								resolveId: (id) => (id === MODULE_ID ? `\0${MODULE_ID}` : undefined),
								load: async (id) => {
									if (id !== `\0${MODULE_ID}`) return;

									const result = await read().catch((error: NodeJS.ErrnoException) => {
										if (error.code !== 'SHALLOW_REPOSITORY') throw error;

										logger.warn(
											"Outdated pages won't show a notice in a shallow clone. Run `git fetch --unshallow` or set `fetch-depth: 0` in `actions/checkout` to get the full Git history.",
										);
									});
									if (!result) return 'export const getNotice = () => undefined;';

									const { lunaria, pages } = result;
									const { sourceLocale, locales } = lunaria.config;
									const sourceLang = sourceLocale.lang;
									const texts = readTexts([sourceLocale, ...locales].map(({ lang }) => lang));

									const noticeOptions = JSON.stringify({ pages, notice, sourceLang, texts });

									return [
										`import { createNotice } from ${JSON.stringify(runtime)};`,
										`const options = ${noticeOptions};`,
										'export const getNotice = (filePath, lang) => createNotice(options, filePath, lang);',
									].join('\n');
								},
							},
						],
					},
				});
			},
			'astro:config:done': ({ config, buildOutput }) => {
				if (buildOutput === 'server') clientDir = config.build.client;
				if (!dashboardPath) return;

				dashboardUrl = `${config.base.replace(/\/$/, '')}/${dashboardPath}`;
				if (config.build.format === 'file') dashboardUrl += '/index.html';
				else if (config.trailingSlash !== 'never') dashboardUrl += '/';
			},
			'astro:build:ssr': async ({ logger }) => {
				if (clientDir) await buildInto(clientDir, logger);
			},
			'astro:build:generated': async ({ dir, logger }) => {
				// Server builds skip this hook if no page is prerendered.
				if (!clientDir) await buildInto(dir, logger);
			},
			'astro:server:setup': ({ server, logger }) => {
				const outDir = devDashboardDir;
				if (!dashboardPath || !outDir) return;

				// Built on the first visit, so the dev server starts faster.
				let built: Promise<boolean> | undefined;

				server.middlewares.use(`/${dashboardPath}`, async (request, response, next) => {
					built ??= (async () => {
						await rm(outDir, { recursive: true, force: true });
						return build(outDir);
					})().catch((error: unknown) => {
						logger.error(`The dashboard could not be built: ${String(error)}`);
						return false;
					});
					if (!(await built)) return next();

					const { serveDashboardFile } = await import('@lunariajs/core/dashboard');
					await serveDashboardFile(outDir, request, response, next, {
						trailingSlash: dashboardUrl?.endsWith('/'),
					});
				});
			},
		},
	};
}

async function readStatus({
	root,
	dashboardUrl,
	dev,
}: {
	root: string;
	dashboardUrl: string | undefined;
	dev: boolean;
}) {
	const { createLunaria } = await import('@lunariajs/core');
	const { getFilePageHref } = await import('@lunariajs/core/dashboard');

	const lunaria = await createLunaria();
	const status = await lunaria.getFullStatus();
	const { dashboard } = lunaria.config;

	// Lunaria's paths are relative to where it runs.
	const fromRoot = (path: string) => relative(root, resolve(path)).split(sep).join('/');

	// Without a route, the dashboard can be in a site of its own.
	const linkedUrl =
		dashboard && dashboard.layout === 'multi-page'
			? (dashboardUrl ?? dashboard.site?.replace(/\/?$/, '/'))
			: undefined;

	const outdatedPages = await Promise.all(
		status.map(async (entry) => {
			if (!entry.localizations.some(({ status }) => status === 'outdated')) return [];

			const changes = await lunaria.getSourceChanges(entry);

			return entry.localizations.flatMap((localization): [string, Pages[string]][] => {
				if (localization.status !== 'outdated') return [];

				const { lang, path } = localization;
				const tracked = changes[lang]?.commits.filter(({ tracked }) => tracked) ?? [];
				const oldest = tracked.at(-1);
				// Dictionaries can also be outdated because of missing keys.
				if (!oldest) return [];

				return [
					[
						fromRoot(path),
						{
							status: 'outdated',
							since: oldest.commit.date.toISOString(),
							commits: tracked.length,
							href: linkedUrl && getFilePageHref(lang, entry.source.path, linkedUrl),
						},
					],
				];
			});
		}),
	);

	// The dev server also shows which pages aren't committed.
	const [untracked, added] = dev
		? await Promise.all([
				lunaria.git.run(['ls-files', '--others', '--exclude-standard', '-z']),
				lunaria.git.run([
					'diff',
					'--cached',
					'--name-only',
					'--diff-filter=ACR',
					'--relative',
					'-z',
				]),
			])
		: ['', ''];
	const uncommittedPages = `${untracked}${added}`
		.split('\0')
		.filter((path) => path && lunaria.findFilesEntry(path))
		.map((path): [string, Pages[string]] => [fromRoot(path), { status: 'uncommitted' }]);

	const pages: Pages = Object.fromEntries([...outdatedPages.flat(), ...uncommittedPages]);

	return { lunaria, status, pages };
}
