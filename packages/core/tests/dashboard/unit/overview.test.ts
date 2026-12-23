import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { DashboardOptionsSchema } from '../../../src/dashboard/schema.ts';
import type { DashboardUserOptions } from '../../../src/dashboard/types.ts';
import type { StatusEntry } from '../../../src/status/types.ts';
import { makeConfig, makeEntry, makeKeys, overviewPage } from '../fixtures.ts';

describe('Overview page', () => {
	function render(
		status: StatusEntry[],
		userOptions: DashboardUserOptions = {},
		config: Parameters<typeof makeConfig>[0] = {},
	) {
		return String(
			overviewPage({
				config: makeConfig(config),
				status,
				options: DashboardOptionsSchema.parse(userOptions),
				now: new Date('2026-11-21T12:00:00Z'),
				sourceUrl: (path) => `https://github.com/lunariajs/lunaria/blob/main/${path}`,
			}),
		);
	}

	const status = [
		makeEntry({
			path: 'src/content/en/a.mdx',
			date: '2026-11-10',
			message: 'Rewrite <the> intro',
			localizations: {
				es: { status: 'up-to-date', date: '2026-02-10' },
				ja: { status: 'outdated', date: '2026-06-30' },
			},
		}),
		makeEntry({
			path: 'src/content/en/b.mdx',
			date: '2026-11-05',
			localizations: { es: { status: 'up-to-date', date: '2026-01-05' }, ja: 'missing' },
		}),
		makeEntry({
			path: 'src/content/en/c.mdx',
			date: '2026-10-01',
			localizations: { es: 'missing', ja: 'missing' },
		}),
		makeEntry({
			path: 'src/content/en/d.mdx',
			date: '2026-09-01',
			localizations: { es: { status: 'outdated', date: '2026-01-20' }, ja: 'missing' },
		}),
	];

	it('should say how much is tracked', () => {
		const page = render(status);

		assert.ok(page.includes('<h1 class="ln-h1">Localization status</h1>'));
		assert.ok(page.includes('4 source files, tracked in 2 locales'));
	});

	it('should count a single locale as one', () => {
		const page = render(status, {}, { locales: [{ label: 'Spanish', lang: 'es' }] });

		assert.ok(page.includes('4 source files, tracked in 1 locale<'));
	});

	it('should count keys when every file is a dictionary', () => {
		const dictionary = makeEntry({
			path: 'src/i18n/en.json',
			type: 'dictionary',
			localizations: { es: 'outdated', ja: 'missing' },
		});
		const keys = {
			es: makeKeys([
				...Array.from({ length: 1200 }, () => 'up-to-date' as const),
				...Array.from({ length: 300 }, () => 'missing' as const),
			]),
			ja: makeKeys(Array.from({ length: 1500 }, () => 'missing' as const)),
		};
		const renderKeys = (count: number) =>
			String(
				overviewPage({
					config: makeConfig(),
					status: Array.from({ length: count }, () => dictionary),
					keys: Array.from({ length: count }, () => keys),
					options: DashboardOptionsSchema.parse({}),
					now: new Date('2026-11-21T12:00:00Z'),
					sourceUrl: (path) => path,
				}),
			);

		const page = renderKeys(1);

		assert.ok(page.includes('1,500 keys, tracked in 2 locales'));
		assert.ok(page.includes('<span class="ln-meta num">80%</span>'));
		assert.ok(
			page.includes('aria-label="Spanish: 1,200 up to date, 0 outdated, 300 missing of 1,500"'),
		);
		assert.ok(page.includes('num">1,200</div>'));
		assert.ok(page.includes('data-lang="es" data-up="1200" data-out="0" data-miss="300"'));
		assert.ok(!page.includes('Recent source changes'));

		assert.ok(renderKeys(2).includes('3,000 keys, tracked in 2 locales'));
		assert.ok(renderKeys(2).includes('Recent source changes'));
	});

	it('should round the progress down, so 100% means every file', () => {
		const files = [1, 2, 3].map((number) =>
			makeEntry({
				path: `src/content/en/${number}.mdx`,
				localizations: { es: number === 3 ? 'outdated' : 'up-to-date', ja: 'up-to-date' },
			}),
		);
		const page = render(files);

		assert.ok(page.includes('<span class="ln-meta num">66%</span>'));
		assert.ok(page.includes('<span class="ln-meta num">100%</span>'));
	});

	it('should list every locale with its counts and progress', () => {
		const page = render(status);

		assert.ok(page.includes('aria-label="Spanish: 2 up to date, 1 outdated, 1 missing of 4"'));
		assert.ok(page.includes('aria-label="Japanese: 0 up to date, 1 outdated, 3 missing of 4"'));
		assert.ok(page.includes('style="width: 50.0%;"'));
		// Every column is there at any width, so the progress isn't repeated under the name.
		assert.equal(page.match(/50%<|50% up to date/g)?.length, 1);
		assert.ok(page.includes('data-lang="es" data-up="2" data-out="1" data-miss="1"'));
		assert.equal(render([status[2] as StatusEntry]).includes('since the last update'), false);
	});

	it('should put the last update at the end of the table', () => {
		const page = render(status);

		assert.match(page, /class="[^"]*ln-lt-end[^"]*" aria-sort="none" data-sort="recent"/);
		assert.equal(
			page.match(/<div role="cell" class="ln-lt-c ln-lt-col ln-lt-end[^"]*">/g)?.length,
			2,
		);
	});

	it('should show the counts and last updates in the muted color of the files table', () => {
		const page = render(status);

		assert.equal(page.match(/<div role="cell" class="ln-lt-c ln-lt-end[^"]*ln-muted/g)?.length, 6);
		assert.equal(page.match(/<div role="cell" class="ln-lt-c ln-lt-col[^"]*ln-muted/g)?.length, 2);
	});

	it('should mark locales quiet after six months', () => {
		const page = render(status);

		assert.ok(page.includes('Feb 10, 2026'));
		assert.ok(page.includes('9 months since the last update'));
		assert.ok(page.includes('Jun 30, 2026'));
		assert.ok(!page.includes('5 months since the last update'));
	});

	it('should link each locale to its page and use relative links', () => {
		const page = render(status);

		assert.ok(page.includes('<a class="ln-quiet" href="es/" lang="es" dir="ltr"'));
		assert.ok(!page.includes('href="/'));
	});

	it('should point each locale at the files below on the one-page layout', () => {
		const page = render(status, { layout: 'one-page' });

		assert.ok(
			page.includes(
				'<a class="ln-quiet" href="#files-h" lang="es" dir="ltr" style="font-weight: 600;" aria-label="Spanish: show its outdated files">Spanish</a>',
			),
		);
		assert.ok(!page.includes('Recent source changes'));
	});

	it('should list recent source changes with the locales they made outdated', () => {
		const page = render(status, { basesToHide: ['src/content/en/'] });

		assert.ok(
			page.includes(
				'<a class="ln-quiet ln-path" href="ja/src/content/en/a.mdx/" aria-label="a.mdx, Japanese"><bdi>a.mdx</bdi></a>',
			),
		);
		// A commit message is text, whatever it contains.
		assert.ok(
			page.includes(
				'<bdi>Rewrite &lt;the&gt; intro</bdi>\u00a0<span aria-hidden="true">·</span> <span class="num" style="white-space: nowrap;">Nov 10, 2026</span>',
			),
		);
		assert.ok(page.includes('<a class="ln-tag" href="ja/src/content/en/a.mdx/" title="Japanese">'));
		assert.ok(page.indexOf('>a.mdx<') < page.indexOf('>b.mdx<'));
	});

	it('should title the recent changes above their card, like every other section', () => {
		assert.ok(
			render(status).includes(
				'<h2 id="recent-h" class="ln-h2">Recent source changes</h2><div class="ln-card">',
			),
		);
	});

	it('should list every locale a change made outdated', () => {
		const langs = ['es', 'ja', 'fr', 'de', 'pt'];
		const page = render([
			makeEntry({
				path: 'src/content/en/a.mdx',
				localizations: Object.fromEntries(
					langs.map((lang) => [lang, { status: 'outdated', date: '2025-12-01' }]),
				),
			}),
		]);

		for (const lang of langs) assert.ok(page.includes(`href="${lang}/src/content/en/a.mdx/"`));
		assert.ok(!page.includes('data-more'));
	});

	it('should open a change that made nothing outdated in a locale that misses the file', () => {
		const page = render([
			makeEntry({
				path: 'src/content/en/a.mdx',
				localizations: { es: { status: 'up-to-date', date: '2025-12-01' }, ja: 'missing' },
			}),
		]);

		assert.ok(page.includes('<a class="ln-quiet ln-path" href="ja/src/content/en/a.mdx/"'));
	});

	it('should name a change of a file with no localizations without a link', () => {
		const page = render([makeEntry({ path: 'src/content/en/a.mdx', localizations: {} })]);

		assert.ok(page.includes('<span class="ln-path"><bdi>src/content/en/a.mdx</bdi></span>'));
	});

	it('should leave out the recent changes when nothing is tracked', () => {
		assert.ok(!render([]).includes('Recent source changes'));
		assert.ok(render([]).includes('0 source files, tracked in 2 locales'));
	});
});
