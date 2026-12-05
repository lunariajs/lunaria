import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import type { readHistory } from '../../../src/dashboard/data/pages.ts';
import { DashboardOptionsSchema } from '../../../src/dashboard/schema.ts';
import { diffSource } from '../../../src/status/diff.ts';
import type { StatusEntry } from '../../../src/status/types.ts';
import { filePage, links, makeConfig, makeEntry } from '../fixtures.ts';

describe('File page', () => {
	const commit = (date: string, message: string, tracked = true) => ({
		commit: makeEntry({ path: 'x', date, message, localizations: {} }).source.git.latestCommit,
		tracked,
	});

	const render = (
		status: 'up-to-date' | 'outdated' | 'missing',
		history:
			| (Omit<
					NonNullable<
						NonNullable<Awaited<ReturnType<typeof readHistory>>[number]>['changes'][string]
					>,
					'diff'
			  > & { base: string | undefined })
			| undefined,
		{ config = makeConfig(), dir = 'ltr' as 'ltr' | 'rtl' } = {},
	) => {
		const entry = makeEntry({
			path: 'src/content/en/guides/<i18n>.mdx',
			localizations: { ja: status === 'missing' ? status : { status, date: '2026-08-17' } },
		});
		entry.source.contents = 'Intro\n\nAdd a `locales` array.\n<Steps>\n';

		const [localization] = entry.localizations;
		if (localization?.status !== 'missing') {
			(localization as { contents: string }).contents = '導入\n</textarea>\n';
		}

		return String(
			filePage({
				config,
				entry: entry as StatusEntry,
				history: {
					added: new Date('2025-03-04'),
					changes: {
						ja: history && {
							...history,
							// The history compares the source with what it was, once for all the locales.
							diff:
								history.base === undefined
									? undefined
									: diffSource(history.base, entry.source.contents),
						},
					},
				},
				options: DashboardOptionsSchema.parse({ basesToHide: ['src/content/en/'] }),
				locale: { lang: 'ja', label: '日本語', dir },
				links,
			}),
		);
	};

	const outdated = () =>
		render('outdated', {
			commits: [
				commit('2026-11-17', 'Switch <locales> to an array'),
				commit('2026-11-16', 'fix typo', false),
				commit('2026-11-02', 'Reword the intro'),
			],
			base: 'Intro\n\nAdd a `locales` object.\n<Steps>\n',
		});

	it('should say what the source did since the last update of an outdated file', () => {
		const page = outdated();

		assert.ok(page.includes('<h1 class="ln-h1 ln-mono"><bdi>guides/&lt;i18n&gt;.mdx</bdi></h1>'));
		assert.match(
			page,
			/<span class="ln-pill ln-pill-outdated"><svg[^>]*>.*?<\/svg>Outdated<\/span>/,
		);
		assert.ok(page.includes('>2 commits behind, last updated on Aug 17, 2026.<'));
		assert.ok(
			page.includes(
				'<a class="ln-btn ln-btn-sm ln-icon-btn" href="https://example.com/commits/src/content/en/guides/&lt;i18n&gt;.mdx?since=2026-08-17" aria-label="Source history on GitHub" title="Source history on GitHub"><svg',
			),
		);
		assert.ok(
			page.includes('href="https://example.com/blob/src/content/en/guides/&lt;i18n&gt;.mdx"'),
		);
		assert.ok(
			page.includes('href="https://example.com/blob/src/content/ja/guides/&lt;i18n&gt;.mdx"'),
		);
		assert.ok(page.includes('Localization on GitHub'));
	});

	it('should show the whole source with the lines added and removed', () => {
		const page = outdated();

		// One element per line, numbered by the stylesheet, as a long file has thousands.
		assert.ok(
			page.includes(
				'tabindex="0"><div>Intro</div><div></div><div class="ln-del"><span class="ln-sr">Removed: </span>Add a `locales` <span class="ln-hl-del">object</span>.</div><div class="ln-add"><span class="ln-sr">Added: </span>Add a `locales` <span class="ln-hl-add">array</span>.</div><div>&lt;Steps&gt;</div></div>',
			),
		);
		assert.match(page, /role="status"[^>]*>1 change</);
		assert.match(
			page,
			/data-step="-1">.*?<\/button><span[^>]*data-of=.*?<button[^>]*data-step="1">/,
		);
	});

	it('should copy the source with a button that is only an icon', () => {
		const page = outdated();

		assert.match(
			page,
			/<button class="ln-btn ln-btn-sm ln-btn-ghost ln-icon-btn" type="button" aria-label="Copy English" title="Copy English" style="display:none" data-copy="Copied"><svg[^>]*><use href="#ln-icon-copy"><\/use><\/svg><\/button>/,
		);
	});

	it('should let the keyboard reach the parts that scroll on their own', () => {
		const page = outdated();

		// Not every browser puts a scrolling region in the Tab order.
		assert.ok(page.includes('<span class="ln-h3" id="source-h" lang="en">English</span>'));
		assert.ok(
			page.includes(
				'<div class="ln-src" lang="en" dir="ltr" role="region" aria-labelledby="source-h" tabindex="0">',
			),
		);
	});

	it('should show in the source the lines removed at its end', () => {
		const page = render('outdated', {
			commits: [commit('2026-11-17', 'Remove the last steps')],
			base: 'Intro\n\nAdd a `locales` object.\n<Steps>\nGone 1\nGone 2\n',
		});

		assert.ok(
			page.includes(
				'<div>&lt;Steps&gt;</div><div class="ln-del"><span class="ln-sr">Removed: </span>Gone 1</div><div class="ln-del"><span class="ln-sr">Removed: </span>Gone 2</div></div>',
			),
		);
		assert.match(page, /role="status"[^>]*>2 changes</);
	});

	it('should count a rewritten line and the lines removed after it as one change', () => {
		const page = render('outdated', {
			commits: [commit('2026-11-17', 'Shorten the intro')],
			base: 'Intro\n\nAdd a `locales` object.\nAnd more.\n<Steps>\n',
		});

		assert.ok(
			page.includes('<div class="ln-del"><span class="ln-sr">Removed: </span>And more.</div>'),
		);
		assert.match(page, /role="status"[^>]*>1 change</);
	});

	it('should open the editor with the localization of an existing file', () => {
		const page = outdated();

		assert.match(
			page,
			/<textarea id="tr-editor" class="ln-textarea" lang="ja" dir="ltr"[^>]*>\n導入\n&lt;\/textarea&gt;\n<\/textarea>/,
		);
		// The draft is named by the file it edits, as another project can be on the same domain.
		assert.ok(
			page.includes(
				'data-draft-file="https://example.com/edit/src/content/ja/guides/&lt;i18n&gt;.mdx"',
			),
		);
		assert.ok(
			page.includes('data-url="https://example.com/edit/src/content/ja/guides/&lt;i18n&gt;.mdx"'),
		);
		assert.ok(page.includes('>Edit the localization to propose changes.</span>'));
		// The script shows it for a draft started from another version of the file.
		assert.match(
			page,
			/<span class="ln-warn" style="display:none" data-stale>.*?This file changed since your draft was saved\./,
		);
		assert.match(page, /data-role="send"[^>]*>Copy and open GitHub</);
		assert.doesNotMatch(page, /data-new|data-prefill/);
	});

	it('should have no diff for a file that is up to date', () => {
		const page = render('up-to-date', { commits: [], base: undefined });

		assert.match(page, /ln-pill-up-to-date"><svg[^>]*>.*?<\/svg>Up to date<\/span>/);
		assert.ok(page.includes('Last updated on Aug 17, 2026.'));
		assert.doesNotMatch(page, /class="ln-(add|del)"/);
		assert.ok(!page.includes('Source history on GitHub'));
	});

	it('should link the commits of an outdated file whose earlier source is not known', () => {
		const page = render('outdated', {
			commits: [commit('2026-11-17', 'Move the page')],
			base: undefined,
		});

		assert.ok(page.includes('>1 commit behind, last updated on Aug 17, 2026.<'));
		assert.ok(page.includes('Source history on GitHub'));
		assert.doesNotMatch(page, /class="ln-(add|del)"/);
	});

	it('should not say the source changed for a file outdated with no source changes since', () => {
		// Like a dictionary whose keys changed before its last update, which left them as they were.
		const page = render('outdated', { commits: [], base: undefined });

		assert.ok(page.includes('Last updated on Aug 17, 2026, with keys left to update.'));
		assert.ok(!page.includes('behind'));
	});

	it('should open the editor of a missing file with the text of its source pane', () => {
		const page = render('missing', undefined);

		assert.match(page, /ln-pill-missing"><svg[^>]*>.*?<\/svg>Missing<\/span>/);
		assert.ok(page.includes('Source added on Mar 4, 2025, not localized yet.'));
		assert.doesNotMatch(page, /Localization on GitHub/);
		assert.match(page, /<textarea[^>]* data-from-source="newline">\n<\/textarea>/);
		// The name of its draft stays the same once the file is created.
		assert.ok(
			page.includes(
				'data-draft-file="https://example.com/edit/src/content/ja/guides/&lt;i18n&gt;.mdx" data-url="https://example.com/new?filename=src/content/ja/guides/&lt;i18n&gt;.mdx" data-new data-prefill',
			),
		);
		assert.ok(page.includes('>Localize the source text to create the file.</span>'));
		assert.match(page, /data-role="send"[^>]*>Create file on GitHub</);
	});

	it('should discard a draft with a single button', () => {
		const page = outdated();

		assert.match(page, /<button[^>]*data-role="discard">Discard<\/button>/);
		assert.equal(page.match(/data-role="(discard|keep)/g)?.length, 1);
	});

	it('should name GitLab and never prefill its new files', () => {
		const page = render('missing', undefined, {
			config: makeConfig({
				repository: { name: 'lunariajs/lunaria', branch: 'main', rootDir: '.', hosting: 'gitlab' },
			}),
		});

		assert.ok(page.includes('Source on GitLab'));
		assert.match(page, /data-role="send"[^>]*>Create file on GitLab</);
		assert.ok(page.includes(' data-new>'));
	});

	it('should show the source in the direction of its language', () => {
		const page = render('missing', undefined, {
			config: makeConfig({ sourceLocale: { label: 'Arabic', lang: 'ar' } }),
		});

		assert.ok(page.includes('<div class="ln-src" lang="ar" dir="rtl"'));
	});

	it('should write the editor in the direction of the locale', () => {
		const page = render('missing', undefined, { dir: 'rtl' });

		assert.ok(page.includes('<textarea id="tr-editor" class="ln-textarea" lang="ja" dir="rtl"'));
		assert.ok(
			page.includes('<label for="tr-editor" class="ln-h3" lang="ja" dir="rtl">日本語</label>'),
		);
	});
});
