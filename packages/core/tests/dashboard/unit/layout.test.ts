import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import type { LunariaConfig } from '../../../src/config/types.ts';
import { renderPage } from '../../../src/dashboard/components/layout.tsx';
import { overviewData } from '../../../src/dashboard/data/pages.ts';
import { DashboardOptionsSchema } from '../../../src/dashboard/schema.ts';
import type { DashboardUserOptions, PartContext } from '../../../src/dashboard/types.ts';
import { makeConfig } from '../fixtures.ts';

describe('Layout', () => {
	function render(
		userOptions: DashboardUserOptions = {},
		config: Partial<LunariaConfig> = {},
		path = 'index.html',
	) {
		return renderPage(
			{
				config: makeConfig(config),
				status: [],
				options: DashboardOptionsSchema.parse(userOptions),
				now: new Date('2026-11-20T10:00:00Z'),
				links: { clone: () => 'https://github.com/lunariajs/lunaria.git' } as PartContext['links'],
				page: { ...overviewData({ config: makeConfig(config), status: [], keys: [] }), path },
			},
			{ head: { branch: 'main', shortHash: '4f2c1ab' } },
		);
	}

	it('should build a complete page around the content', async () => {
		const page = await render();

		assert.ok(page.startsWith('<!doctype html>\n<html lang="en" dir="ltr">'));
		assert.ok(page.includes('<title>Localization status | lunaria</title>'));
		assert.ok(page.includes('<link rel="stylesheet" href="_lunaria/dashboard.css">'));
		assert.ok(
			page.includes(
				'<main class="ln-wrap ln-main"><div class="ln-stack"><h1 class="ln-h1">Localization status</h1>',
			),
		);
		// The theme menu shows the stored choice before the first paint, so nothing moves or changes.
		assert.match(
			page,
			/<div class="ln-menu"><svg[\s\S]*<\/svg><\/div><script>[^<]*localStorage[^<]*<\/script><script type="module" async src="_lunaria\/theme\.js"><\/script><\/div><\/div><\/header>/,
		);
		// Browsers would otherwise restore an earlier choice over it on a reload.
		assert.ok(page.includes('<select aria-label="Theme" autocomplete="off">'));
		// Sets the theme before the first paint. It uses the stored choice, or else the system's.
		assert.match(page, /<head>[\s\S]*localStorage[\s\S]*prefers-color-scheme: dark[\s\S]*<\/head>/);
	});

	it('should take its icons from the sprite that the pages share', async () => {
		const page = await render();

		assert.ok(page.includes('<use href="_lunaria/icons.svg#ln-icon-theme-dark">'));
		assert.doesNotMatch(page, /<symbol|href="#ln-icon-/);
	});

	it('should link the repository and say when the page was built', async () => {
		const page = await render();

		assert.ok(
			page.includes(
				'href="https://github.com/lunariajs/lunaria" aria-label="Repository on GitHub" title="Repository on GitHub"',
			),
		);
		assert.ok(page.includes('href="_lunaria/icons.svg#ln-icon-github"'));
		assert.ok(page.includes('<span>Built from <span class="ln-mono">main@4f2c1ab</span>'));
		assert.ok(
			page.includes(
				'<a class="ln-made" href="https://lunaria.dev"><img src="_lunaria/badge.svg" width="162" height="30" alt="Made with Lunaria"></a>',
			),
		);
	});

	it('should use the title of the options, or the repository without its owner', async () => {
		assert.ok(
			(await render()).includes('class="ln-quiet ln-brand" aria-current="page">lunaria</a>'),
		);
		assert.ok((await render({ title: 'Docs & <more>' })).includes('>Docs &amp; &lt;more&gt;</a>'));
	});

	it('should render the logo instead of the title when replacesTitle is set', async () => {
		const beside = await render({ logo: { src: './logo.svg', alt: 'Luna' } });
		assert.ok(beside.includes('<img src="_lunaria/logo.svg" alt="Luna">lunaria</a>'));

		const instead = await render({
			logo: { src: 'https://example.com/logo.png', replacesTitle: true },
		});
		assert.ok(instead.includes('<img src="https://example.com/logo.png" alt="lunaria"></a>'));
	});

	it('should render a logo for each theme', async () => {
		const page = await render({
			logo: { light: './brand/luna.svg', dark: 'https://example.com/luna-dark.png', alt: 'Luna' },
		});

		assert.ok(
			page.includes(
				'<img class="ln-logo-light" src="_lunaria/logo-light.svg" alt="Luna"><img class="ln-logo-dark" src="https://example.com/luna-dark.png" alt="Luna">lunaria</a>',
			),
		);
	});

	it('should hide the badge when badge is false', async () => {
		assert.ok((await render()).includes('ln-made'));
		assert.ok(!(await render({ badge: false })).includes('ln-made'));
	});

	it('should name GitLab for GitLab repositories', async () => {
		const page = await render(
			{},
			{ repository: { ...makeConfig().repository, hosting: 'gitlab' } },
		);

		assert.ok(page.includes('aria-label="Repository on GitLab"'));
		assert.ok(!page.includes('icons.svg#ln-icon-github"'));
	});

	it('should set lang and dir from the ui options', async () => {
		assert.ok(
			(await render({ ui: { lang: 'ar', dir: 'rtl' } })).includes('<html lang="ar" dir="rtl">'),
		);
	});

	it('should describe the page and link its custom assets', async () => {
		const page = await render({
			description: 'Status of "our" docs',
			site: 'https://example.com/status/',
			customCss: ['./a.css', './b.css'],
			favicon: [
				'https://example.com/favicon.ico?v=2',
				'./brand/icon.SVG',
				'https://example.com/icon',
			],
		});

		assert.ok(page.includes('<meta name="description" content="Status of &quot;our&quot; docs">'));
		assert.ok(page.includes('<link rel="canonical" href="https://example.com/status/">'));
		assert.ok(page.includes('<meta property="og:url" content="https://example.com/status/">'));
		assert.ok(
			page.includes(
				'<link rel="icon" href="https://example.com/favicon.ico?v=2" type="image/x-icon">',
			),
		);
		assert.ok(
			page.includes('<link rel="icon" href="_lunaria/favicon-1.SVG" type="image/svg+xml">'),
		);
		// The browser finds out the type of one without an extension.
		assert.ok(page.includes('<link rel="icon" href="https://example.com/icon">'));
		assert.match(page, /dashboard\.css">[\s\S]*custom-0\.css">[\s\S]*custom-1\.css">/);
	});

	it('should give each page its own canonical URL', async () => {
		for (const site of ['https://example.com/status', 'https://example.com/status/']) {
			for (const [path, url] of [
				['index.html', 'https://example.com/status/'],
				['es/docs/a #1.md/index.html', 'https://example.com/status/es/docs/a%20%231.md/'],
			]) {
				const page = await render({ site }, {}, path);

				assert.ok(page.includes(`<link rel="canonical" href="${url}">`), page.slice(0, 600));
				assert.ok(page.includes(`<meta property="og:url" content="${url}">`));
			}
		}
	});
});
