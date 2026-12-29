import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { after, describe, it } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { type AstroIntegration, build, dev } from 'astro';
import { makeTestSite } from '../../../test-utils/index.ts';
import lunaria, { type LunariaAstroOptions } from '../src/index.ts';

describe('Astro integration', () => {
	const repo = makeTestSite(join(import.meta.dirname, '..'));
	const site = repo.getRepoPath();

	// The Spanish guide styles the notice.
	const page = (lang: string, filePath: string, styled = false) => {
		const component = relative(
			join(site, 'src', 'pages', lang),
			join(import.meta.dirname, '..', 'src', 'components'),
		);
		return `---
import LunariaNotice from '${component.split(sep).join('/')}/LunariaNotice.astro';
---
<html lang="${lang}"><body><main><LunariaNotice filePath="${filePath}" lang="${lang}" ${styled ? 'class="notice"' : ''} /></main></body></html>
${styled ? '<style>.notice { color: rebeccapurple; }</style>' : ''}
`;
	};

	after(() => repo.cleanup());

	it('should tell an outdated page so, and build the dashboard into the site', async () => {
		repo.writeFileTree({
			'lunaria.config.mjs': `export default {
	repository: { name: 'lunariajs/lunaria' },
	sourceLocale: { label: 'English', lang: 'en' },
	locales: [{ label: 'Español', lang: 'es' }],
	files: [{ include: ['src/content/en/**/*.md'], pattern: 'src/content/@lang/@path', type: 'universal' }],
};
`,
			'src/content/en/guide.md': '# Guide\n',
			'src/content/es/guide.md': '# Guía\n',
			'src/content/en/other.md': '# Other\n',
			'src/content/es/other.md': '# Otro\n',
			'src/pages/en/guide.astro': page('en', 'src/content/en/guide.md'),
			'src/pages/es/guide.astro': page('es', 'src/content/es/guide.md', true),
			'src/pages/es/other.astro': page('es', 'src/content/es/other.md'),
		});
		repo.commitAllChanges('Add the docs', '2024-01-01T00:00:00Z');
		repo.writeFile('src/content/en/guide.md', '# Guide\n\nMore.\n');
		repo.commitAllChanges('Add to the guide', '2024-02-01T00:00:00Z');

		const cwd = process.cwd();
		process.chdir(site);
		try {
			await build({ root: site, configFile: false, logLevel: 'silent', integrations: [lunaria()] });
		} finally {
			process.chdir(cwd);
		}

		const html = (path: string) => readFileSync(join(site, 'dist', path), 'utf8');

		// Lunaria doesn't have a Spanish text yet.
		const guide = html('es/guide/index.html');
		assert.match(
			guide,
			/<p class="lunaria-notice notice"[^>]*><bdi lang="en"[^>]*>This page is <a href="\/lunaria\/es\/src\/content\/en\/guide\.md\/"[^>]*>missing 1 commit from the source content<\/a> since February 1, 2024\.<\/bdi><\/p>/,
		);

		// Scoped styles need the scope of the page.
		const scope = guide.match(/<p class="lunaria-notice notice"[^>]*\b(data-astro-cid-\w+)/)?.[1];
		assert.ok(scope && guide.includes(`.notice[${scope}]`), guide);

		assert.doesNotMatch(html('en/guide/index.html'), /lunaria-notice/);
		assert.doesNotMatch(html('es/other/index.html'), /lunaria-notice/);
		assert.ok(existsSync(join(site, 'dist', 'lunaria', 'index.html')));
		assert.ok(
			existsSync(
				join(site, 'dist', 'lunaria', 'es', 'src', 'content', 'en', 'guide.md', 'index.html'),
			),
		);
	});

	it('should build the dashboard if all pages are rendered on the server', async () => {
		repo.writeFile(
			'server.mjs',
			"import { manifest } from 'virtual:astro:manifest';\nexport default { manifest };\n",
		);

		const adapter: AstroIntegration = {
			name: 'test-adapter',
			hooks: {
				'astro:config:done': ({ setAdapter }) =>
					setAdapter({
						name: 'test-adapter',
						entrypointResolution: 'auto',
						serverEntrypoint: pathToFileURL(join(site, 'server.mjs')),
						supportedAstroFeatures: { serverOutput: 'stable', sharpImageService: 'stable' },
					}),
			},
		};

		const cwd = process.cwd();
		process.chdir(site);
		try {
			await build({
				root: site,
				configFile: false,
				logLevel: 'silent',
				output: 'server',
				adapter,
				integrations: [lunaria()],
			});
		} finally {
			process.chdir(cwd);
		}

		assert.ok(existsSync(join(site, 'dist', 'client', 'lunaria', 'index.html')));
	});

	it('should only need the full history for the dashboard', async () => {
		// Git reads the commits without parents from this file.
		repo.writeFile('.git/shallow', repo.runInRepo('git', ['rev-parse', 'HEAD']));

		const buildSite = (options: LunariaAstroOptions) =>
			build({
				root: site,
				configFile: false,
				logLevel: 'silent',
				integrations: [lunaria(options)],
			});

		const cwd = process.cwd();
		process.chdir(site);
		try {
			await buildSite({ route: false });
			assert.doesNotMatch(
				readFileSync(join(site, 'dist', 'es', 'guide', 'index.html'), 'utf8'),
				/lunaria-notice/,
			);

			await assert.rejects(buildSite({}), /shallow clone/);
		} finally {
			process.chdir(cwd);
			rmSync(repo.getFilePath('.git/shallow'));
		}
	});

	it("should follow Astro's options for the end of the dashboard's links", async () => {
		const cwd = process.cwd();
		process.chdir(site);

		// The previous build set it to `production`.
		const { NODE_ENV } = process.env;
		process.env.NODE_ENV = 'development';

		try {
			for (const [options, home] of [
				[{ trailingSlash: 'always' }, '/docs/lunaria/'],
				[{ trailingSlash: 'never' }, '/docs/lunaria'],
				[{ trailingSlash: 'never', build: { format: 'file' } }, '/docs/lunaria/index.html'],
			] as const) {
				const server = await dev({
					...options,
					root: site,
					configFile: false,
					logLevel: 'silent',
					base: '/docs',
					server: { port: 0 },
					integrations: [lunaria()],
				});
				const { origin } = new URL(`http://localhost:${server.address.port}`);

				try {
					const links = new Set<string>([home]);

					// Links added here are also visited.
					for (const link of links) {
						const response = await fetch(origin + link, { redirect: 'manual' });
						assert.equal(response.status, 200, link);

						const html = await response.text();
						if (!html.startsWith('<!doctype')) continue;
						for (const [, href = ''] of html.matchAll(/ (?:href|src)="(\/[^"#]*)/g))
							links.add(href);
					}

					const filePage = home.replace(/lunaria/, 'lunaria/es/src/content/en/guide.md');
					assert.ok(links.has(filePage), [...links].join('\n'));

					const slash = options.trailingSlash === 'always' ? '/' : '';
					const page = await (await fetch(`${origin}/docs/es/guide${slash}`)).text();
					assert.ok(page.includes(`<a href="${filePage}"`), page);
				} finally {
					await server.stop();
				}
			}
		} finally {
			process.chdir(cwd);
			process.env.NODE_ENV = NODE_ENV;
		}
	});

	it('should serve the dashboard in a dev server, and read the status again on a restart', async () => {
		const cwd = process.cwd();
		process.chdir(site);

		// The previous build set it to `production`.
		const { NODE_ENV } = process.env;
		process.env.NODE_ENV = 'development';

		const server = await dev({
			root: site,
			configFile: false,
			logLevel: 'silent',
			base: '/docs',
			server: { port: 0 },
			integrations: [lunaria({ notice: 'Commits behind: {commits}.' })],
		});
		const url = (path: string) => `http://localhost:${server.address.port}${path}`;

		try {
			// Relative links need a trailing slash.
			for (const [path, location] of [
				['/docs/lunaria', './lunaria/'],
				['/docs/lunaria/es?locale=es', './es/?locale=es'],
			] as const) {
				const response = await fetch(url(path), { redirect: 'manual' });
				assert.equal(response.status, 301, path);
				assert.equal(response.headers.get('location'), location, path);
			}
			assert.match(await (await fetch(url('/docs/lunaria/'))).text(), /<html/);

			assert.equal((await fetch(url('/docs/lunaria/missing/'))).status, 404);
			assert.match(await (await fetch(url('/docs/es/guide/'))).text(), /Commits behind: 1\./);

			// Changing the configuration restarts the dev server.
			repo.writeFile('src/content/en/guide.md', '# Guide\n\nMore.\n\nAgain.\n');
			repo.commitAllChanges('Add to the guide again', '2024-03-01T00:00:00Z');
			repo.writeFile(
				'lunaria.config.mjs',
				`${readFileSync(join(site, 'lunaria.config.mjs'), 'utf8')}\n`,
			);

			let html = '';
			for (let attempt = 0; attempt < 50 && !/Commits behind: 2\./.test(html); attempt++) {
				await delay(200);

				// Requests fail during the restart.
				html = await fetch(url('/docs/es/guide/')).then(
					(response) => response.text(),
					() => '',
				);
			}

			assert.match(html, /Commits behind: 2\./);
		} finally {
			await server.stop();
			process.chdir(cwd);
			process.env.NODE_ENV = NODE_ENV;
		}
	});
});
