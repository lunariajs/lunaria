import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { overviewData, type readKeys } from '../../../src/dashboard/data/pages.ts';
import { filesMatrix } from '../../../src/dashboard/pages/matrix.tsx';
import { DashboardOptionsSchema } from '../../../src/dashboard/schema.ts';
import { links, makeConfig, makeEntry } from '../fixtures.ts';

describe('Files matrix', () => {
	const status = [
		makeEntry({
			path: 'src/content/en/guides/i18n.mdx',
			localizations: { es: 'up-to-date', ja: 'outdated' },
		}),
		makeEntry({
			path: 'src/content/en/guides/<images>.mdx',
			localizations: { es: 'missing', ja: 'missing' },
		}),
		makeEntry({
			path: 'src/content/en/index.mdx',
			localizations: { es: 'up-to-date', ja: 'up-to-date' },
		}),
		makeEntry({
			path: 'src/i18n/en/ui.json',
			type: 'dictionary',
			localizations: { es: 'up-to-date', ja: { status: 'outdated', missingKeys: [['bye']] } },
		}),
	];

	const key = (
		name: string,
		source: string,
		keyStatus: 'up-to-date' | 'outdated' | 'missing' | 'optional',
	) => ({
		key: name.split('.'),
		source,
		optional: keyStatus === 'optional',
		text: keyStatus === 'missing' || keyStatus === 'optional' ? undefined : 'x',
		previous: keyStatus === 'outdated' ? 'Before' : undefined,
		status: keyStatus,
	});

	const keys: Awaited<ReturnType<typeof readKeys>> = [
		undefined,
		undefined,
		undefined,
		{
			es: {
				keys: [
					key('hello', 'Hello <b>', 'up-to-date'),
					key('bye', 'Bye', 'up-to-date'),
					key('a11y.skip', 'Skip', 'optional'),
				],
				extraTexts: [],
			},
			ja: {
				keys: [
					key('hello', 'Hello <b>', 'outdated'),
					key('bye', 'Bye', 'missing'),
					key('a11y.skip', 'Skip', 'optional'),
				],
				extraTexts: [],
			},
		},
	];

	const page = String(
		filesMatrix({
			config: makeConfig(),
			status,
			page: overviewData({ config: makeConfig(), status, keys }),
			options: DashboardOptionsSchema.parse({ basesToHide: ['src/content/en/', 'src/'] }),
			now: new Date(0),
			links,
			hosting: 'GitHub',
		}),
	);

	it('should round the progress of a folder down, so 100% means every file', () => {
		const files = [1, 2, 3].map((number) =>
			makeEntry({
				path: `guides/${number}.mdx`,
				localizations: { es: number === 3 ? 'outdated' : 'up-to-date', ja: 'up-to-date' },
			}),
		);
		const matrix = String(
			filesMatrix({
				config: makeConfig(),
				status: files,
				page: overviewData({ config: makeConfig(), status: files, keys: [] }),
				options: DashboardOptionsSchema.parse({}),
				now: new Date(0),
				links,
				hosting: 'GitHub',
			}),
		);

		assert.ok(matrix.includes('>66%</span>'));
		assert.ok(matrix.includes('<span class="ln-pct ln-pct-full" aria-hidden="true">100%</span>'));
	});

	it('should show the icon of each status in its filter, in place of a legend', () => {
		assert.match(
			page,
			/data-status="outdated"><svg[^>]*aria-hidden="true">.*?<\/svg><span class="ln-seg-label">Outdated<\/span><\/button>/,
		);
		assert.ok(!page.includes('ln-legend'));
	});

	it('should not take a file named like what every object has for a dictionary', () => {
		const named = [makeEntry({ path: 'constructor', localizations: { es: 'up-to-date' } })];
		const matrix = String(
			filesMatrix({
				config: makeConfig(),
				status: named,
				page: overviewData({ config: makeConfig(), status: named, keys: [undefined] }),
				options: DashboardOptionsSchema.parse({}),
				now: new Date(0),
				links,
				hosting: 'GitHub',
			}),
		);

		assert.ok(matrix.includes('data-path="constructor"'));
		assert.ok(!matrix.includes('data-dictionary'));
	});

	it('should have a column to sort by for each locale', () => {
		assert.ok(page.includes('role="grid"'));
		assert.ok(page.includes('style="--ln-mx-cols: 2;"'));
		assert.match(
			page,
			/<div role="columnheader" class="ln-mx-h" aria-sort="none"><button class="ln-sort" type="button" aria-label="Sort files by Japanese \(ja\) status" title="Japanese" data-c="2" data-by="ja"><span class="ln-mono">ja<\/span>/,
		);
		assert.match(
			page,
			/<div role="columnheader" class="ln-mx-h ln-first" aria-sort="ascending"><button class="ln-sort" type="button" aria-label="File, sorted from A to Z\. Select to sort by most outdated first\." data-c="0">/,
		);
	});

	it('should list loose files first, then each folder with its progress', () => {
		assert.ok(page.indexOf('data-path="index.mdx"') < page.indexOf('data-folder="guides"'));
		assert.doesNotMatch(page, /data-folder="\."/);
		assert.ok(
			page.includes(
				'<span class="ln-mono ln-folder"><bdi>guides/</bdi></span><span class="ln-meta num">2 files</span>',
			),
		);
		assert.ok(
			page.includes(
				'<div role="gridcell" class="ln-mx-c ln-mx-g" aria-label="guides/, Spanish: 50% up to date" data-c="1"><span class="ln-pct" aria-hidden="true">50%</span></div>',
			),
		);
		assert.ok(
			page.includes(
				'aria-label="guides/, Japanese: 0% up to date" data-c="2"><span class="ln-pct ln-pct-zero" aria-hidden="true">0%</span>',
			),
		);
	});

	it('should link each cell to the file of its locale on the git hosting platform', () => {
		assert.ok(
			page.includes(
				'<a class="ln-quiet ln-mono ln-trunc-start ln-mx-name" href="https://example.com/blob/src/content/en/guides/i18n.mdx" data-c="0"><bdi>i18n.mdx</bdi></a>',
			),
		);
		assert.match(
			page,
			/<div role="gridcell" class="ln-mx-c" data-s="outdated"><a class="ln-cell-link" href="https:\/\/example\.com\/blob\/src\/content\/ja\/guides\/i18n\.mdx" aria-label="guides\/i18n\.mdx, Japanese: Outdated\. Opens on GitHub" data-c="2"><svg class="ln-i ln-c-outdated"/,
		);
		// A missing file is created there. A path is text, whatever it contains.
		assert.match(
			page,
			/<div role="gridcell" class="ln-mx-c" data-s="missing"><a class="ln-cell-link" href="https:\/\/example\.com\/new\?filename=src\/content\/es\/guides\/&lt;images&gt;\.mdx" aria-label="guides\/&lt;images&gt;\.mdx, Spanish: Missing\. Create it on GitHub" data-c="1">/,
		);
		assert.ok(page.includes('data-in="guides" data-path="guides/&lt;images&gt;.mdx"'));
	});

	it('should name a dictionary by its pattern and count the keys to update in each locale', () => {
		assert.match(
			page,
			/<div role="row" data-in="i18n" data-path="i18n\/\{lang\}\/ui\.json" data-dictionary="src\/i18n\/en\/ui\.json">/,
		);
		assert.ok(
			page.includes(
				'<span class="ln-mono ln-mx-name"><bdi>{lang}/ui.json</bdi></span><span class="ln-meta num">3 keys</span>',
			),
		);
		assert.match(
			page,
			/aria-label="i18n\/ja\/ui\.json, Japanese: Outdated\. Opens on GitHub\. 2 keys to update" data-c="2">.*?<span class="ln-keys num" aria-hidden="true" title="2 keys to update">2<\/span>/,
		);
	});

	it('should list the keys of a dictionary under it, with their status in each locale', () => {
		assert.ok(
			page.includes(
				'<div role="row" data-in="i18n" data-key-of="src/i18n/en/ui.json"><div role="rowheader" class="ln-mx-f ln-mx-k"><span class="ln-mono ln-mx-key"><bdi>hello</bdi></span><span class="ln-muted ln-mx-ken" dir="ltr">Hello &lt;b&gt;</span></div>',
			),
		);
		assert.match(
			page,
			/<div role="gridcell" class="ln-mx-c ln-mx-kc" data-s="missing"><a class="ln-cell-link" href="https:\/\/example\.com\/edit\/src\/i18n\/ja\/ui\.json" aria-label="bye in i18n\/ja\/ui\.json, Japanese: Missing\. Edit it on GitHub" data-c="2">/,
		);
		assert.match(
			page,
			/href="https:\/\/example\.com\/blob\/src\/i18n\/es\/ui\.json" aria-label="hello in i18n\/es\/ui\.json, Spanish: Up to date\. Opens it on GitHub"/,
		);
		assert.match(
			page,
			/a11y\.skip<\/bdi><\/span><span class="ln-subtle ln-mx-ken"[^>]*>Skip<\/span><span class="ln-pill ln-pill-quiet">Optional<\/span>/,
		);
		assert.match(
			page,
			/data-s="optional"><a class="ln-cell-link"[^>]*aria-label="a11y\.skip in i18n\/es\/ui\.json, Spanish: Optional, not localized\. Opens it on GitHub"[^>]*><span class="ln-skip" aria-hidden="true"><\/span>/,
		);
	});

	it('should be complete without scripts, with a toolbar the stylesheet hides', () => {
		assert.match(
			page,
			/<div class="ln-toolbar" data-count-of="&quot;\{count\} of \{total\} files&quot;" data-show-all="\{&quot;one&quot;:/,
		);
		assert.doesNotMatch(page, /aria-expanded="false"|tabindex=/);
		assert.match(page, /<div role="row" data-more="guides" style="display:none">/);
	});
});
