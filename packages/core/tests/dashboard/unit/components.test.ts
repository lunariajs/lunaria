import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { renderPage } from '../../../src/dashboard/components/layout.tsx';
import { localeData, overviewData } from '../../../src/dashboard/data/pages.ts';
import { html } from '../../../src/dashboard/html.ts';
import { DashboardOptionsSchema } from '../../../src/dashboard/schema.ts';
import type {
	DashboardContext,
	DashboardOverrides,
	DashboardPage,
	DashboardSlots,
	DashboardUserOptions,
} from '../../../src/dashboard/types.ts';
import { diffSource } from '../../../src/status/diff.ts';
import { createGitHostingLinks } from '../../../src/utils/utils.ts';
import { makeConfig, makeEntry } from '../fixtures.ts';

describe('Dashboard slots and overrides', () => {
	const config = makeConfig();
	const status = [
		makeEntry({
			path: 'src/content/en/guide.mdx',
			date: '2026-11-10',
			localizations: { es: 'up-to-date', ja: { status: 'outdated', date: '2026-08-17' } },
		}),
		makeEntry({
			path: 'src/i18n/en.json',
			type: 'dictionary',
			localizations: { es: 'missing', ja: { status: 'up-to-date', date: '2026-11-12' } },
		}),
	];

	const history = [
		{
			added: new Date('2025-03-04'),
			changes: {
				ja: {
					commits: [{ commit: status[0]?.source.git.latestCommit, tracked: true }],
					base: 'Before\n',
					diff: diffSource('Before\n', 'After\n'),
				},
			},
		},
		{ added: new Date('2025-03-04'), changes: {} },
	] as never;

	const key = {
		key: ['hello'],
		source: 'Hello',
		optional: false,
		text: 'こんにちは',
		previous: undefined,
		status: 'up-to-date' as const,
	};

	// Frozen, as `readKeys()` makes them.
	const keys = [
		undefined,
		{
			es: {
				keys: Object.freeze([{ ...key, text: undefined, status: 'missing' as const }]),
				extraTexts: [],
			},
			ja: { keys: Object.freeze([key]), extraTexts: [] },
		},
	];

	const options = DashboardOptionsSchema.parse({});
	const overview = overviewData({ config, status, keys });
	const {
		page: locale,
		filePages: [file, dictionary],
	} = localeData({
		status,
		history,
		keys,
		options,
		locale: overview.locales.find(({ lang }) => lang === 'ja') as never,
	});

	if (!file || !dictionary) throw new Error('Expected the page of a file and of a dictionary.');

	it('should hand out lists that a slot or an override cannot change', () => {
		// A list that was sorted for one page would be out of order for every page after it.
		for (const list of [
			overview.locales,
			overview.recentChanges,
			locale.files,
			locale.starters,
			'keys' in dictionary && dictionary.keys,
		]) {
			assert.ok(Array.isArray(list) && Object.isFrozen(list));
		}
	});

	it('should find the way back to the root from the page of any locale', () => {
		const { page } = localeData({
			status,
			history,
			keys,
			options,
			locale: { ...locale.locale, lang: 'zh/hant' },
		});

		assert.equal(page.path, 'zh/hant/index.html');
		assert.equal(page.root, '../../');
	});

	it('should link to the files before and after the one of the page', async () => {
		const first = await render(file);
		const last = await render(dictionary);

		assert.match(first, /<a[^>]*rel="prev" style="display:none">/);
		assert.match(
			first,
			/<a[^>]*href="[./]+ja\/src\/i18n\/en\.json\/" rel="next">.*?Next file.*?src\/i18n\/en\.json/,
		);
		assert.match(
			last,
			/<a[^>]*href="[./]+ja\/src\/content\/en\/guide\.mdx\/" rel="prev">.*?Previous file.*?guide\.mdx/,
		);
		assert.match(last, /<a[^>]*rel="next" style="display:none">/);
	});

	it('should keep every name apart from the direction of the dashboard', async () => {
		for (const page of [
			await render(overview),
			await render(overview, { layout: 'one-page' }),
			await render(locale),
			await render(file),
			await render(dictionary),
		]) {
			// Outside of a `<bdi>`, `src/` reads as `/src` in a right-to-left dashboard.
			assert.match(page, /<bdi>src\//);
			assert.doesNotMatch(
				page,
				/<(?!bdi\b|title>|span class="ln-sr">)[^<>]*>(?:src\/|i18n\/|hello|Update the source)/,
			);
		}
	});

	it('should escape the title of a locale page once', async () => {
		const page = await render({ ...locale, locale: { ...locale.locale, label: 'Ja & Co' } });

		assert.match(page, /<title>Ja &amp; Co \| /);
	});

	const render = (page: DashboardPage, userOptions: DashboardUserOptions = {}) =>
		renderPage(
			{
				config,
				status,
				options: DashboardOptionsSchema.parse(userOptions),
				now: new Date('2026-11-20T10:00:00Z'),
				links: createGitHostingLinks(config.repository),
				page,
			},
			{ head: { branch: 'main', shortHash: '4f2c1ab' } },
		);
	const mark = (name: string) => () => html`<i data-is="${name}"></i>`;

	describe('Slots', () => {
		it('should add the content of each slot at its place', async () => {
			const names = ['head', 'banner', 'headerEnd', 'beforeTitle', 'afterTitle', 'afterContent'];
			const page = await render(overview, {
				slots: Object.fromEntries(names.map((name) => [name, mark(name)])),
			});

			assert.match(page, /custom-0\.css">|dashboard\.css">/);
			assert.ok(page.includes('<i data-is="head"></i></head>'));
			assert.ok(page.includes('</header><i data-is="banner"></i><main'));
			assert.ok(
				page.includes('<div class="ln-header-end"><i data-is="headerEnd"></i><a class="ln-btn'),
			);
			assert.ok(
				page.includes(
					'<main class="ln-wrap ln-main"><i data-is="beforeTitle"></i><div class="ln-stack"><h1',
				),
			);
			assert.ok(
				page.includes('</p></div><i data-is="afterTitle"></i><section aria-labelledby="lang-h"'),
			);
			assert.ok(page.includes('<i data-is="afterContent"></i></main>'));
		});

		it('should tell a slot which page it is on, after the breadcrumbs of the page', async () => {
			const seen: DashboardContext[] = [];
			const page = await render(locale, {
				slots: {
					beforeTitle: (context) => {
						seen.push(context);
						return html`<a href="${context.page.root}">Home</a>`;
					},
				},
			});

			assert.ok(page.includes('</ol></nav><a href="../">Home</a><section class="ln-section">'));
			assert.deepEqual(Object.keys(seen[0] ?? {}).sort(), ['config', 'links', 'page', 'status']);
			assert.equal(seen[0]?.page, locale);
			assert.equal(seen[0]?.page.path, 'ja/index.html');
			assert.equal(seen[0]?.config, config);
			assert.equal(seen[0]?.status, status);
			assert.equal(typeof seen[0]?.links.source, 'function');
		});

		it('should escape a string, wait for a promise, and add nothing for nothing', async () => {
			const page = await render(overview, {
				slots: {
					banner: () => 'Tom & <Jerry>',
					afterTitle: async () => {
						await delay(5);
						return html`<p>Later</p>`;
					},
				},
			});

			assert.ok(page.includes('</header>Tom &amp; &lt;Jerry&gt;<main'));
			assert.ok(page.includes('</p></div><p>Later</p><section'));

			const plain = await render(overview);
			for (const nothing of [undefined, false, null, '']) {
				const slots = Object.fromEntries(
					['head', 'banner', 'headerEnd', 'beforeTitle', 'afterTitle', 'afterContent'].map(
						(name) => [name, () => nothing],
					),
				) as DashboardSlots;

				assert.equal(await render(overview, { slots }), plain, String(nothing));
			}
		});

		it('should add every content of an array, and write a number', async () => {
			const page = await render(overview, {
				slots: { banner: () => [html`<b>One</b>`, 'two & three', 4] },
			});

			assert.ok(page.includes('</header><b>One</b>two &amp; three4<main'));
		});

		it('should say which slot failed, and on which page', async () => {
			await assert.rejects(
				render(locale, {
					slots: {
						banner: () => {
							throw new Error('boom');
						},
					},
				}),
				/`banner` slot.*`ja\/index\.html`.*boom/,
			);

			// Also when a promise in a returned list rejects after the slot returns.
			await assert.rejects(
				render(locale, {
					slots: { banner: () => ['Hi', Promise.reject(new Error('later boom'))] },
				}),
				/`banner` slot.*`ja\/index\.html`.*later boom/,
			);
		});
	});

	describe('Overrides', () => {
		const onePage = { layout: 'one-page' } as const;

		const parts: [keyof DashboardOverrides, DashboardPage, string, DashboardUserOptions?][] = [
			['meta', overview, '<title>'],
			['header', overview, 'class="ln-header"'],
			['themeSelect', overview, 'class="ln-menu"'],
			['breadcrumbs', locale, 'class="ln-crumbs"'],
			['pageTitle', overview, 'class="ln-h1"'],
			['footer', overview, 'class="ln-footer"'],
			['locales', overview, 'id="lang-h"'],
			['recentChanges', overview, 'id="recent-h"'],
			['matrix', overview, 'role="grid"', onePage],
			['starters', locale, 'id="start-h"'],
			['files', locale, 'class="ln-ft"'],
			['editor', file, 'id="tr-editor"'],
			['keys', dictionary, 'class="ln-kt'],
			['pagination', file, 'class="ln-pager"'],
		];

		it('should put each override in the place of its part', async () => {
			for (const [name, page, written, userOptions] of parts) {
				const plain = await render(page, userOptions);
				assert.ok(plain.includes(written), `${name} writes ${written}`);

				const replaced = await render(page, { ...userOptions, overrides: { [name]: mark(name) } });
				assert.ok(replaced.includes(`<i data-is="${name}"></i>`), name);
				assert.ok(!replaced.includes(written), `${name} no longer writes ${written}`);
				assert.ok(replaced.includes('<!doctype html>') && replaced.includes('</html>'), name);
			}
		});

		it('should hand an override the page and the part as the dashboard builds it', async () => {
			for (const [name, page, written, userOptions] of parts) {
				const seen: (DashboardContext & { defaultContent?: unknown })[] = [];
				const wrapped = await render(page, {
					...userOptions,
					overrides: {
						[name]: (context: DashboardContext & { defaultContent: unknown }) => {
							seen.push(context);
							return html`<!--before ${name}-->${context.defaultContent}<!--after ${name}-->`;
						},
					},
				});
				const plain = await render(page, userOptions);

				assert.equal(seen.length, 1, name);
				assert.equal(seen[0]?.page, page, name);
				// Returning the default gives the same page as no override.
				assert.ok(wrapped.includes(written), name);
				assert.equal(
					wrapped.replace(`<!--before ${name}-->`, '').replace(`<!--after ${name}-->`, ''),
					plain,
					name,
				);
			}
		});

		it('should give the parts of a page the data they show', async () => {
			const files = await render(locale, {
				overrides: { files: ({ page }) => html`<p>${page.files.length} files</p>` },
			});
			const changes = await render(file, {
				overrides: {
					editor: ({ page }) => html`<p>${page.diff?.added} added</p>`,
				},
			});
			const texts = await render(dictionary, {
				overrides: {
					keys: ({ page }) => html`<p>${page.keys.map(({ text }) => text).join(', ')}</p>`,
				},
			});

			assert.ok(files.includes('<p>2 files</p>'));
			assert.ok(changes.includes('<p>1 added</p>'));
			assert.ok(texts.includes('<p>こんにちは</p>'));
		});

		it('should only load the script of a part that is still on the page', async () => {
			const scripts = async (page: DashboardPage, overrides: DashboardOverrides) =>
				[...(await render(page, { overrides })).matchAll(/_lunaria\/(\w+)\.js/g)].map(
					([, name]) => name,
				);

			const gone = () => html`<p>Mine</p>`;
			const kept: DashboardOverrides['footer'] = ({ defaultContent }) => defaultContent;

			assert.deepEqual(await scripts(overview, {}), ['theme', 'overview']);
			assert.deepEqual(await scripts(overview, { locales: gone }), ['theme', 'overview']);
			assert.deepEqual(await scripts(overview, { locales: gone, recentChanges: gone }), ['theme']);
			assert.deepEqual(await scripts(overview, { locales: kept as never, recentChanges: gone }), [
				'theme',
				'overview',
			]);
			assert.deepEqual(await scripts(overview, { themeSelect: gone }), ['overview']);
			assert.deepEqual(await scripts(overview, { header: gone }), ['overview']);
			assert.deepEqual(await scripts(overview, { header: kept }), ['theme', 'overview']);
			assert.deepEqual(await scripts(locale, { files: gone }), ['theme']);
			assert.deepEqual(await scripts(file, { editor: gone }), ['theme', 'pagination']);
			assert.deepEqual(await scripts(dictionary, { keys: gone, pagination: gone }), ['theme']);
		});

		it('should wait for an override, and say which one failed on which page', async () => {
			const page = await render(overview, {
				overrides: {
					footer: async ({ defaultContent }) => {
						await delay(5);
						return html`${defaultContent}<p>Sponsors</p>`;
					},
				},
			});

			assert.ok(page.includes('</footer><p>Sponsors</p>'));

			await assert.rejects(
				render(file, {
					overrides: {
						editor: async () => {
							throw new Error('boom');
						},
					},
				}),
				/`editor` override.*`ja\/src\/content\/en\/guide\.mdx\/index\.html`.*boom/,
			);
		});
	});
});
