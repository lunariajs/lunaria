import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
	localeData,
	type readHistory,
	summarizeLocales,
} from '../../../src/dashboard/data/pages.ts';
import { DashboardOptionsSchema } from '../../../src/dashboard/schema.ts';
import { localePage, makeConfig, makeEntry, makeKeys } from '../fixtures.ts';

describe('Locale page', () => {
	const commit = (date: string) => ({
		commit: makeEntry({ path: 'x', date, localizations: {} }).source.git.latestCommit,
		tracked: true,
	});

	const status = [
		makeEntry({
			path: 'src/content/en/guides/i18n.mdx',
			localizations: { ja: { status: 'outdated', date: '2026-08-17' } },
		}),
		makeEntry({
			path: 'src/content/en/guides/images.mdx',
			localizations: { ja: { status: 'outdated', date: '2026-10-30' } },
		}),
		makeEntry({
			path: 'src/content/en/guides/<fonts>.mdx',
			localizations: { ja: 'missing' },
		}),
		makeEntry({
			path: 'src/content/en/index.mdx',
			localizations: { ja: { status: 'up-to-date', date: '2026-11-09' } },
		}),
		makeEntry({
			path: 'src/content/en/ui/en.json',
			type: 'dictionary',
			localizations: {
				ja: { status: 'outdated', date: '2026-09-16', missingKeys: [['a'], ['b', 'c']] },
			},
		}),
	];

	(status[2] as (typeof status)[number]).source.contents = 'Short page.\n';

	const history: Awaited<ReturnType<typeof readHistory>> = [
		{
			added: new Date('2025-03-04'),
			changes: {
				ja: {
					commits: [commit('2026-11-01'), commit('2026-10-01')],
					diff: { added: 40, removed: 0, lines: [] },
				},
			},
		},
		{
			added: new Date('2025-03-04'),
			changes: {
				ja: {
					commits: [commit('2026-11-02')],
					diff: { added: 6, removed: 0, lines: [] },
				},
			},
		},
		{ added: new Date('2026-06-06'), changes: { ja: undefined } },
		{
			added: new Date('2025-03-04'),
			changes: { ja: { commits: [], diff: undefined } },
		},
		{
			added: new Date('2025-03-04'),
			changes: { ja: { commits: [], diff: undefined } },
		},
	];

	const render = (lang = 'ja', entries = status, entriesHistory = history) =>
		String(
			localePage({
				config: makeConfig(),
				status: entries,
				history: entriesHistory,
				keys: entries.map((entry) =>
					entry.type === 'dictionary'
						? {
								ja: {
									keys: [
										{
											key: ['a'],
											source: 'A',
											optional: false,
											text: 'あ',
											previous: 'a',
											status: 'outdated' as const,
										},
									],
									extraTexts: [],
								},
							}
						: undefined,
				),
				options: DashboardOptionsSchema.parse({
					basesToHide: ['src/content/en/'],
				}),
				lang,
			}),
		);

	it('should head the page with the locale and its progress', () => {
		const page = render();

		assert.ok(page.includes('<h1 class="ln-h1" lang="ja">Japanese</h1>'));
		assert.ok(page.includes('<span class="ln-tag">ja</span>'));
		assert.ok(page.includes('aria-label="1 up to date, 3 outdated, 1 missing of 5"'));
		assert.ok(page.includes('1 up to date, 3 outdated, 1 missing<'));
	});

	it('should title the locale with only its own name and lang', () => {
		const page = String(
			localePage({
				config: makeConfig({ locales: [{ label: '日本語', lang: 'ja' }] }),
				status,
				history,
				keys: status.map(() => undefined),
				options: DashboardOptionsSchema.parse({}),
				lang: 'ja',
			}),
		);

		assert.ok(
			page.includes('<h1 class="ln-h1" lang="ja">日本語</h1><span class="ln-tag">ja</span>'),
		);
		assert.ok(!page.includes('Japanese'));
	});

	it('should say what is left to do in each file', () => {
		const page = render();

		assert.ok(page.includes('>2 commits behind<'));
		assert.ok(page.includes('>1 commit behind<'));
		// A missing file has no changes to tell, so it says how much there is to localize.
		assert.ok(page.includes('>1 line to localize<'));
		assert.ok(!page.includes('Source added'));
		assert.ok(page.includes('>1 key outdated, 2 keys missing<'));
		// Nothing is left to do in a file that is up to date, which its icon already says.
		assert.match(
			page,
			/<bdi>index\.mdx<\/bdi>.*?<div role="cell" class="ln-ft-c ln-wide ln-muted ln-body-sm num"><\/div>/,
		);
		assert.ok(page.includes('Aug 17, 2026'));
		assert.match(
			page,
			/data-status="missing"(?:(?!role="row").)*<div role="cell" class="ln-ft-c ln-ft-end ln-wide ln-muted ln-body-sm num"><\/div>/,
		);
	});

	it('should find the draft of each file by the name the page of the file gives it', () => {
		const page = render();

		assert.ok(
			page.includes('data-draft-file="https://example.com/edit/src/content/ja/guides/i18n.mdx"'),
		);
		// The same name before and after a missing file is created.
		assert.ok(
			page.includes(
				'data-draft-file="https://example.com/edit/src/content/ja/guides/&lt;fonts&gt;.mdx"',
			),
		);
	});

	it('should only tell the keys of a dictionary, not the commits that changed them', () => {
		const dictionary = makeEntry({
			path: 'src/content/en/ui/en.json',
			type: 'dictionary',
			localizations: { ja: { status: 'outdated', date: '2026-09-16' } },
		});
		const page = render('ja', [dictionary], [history[0] as (typeof history)[number]]);

		assert.ok(page.includes('>1 key outdated<'));
		assert.ok(!page.includes('behind'));
	});

	it('should show the date of the last update that counts, as the page of the file does', () => {
		const entry = makeEntry({
			path: 'src/content/en/index.mdx',
			localizations: { ja: { status: 'up-to-date', date: '2026-03-01' } },
		});
		const [localization] = entry.localizations;

		assert.ok(localization && localization.status !== 'missing');
		localization.git.latestCommit = {
			...localization.git.latestCommit,
			date: new Date('2026-06-01T00:00:00Z'),
		};

		const page = render('ja', [entry], [history[3] as (typeof history)[number]]);

		assert.ok(page.includes('Mar 1, 2026'));
		assert.ok(!page.includes('Jun 1, 2026'));
	});

	it('should sort the files by path or by last update', () => {
		const page = render();

		assert.ok(page.includes('aria-sort="none" data-sort="path"'));
		assert.ok(page.includes('aria-sort="none" data-sort="recent"'));
		assert.match(
			page,
			new RegExp(`data-path="index\\.mdx" data-recent="${Date.parse('2026-11-09')}"`),
		);
		assert.match(page, /data-path="guides\/&lt;fonts&gt;\.mdx" data-recent="0"/);
	});

	it('should count the files of each status in its filter', () => {
		const page = render();

		for (const [name, label, count] of [
			['up-to-date', 'Up to date', 1],
			['outdated', 'Outdated', 3],
			['missing', 'Missing', 1],
		]) {
			assert.match(
				page,
				new RegExp(
					`data-status="${name}"><svg[^>]*aria-hidden="true">.*?</svg><span class="ln-seg-label">${label}</span> <span class="num">${count}</span></button>`,
				),
			);
		}

		assert.ok(!page.includes('ln-legend'));
	});

	it('should group the files by folder and link each to its page', () => {
		const page = render();

		assert.match(
			page,
			/<bdi>guides\/<\/bdi><\/span><span class="ln-meta num">0 up to date, 2 outdated, 1 missing/,
		);
		assert.ok(
			page.includes(
				'<a class="ln-quiet ln-path" href="../ja/src/content/en/guides/i18n.mdx/"><span class="ln-sr"><bdi>guides/</bdi></span><bdi>i18n.mdx</bdi></a>',
			),
		);
		assert.ok(page.includes('<bdi>content/ja/ui/en.json</bdi></a>'));
		// A path is text, whatever it contains.
		assert.ok(page.includes('<bdi>&lt;fonts&gt;.mdx</bdi></a>'));
		assert.ok(page.includes('data-status="missing" data-path="guides/&lt;fonts&gt;.mdx"'));
	});

	it('should embed every plural form of the count texts', () => {
		const page = render();

		assert.match(page, /<span class="ln-count num" role="status">\d+ files<\/span>/);
		assert.ok(page.includes('data-count-of="&quot;{count} of {total} files&quot;"'));
		assert.ok(
			page.includes(
				'data-show-all="{&quot;one&quot;:&quot;Show all {count} file&quot;,&quot;other&quot;:&quot;Show all {count} files&quot;}"',
			),
		);
	});

	it('should list the files outside of any folder first, with no folder row of their own', () => {
		const files = render().split('id="files-h"')[1] ?? '';

		assert.doesNotMatch(files, /data-folder="\."/);
		assert.ok(files.includes('data-in="." data-status="up-to-date" data-path="index.mdx"'));
		assert.ok(files.includes('<bdi>index.mdx</bdi></a>'));
		// After a folder, these files would read as inside it.
		assert.ok(files.indexOf('data-path="index.mdx"') < files.indexOf('data-folder="guides"'));
	});

	it('should link each file to the ones before and after it in the list', () => {
		const { page, filePages } = localeData({
			status,
			history,
			keys: status.map(() => undefined),
			options: DashboardOptionsSchema.parse({ basesToHide: ['src/content/en/'] }),
			locale: summarizeLocales(makeConfig(), status, [])[1] as never,
		});
		const paths = [
			'index.mdx',
			'guides/i18n.mdx',
			'guides/images.mdx',
			'guides/<fonts>.mdx',
			'src/content/ja/ui/en.json',
		];

		assert.deepEqual(
			page.files.map(({ path }) => path),
			paths,
		);
		assert.deepEqual(
			filePages.map(({ previous, file, next }) => [previous?.path, file.path, next?.path]),
			paths.map((path, index) => [paths[index - 1], path, paths[index + 1]]),
		);
	});

	it('should put the last update of each file at the end of the table', () => {
		const files = render().split('id="files-h"')[1] ?? '';
		const rows = files.match(/data-path="/g)?.length ?? 0;

		assert.ok(
			files.includes(
				'<div role="columnheader" class="ln-ft-c ln-ft-h ln-ft-end ln-wide" aria-sort="none" data-sort="recent">',
			),
		);
		assert.equal(
			files.match(/<div role="cell" class="ln-ft-c ln-ft-end ln-wide ln-muted ln-body-sm num">/g)
				?.length,
			rows,
		);
	});

	it('should call the starters files to start with', () => {
		assert.ok(
			render().includes(
				'<h2 id="start-h" class="ln-h2">Good files to start with</h2><div class="ln-starters">',
			),
		);
	});

	it('should start with quick updates, then the shortest missing files', () => {
		const starters = render().split('id="start-h"')[1]?.split('</section>')[0] ?? '';

		assert.ok(starters.indexOf('guides/images.mdx') < starters.indexOf('guides/i18n.mdx'));
		assert.ok(starters.indexOf('guides/i18n.mdx') < starters.indexOf('fonts'));
		assert.ok(starters.includes('>1 commit behind, 6 lines changed<'));
		assert.ok(starters.includes('>1 line to localize<'));
		assert.ok(starters.indexOf('fonts') < starters.indexOf('en.json'));
	});

	describe('With only dictionaries', () => {
		const dictionary = (path: string, status: 'up-to-date' | 'outdated' | 'missing') =>
			makeEntry({ path, type: 'dictionary', localizations: { ja: status } });
		const renderDictionaries = (
			entries: [
				path: string,
				status: 'up-to-date' | 'outdated' | 'missing',
				keys: Parameters<typeof makeKeys>[0],
			][],
		) =>
			String(
				localePage({
					config: makeConfig(),
					status: entries.map(([path, status]) => dictionary(path, status)),
					history: [],
					keys: entries.map(([, , statuses]) => ({ ja: makeKeys(statuses) })),
					options: DashboardOptionsSchema.parse({}),
					lang: 'ja',
				}),
			);

		const page = renderDictionaries([
			['i18n/en/new.json', 'missing', ['missing', 'missing', 'missing', 'optional']],
			['i18n/en/nav.json', 'outdated', ['up-to-date', 'outdated']],
			['i18n/en/ui.json', 'up-to-date', ['up-to-date']],
		]);

		it('should count the keys of the locale and of each folder', () => {
			assert.ok(page.includes('>2 up to date, 1 outdated, 3 missing</p>'));
			assert.ok(page.includes('num">2 up to date, 1 outdated, 3 missing</span>'));
		});

		it('should only show a progress bar for the locale', () => {
			assert.equal(page.match(/class="ln-bar[ "]/g)?.length, 1);
		});

		it('should start with the dictionaries that have the fewest keys left', () => {
			const starters = page.split('id="start-h"')[1]?.split('</section>')[0] ?? '';

			assert.ok(starters.indexOf('nav.json') < starters.indexOf('new.json'));
			assert.ok(!starters.includes('ui.json'));
			assert.ok(starters.includes('>3 keys to localize<'));
		});
	});

	it('should leave out the starters when no file left to update is a good one', () => {
		const entry = makeEntry({
			path: 'src/content/en/index.mdx',
			localizations: { ja: { status: 'outdated', date: '2026-03-01' } },
		});
		const page = render('ja', [entry], [history[3] as (typeof history)[number]]);

		assert.ok(!page.includes('start-h'));
		assert.ok(!page.includes('Every file is up to date'));
	});

	it('should say so when every file is up to date', () => {
		const page = render(
			'ja',
			[status[3] as (typeof status)[number]],
			[history[3] as (typeof history)[number]],
		);

		assert.ok(page.includes('Every file is up to date in Japanese.'));
	});
});
