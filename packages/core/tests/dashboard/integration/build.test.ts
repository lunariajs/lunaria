import { strict as assert } from 'node:assert';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { makeTestRepo, withTestRepo } from '../../../../../test-utils/index.ts';
import { buildDashboard, getFilePageHref } from '../../../src/dashboard/index.ts';
import { createLunaria } from '../../../src/index.ts';
import { runCli, sampleValidConfig } from '../../utils.ts';

describe('Dashboard build', () => {
	const repo = makeTestRepo();
	const project = repo.getRepoPath();

	after(() => repo.cleanup());

	it('should build the site with `lunaria build`', () => {
		repo.writeFileTree({
			'src/content/en/guides/a b.mdx': '# A page\n',
			'src/content/es/guides/a b.mdx': '# Una página\n',
			'src/content/en/index.mdx': '# Home\n',
			'src/i18n/en.json': '{ "hello": "Hello", "bye": "Bye" }\n',
			'src/i18n/es.json': '{ "hello": "Hola" }\n',
			'custom.css': ':root { --ln-color-accent: #be185d; }\n',
			'brand/light.svg': '<svg xmlns="http://www.w3.org/2000/svg"><!-- light --></svg>\n',
			'brand/dark.svg': '<svg xmlns="http://www.w3.org/2000/svg"><!-- dark --></svg>\n',
			'lunaria.config.mjs': `export default {
	repository: { name: 'lunariajs/lunaria' },
	sourceLocale: { label: 'English', lang: 'en' },
	locales: [{ label: 'Español', lang: 'es' }, { label: '日本語', lang: 'ja' }],
	files: [
		{ include: ['src/content/en/**/*.mdx'], pattern: 'src/content/@lang/@path', type: 'universal' },
		{ include: ['src/i18n/en.json'], pattern: 'src/i18n/@lang.json', type: 'dictionary' },
	],
	dashboard: { title: 'Example Docs', basesToHide: ['src/content/en/'], customCss: ['./custom.css'], logo: { light: './brand/light.svg', dark: './brand/dark.svg' }, favicon: './brand/light.svg' },
};
`,
		});
		repo.commitAllChanges('Add <docs>', '2026-11-01T00:00:00Z');

		const build = runCli(project, ['build']);
		assert.equal(build.status, 0, build.stderr + build.stdout);

		const outDir = join(project, 'dist', 'lunaria');
		const page = readFileSync(join(outDir, 'index.html'), 'utf8');

		assert.ok(page.includes('<title>Localization status | Example Docs</title>'));
		assert.ok(page.includes('3 source files, tracked in 2 locales'));
		assert.ok(page.includes('aria-label="Español: 1 up to date, 1 outdated, 1 missing of 3"'));
		assert.ok(page.includes('>guides/a b.mdx</bdi></a>'));
		assert.ok(page.includes('Add &lt;docs&gt;'));
		assert.match(page, /from <span class="ln-mono">main@[0-9a-f]{7,}<\/span>/);
		// The site works from any folder, since nothing points to the root of the server.
		assert.doesNotMatch(page, /(href|src)="\//);

		for (const asset of [
			'badge.svg',
			'dashboard.css',
			'icons.svg',
			'theme.js',
			'overview.js',
			'sort.js',
			'locale.js',
			'file.js',
			'draft.js',
			'dictionary.js',
			'actionbar.js',
		]) {
			assert.ok(existsSync(join(outDir, '_lunaria', asset)), asset);
		}

		assert.equal(
			readFileSync(join(outDir, '_lunaria', 'custom-0.css'), 'utf8'),
			':root { --ln-color-accent: #be185d; }\n',
		);
		assert.ok(existsSync(join(outDir, 'status.json')));

		for (const theme of ['light', 'dark']) {
			assert.ok(
				readFileSync(join(outDir, '_lunaria', `logo-${theme}.svg`), 'utf8').includes(
					`<!-- ${theme} -->`,
				),
			);
		}

		assert.ok(page.includes('<img class="ln-logo-dark" src="_lunaria/logo-dark.svg" alt="">'));
		assert.ok(
			page.includes('<link rel="icon" href="_lunaria/favicon-0.svg" type="image/svg+xml">'),
		);
		assert.ok(existsSync(join(outDir, '_lunaria', 'favicon-0.svg')));
		// GitHub Pages leaves out folders that start with an underscore without this file.
		assert.ok(existsSync(join(outDir, '.nojekyll')));

		const locale = readFileSync(join(outDir, 'es', 'index.html'), 'utf8');

		assert.ok(locale.includes('<title>Español | Example Docs</title>'));
		assert.ok(locale.includes('<link rel="stylesheet" href="../_lunaria/dashboard.css">'));
		assert.ok(locale.includes('<li><a href="../">Overview</a></li>'));
		assert.ok(locale.includes('1 up to date, 1 outdated, 1 missing'));
		assert.ok(locale.includes('<bdi>a b.mdx</bdi></a>'));
		assert.doesNotMatch(locale, /Source changed|Source unchanged/);
		assert.doesNotMatch(locale, /(href|src)="\//);
		assert.ok(existsSync(join(outDir, 'ja', 'index.html')));

		const file = readFileSync(
			join(outDir, 'es', 'src', 'content', 'en', 'guides', 'a b.mdx', 'index.html'),
			'utf8',
		);

		assert.ok(file.includes('<title>guides/a b.mdx | Español | Example Docs</title>'));
		assert.ok(
			file.includes('<link rel="stylesheet" href="../../../../../../_lunaria/dashboard.css">'),
		);
		assert.ok(file.includes('<li><a href="../../../../../../">Overview</a></li>'));
		assert.ok(file.includes('<use href="../../../../../../_lunaria/icons.svg#ln-icon-'));
		assert.ok(file.includes('<li><a href="../../../../../../es/" lang="es">Español</a></li>'));
		assert.ok(file.includes('Last updated on Nov 1, 2026.'));
		assert.ok(
			file.includes(
				'data-url="https://github.com/lunariajs/lunaria/edit/main/src/content/es/guides/a%20b.mdx"',
			),
		);
		assert.match(file, /<textarea[^>]*>\n# Una página\n<\/textarea>/);
		assert.ok(file.includes('<script type="module" src="../../../../../../_lunaria/file.js">'));
		assert.ok(existsSync(join(outDir, 'ja', 'src', 'content', 'en', 'index.mdx', 'index.html')));
		assert.ok(locale.includes('href="../es/src/content/en/guides/a%20b.mdx/"'));

		const dictionary = readFileSync(
			join(outDir, 'es', 'src', 'i18n', 'en.json', 'index.html'),
			'utf8',
		);

		assert.ok(dictionary.includes('<title>src/i18n/es.json | Español | Example Docs</title>'));
		assert.ok(dictionary.includes('>1 up to date, 0 outdated, 1 missing</p>'));
		assert.ok(dictionary.includes('data-key="[&quot;bye&quot;]"'));
		assert.ok(
			dictionary.includes('<script type="module" src="../../../../_lunaria/dictionary.js">'),
		);
		assert.doesNotMatch(dictionary, /(href|src)="\//);
		assert.ok(
			readFileSync(join(outDir, 'ja', 'src', 'i18n', 'en.json', 'index.html'), 'utf8').includes(
				'Create file on GitHub',
			),
		);
		assert.ok(locale.includes('1 key missing'));
	});

	it('should build everything on one page with the one-page layout', () => {
		repo.writeFile(
			'lunaria.config.mjs',
			readFileSync(repo.getFilePath('lunaria.config.mjs'), 'utf8').replace(
				'dashboard: {',
				"dashboard: { layout: 'one-page',",
			),
		);

		const build = runCli(project, ['build']);
		assert.equal(build.status, 0, build.stderr + build.stdout);

		const outDir = join(project, 'dist', 'lunaria');
		const page = readFileSync(join(outDir, 'index.html'), 'utf8');

		assert.ok(page.includes('3 source files, tracked in 2 locales'));
		assert.ok(page.includes('aria-label="Español: show its outdated files"'));
		assert.ok(page.includes('role="grid"'));
		assert.ok(
			page.includes(
				'href="https://github.com/lunariajs/lunaria/blob/main/src/content/es/guides/a%20b.mdx" aria-label="guides/a b.mdx, Español: Up to date. Opens on GitHub"',
			),
		);
		assert.ok(page.includes('data-dictionary="src/i18n/en.json"'));
		assert.match(
			page,
			/aria-label="bye in src\/i18n\/es\.json, Español: Missing\. Edit it on GitHub"/,
		);
		assert.ok(page.includes('<script type="module" src="_lunaria/matrix.js">'));
		assert.doesNotMatch(page, /(href|src)="\//);
		// Not even pages left by the previous build.
		assert.ok(!existsSync(join(outDir, 'es')));
	});

	it('should build the slots and overrides of the configuration into its pages', () => {
		// Core isn't installed in the project, so it's imported from its source.
		const core = JSON.stringify(new URL('../../../src/index.ts', import.meta.url).href);

		const dashboard = (overrides: string) => `import { html } from ${core};

export default {
	repository: { name: 'lunariajs/lunaria' },
	sourceLocale: { label: 'English', lang: 'en' },
	locales: [{ label: 'Español', lang: 'es' }],
	files: [{ include: ['src/content/en/**/*.mdx'], pattern: 'src/content/@lang/@path', type: 'universal' }],
	dashboard: {
		slots: {
			banner: ({ page }) => html\`<p class="banner" data-page="\${page.type}"><a href="\${page.root || './'}">Home</a></p>\`,
		},
		overrides: { ${overrides} },
	},
};
`;

		repo.writeFile(
			'lunaria.config.mjs',
			dashboard(`footer: async ({ defaultContent }) => html\`\${defaultContent}<p>Sponsors</p>\`,
			starters: ({ page }) => \`Start <here>, in \${page.locale.label}\`,`),
		);

		const build = runCli(project, ['build']);
		assert.equal(build.status, 0, build.stderr + build.stdout);

		const outDir = join(project, 'dist', 'lunaria');
		const overview = readFileSync(join(outDir, 'index.html'), 'utf8');
		const locale = readFileSync(join(outDir, 'es', 'index.html'), 'utf8');
		const file = readFileSync(
			join(outDir, 'es', 'src', 'content', 'en', 'index.mdx', 'index.html'),
			'utf8',
		);

		assert.ok(
			overview.includes('<p class="banner" data-page="overview"><a href="./">Home</a></p>'),
		);
		assert.ok(locale.includes('<p class="banner" data-page="locale"><a href="../">Home</a></p>'));
		assert.ok(file.includes('data-page="file"><a href="../../../../../">Home</a></p>'));

		for (const page of [overview, locale, file]) {
			assert.ok(page.includes('</footer><p>Sponsors</p>'));
		}

		assert.ok(locale.includes('Start &lt;here&gt;, in Español'));
		assert.ok(!locale.includes('Good files to start with'));

		repo.writeFile(
			'lunaria.config.mjs',
			dashboard(`editor: () => {
				throw new Error('No editor today');
			},`),
		);

		const failed = runCli(project, ['build']);
		assert.notEqual(failed.status, 0, failed.stderr + failed.stdout);
		assert.match(failed.stderr, /editor/);
		assert.match(failed.stderr, /No editor today/);

		// Every page shares the status, so a part that reorders it fails the build.
		repo.writeFile(
			'lunaria.config.mjs',
			dashboard(`footer: ({ status }) => String(status.reverse().length),`),
		);

		const changed = runCli(project, ['build']);
		assert.notEqual(changed.status, 0, changed.stderr + changed.stdout);
		assert.match(changed.stderr, /footer/);
	});

	it('should build the JSX components that the configuration imports', () => {
		repo.writeFile(
			'components/banner.tsx',
			`import type { DashboardContext } from '@lunariajs/core';

const Later = async ({ text }: { text: string }) => <b>{await Promise.resolve(text)}</b>;

export default function Banner({ page }: DashboardContext) {
	return (
		<p class="jsx-banner" data-page={page.type} aria-hidden={false}>
			{'<x>'} <Later text="later" />
		</p>
	);
}
`,
		);

		// Node can load an `.mjs` configuration itself, without Lunaria's JSX settings.
		rmSync(join(project, 'lunaria.config.mjs'), { force: true });
		repo.writeFile(
			'lunaria.config.ts',
			`import Banner from './components/banner.tsx';

export default {
	repository: { name: 'lunariajs/lunaria' },
	sourceLocale: { label: 'English', lang: 'en' },
	locales: [{ label: 'Español', lang: 'es' }],
	files: [{ include: ['src/content/en/**/*.mdx'], pattern: 'src/content/@lang/@path', type: 'universal' }],
	dashboard: { slots: { banner: Banner } },
};
`,
		);

		const build = runCli(project, ['build']);
		assert.equal(build.status, 0, build.stderr + build.stdout);

		const overview = readFileSync(join(project, 'dist', 'lunaria', 'index.html'), 'utf8');

		assert.ok(
			overview.includes(
				'<p class="jsx-banner" data-page="overview" aria-hidden="false">&lt;x&gt; <b>later</b></p>',
			),
		);
	});

	it('should write dictionaries from scripts, without `eval()`', async () => {
		await withTestRepo(async (repo) => {
			for (const extension of ['json', 'arrow', 'method']) {
				repo.writeFile(`i18n/en.${extension}`, '{ "hello": "Hello" }\n');
				repo.writeFile(`i18n/es.${extension}`, '{ "hello": "Hola" }\n');
			}
			repo.commitAllChanges('add dictionaries', '2024-01-01');

			const parse = (contents: string) => JSON.parse(contents);
			const lunaria = await createLunaria({
				config: {
					...sampleValidConfig,
					files: [
						{ include: ['i18n/en.json'], pattern: 'i18n/@lang.json', type: 'dictionary' },
						{ include: ['i18n/en.arrow'], pattern: 'i18n/@lang.arrow', type: 'dictionary' },
						{ include: ['i18n/en.method'], pattern: 'i18n/@lang.method', type: 'dictionary' },
					],
					dictionary: {
						formats: [
							{
								name: 'arrow',
								extensions: ['.arrow'],
								parse,
								serialize: ({ dictionary }) => `arrow ${dictionary.hello}`,
							},
							{
								name: 'method',
								extensions: ['.method'],
								parse,
								serialize({ dictionary }) {
									return `method ${dictionary.hello}`;
								},
							},
						],
					},
				},
				logLevel: 'silent',
			});

			const outDir = repo.getFilePath('site');
			const readScript = (name: string) => readFileSync(join(outDir, '_lunaria', name), 'utf8');
			await buildDashboard({ lunaria, status: await lunaria.getFullStatus(), outDir });

			for (const [extension, written] of [
				['json', '{\n\t"hello": "Adiós"\n}\n'],
				['arrow', 'arrow Adiós'],
				['method', 'method Adiós'],
			] as const) {
				const page = join(outDir, 'es', 'i18n', `en.${extension}`, 'index.html');
				const script = /data-format="\.\/([^"]+)"/.exec(readFileSync(page, 'utf8'))?.[1];
				assert.ok(script, extension);

				const { default: serialize } = await import(
					`data:text/javascript,${encodeURIComponent(readScript(script))}`
				);

				assert.equal(serialize({ dictionary: { hello: 'Adiós' }, source: '{}' }), written);
			}

			// A site's security policy can block it, and then none of the script would run.
			for (const script of readdirSync(join(outDir, '_lunaria'))) {
				if (!script.endsWith('.js')) continue;
				assert.doesNotMatch(readScript(script), /\beval\(|\bFunction\(/, script);
			}
		});
	});

	it('should open the keys of a locale directly when a dictionary is the only file', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('i18n/en.json', '{ "hello": "Hello", "bye": "Bye" }\n');
			repo.writeFile('i18n/es.json', '{ "hello": "Hola" }\n');
			repo.commitAllChanges('add dictionaries', '2024-01-01');

			const lunaria = await createLunaria({
				config: {
					...sampleValidConfig,
					files: [{ include: ['i18n/en.json'], pattern: 'i18n/@lang.json', type: 'dictionary' }],
				},
				logLevel: 'silent',
			});
			const outDir = repo.getFilePath('site');
			await buildDashboard({ lunaria, status: await lunaria.getFullStatus(), outDir });

			const overview = readFileSync(join(outDir, 'index.html'), 'utf8');
			const keys = readFileSync(join(outDir, 'es', 'i18n', 'en.json', 'index.html'), 'utf8');

			assert.ok(overview.includes('href="es/i18n/en.json/"'));
			assert.ok(overview.includes('<span class="ln-meta num">50%</span>'));
			assert.ok(!existsSync(join(outDir, 'es', 'index.html')));

			assert.doesNotMatch(keys, /href="[./]+es\/"/);
			assert.match(keys, /Overview<\/a><\/li>.*?<span aria-current="page" lang="es">/);
			assert.doesNotMatch(keys, /<title>i18n/);
		});
	});

	it('should end the links like the URL of the dashboard', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'src/content/en/a#b.mdx': '# Guide\n',
				'src/content/es/a#b.mdx': '# Guía\n',
				'src/content/en/other.mdx': '# Other\n',
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const lunaria = await createLunaria({
				config: {
					...sampleValidConfig,
					dashboard: { site: 'https://example.com/docs/status', favicon: './icon.svg' },
				},
				logLevel: 'silent',
			});
			repo.writeFile('icon.svg', '<svg xmlns="http://www.w3.org/2000/svg" />\n');

			const status = await lunaria.getFullStatus();

			for (const [url, ending] of [
				['/docs/status/', '/'],
				['/docs/status', ''],
				['/docs/status/index.html', '/index.html'],
			] as const) {
				const outDir = repo.getFilePath(`site${ending.replace('/', '-')}`);
				await buildDashboard({ lunaria, status, outDir, url });

				const links = new Set<string>();

				for (const page of readdirSync(outDir, { recursive: true, encoding: 'utf8' })) {
					if (!page.endsWith('.html')) continue;

					const html = readFileSync(join(outDir, page), 'utf8');
					for (const [, link = ''] of html.matchAll(/ (?:href|src)="([^"]*)"/g)) links.add(link);
				}

				const pageLinks = [...links].filter((link) => !/^(https:|#)|\/_lunaria\//.test(link));

				assert.deepEqual(
					pageLinks.sort(),
					[
						'/docs/status',
						'/docs/status/es',
						'/docs/status/es/src/content/en/a%23b.mdx',
						'/docs/status/es/src/content/en/other.mdx',
					]
						.map((link) => link + ending)
						.sort(),
				);
				assert.ok(links.has('/docs/status/_lunaria/dashboard.css'));
				assert.ok(links.has('/docs/status/_lunaria/favicon-0.svg'));
				assert.ok(links.has(`https://example.com${url}`));
				assert.ok(links.has(`https://example.com/docs/status/es${ending}`));
			}
		});
	});

	it('should build into any directory from `@lunariajs/core/dashboard`', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const lunaria = await createLunaria({ config: sampleValidConfig, logLevel: 'silent' });

			// As a site putting the dashboard in its own output would.
			const outDir = repo.getFilePath(join('site', 'dist', 'lunaria'));
			await buildDashboard({ lunaria, status: await lunaria.getFullStatus(), outDir });

			assert.ok(existsSync(join(outDir, 'index.html')));
			assert.ok(existsSync(join(outDir, '_lunaria', 'dashboard.css')));
			assert.ok(existsSync(join(outDir, 'es', 'index.html')));

			const href = getFilePageHref('es', 'src/content/en/guide.mdx');
			assert.equal(href, 'es/src/content/en/guide.mdx/');
			assert.ok(existsSync(join(outDir, href, 'index.html')));
			assert.equal(getFilePageHref('pt BR', 'a#b.md'), 'pt%20BR/a%23b.md/');
			assert.equal(getFilePageHref('es', 'a.md', '/status/'), '/status/es/a.md/');
			assert.equal(getFilePageHref('es', 'a.md', '/status'), '/status/es/a.md');
			assert.equal(
				getFilePageHref('es', 'a.md', 'https://example.com/status/index.html'),
				'https://example.com/status/es/a.md/index.html',
			);

			const turnedOff = repo.getFilePath('off');

			await buildDashboard({
				lunaria: Object.assign(Object.create(lunaria), {
					config: { ...lunaria.config, dashboard: false },
				}),
				status: [],
				outDir: turnedOff,
			});

			assert.ok(!existsSync(turnedOff));
		});
	});
});
