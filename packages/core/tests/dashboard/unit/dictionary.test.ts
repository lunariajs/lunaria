import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import type { readKeys } from '../../../src/dashboard/data/pages.ts';
import { DashboardOptionsSchema } from '../../../src/dashboard/schema.ts';
import type { StatusEntry } from '../../../src/status/types.ts';
import { filePage, links, makeConfig, makeEntry } from '../fixtures.ts';

describe('Dictionary page', () => {
	type Keys = NonNullable<Awaited<ReturnType<typeof readKeys>>[number]>[string]['keys'];

	const key = (
		name: string,
		source: string,
		status: Keys[number]['status'],
		text?: string,
		rest: Partial<Keys[number]> = {},
	) => ({
		key: name.split('.'),
		source,
		optional: status === 'optional',
		text,
		previous: undefined,
		status,
		...rest,
	});

	const nested = [
		key('search.label', 'Search <docs>', 'up-to-date', '検索'),
		key('search.cancel', 'Cancel', 'missing'),
		key('page.lastUpdated', 'Last updated on {date}', 'outdated', '最終更新日:', {
			previous: 'Last updated:',
		}),
		key('a11y.skip', 'Skip to search', 'optional'),
		key('a11y.shortcut', 'Press / to search', 'up-to-date', '/ キーで検索', { optional: true }),
	];

	const render = (
		keys: Keys,
		{
			path = 'src/i18n/en/ui.json',
			status = 'outdated' as 'up-to-date' | 'outdated' | 'missing',
			config = makeConfig(),
			placeholders = undefined as RegExp | undefined,
			contents = '{\n\t"a": "</script>"\n}\n',
			source = '',
			extraTexts = [] as { key: string[]; text: string }[],
			isOnlyFile = false,
		} = {},
	) => {
		const entry = makeEntry({
			path,
			type: 'dictionary',
			localizations: { ja: status === 'missing' ? status : { status, date: '2026-08-17' } },
		});

		const [localization] = entry.localizations;
		if (localization?.status !== 'missing') {
			(localization as { contents: string }).contents = contents;
		}
		entry.source.contents = source;

		return String(
			filePage({
				config,
				entry: entry as StatusEntry,
				status: isOnlyFile ? [entry] : [entry, entry],
				keys,
				extraTexts,
				options: DashboardOptionsSchema.parse({ basesToHide: ['src/i18n/'], placeholders }),
				locale: { lang: 'ja', label: '日本語', dir: 'ltr' },
				links,
			}),
		);
	};

	it('should be titled with the file being edited and say where its keys stand', () => {
		const page = render(nested);

		assert.ok(page.includes('<h1 class="ln-h1 ln-mono"><bdi>ja/ui.json</bdi></h1>'));
		assert.match(page, /ln-pill-outdated"><svg[^>]*>.*?<\/svg>Outdated<\/span>/);
		assert.ok(!page.includes('en/ui.json</span>'));
		assert.ok(
			page.includes(
				'<div class="ln-bar ln-bar-lg" role="img" aria-label="1 up to date, 1 outdated, 1 missing of 3">',
			),
		);
		assert.ok(page.includes('<div class="ln-bar-up-to-date" style="width: 33.3%;"></div>'));
		assert.ok(page.includes('>1 up to date, 1 outdated, 1 missing</p>'));
		assert.ok(page.includes('href="https://example.com/blob/src/i18n/en/ui.json"'));
		assert.ok(page.includes('href="https://example.com/blob/src/i18n/ja/ui.json"'));
	});

	it('should have its action bar before the keys, which can take a while to load', () => {
		const page = render(nested);

		assert.match(page, /<div class="ln-actionbar ln-idle" data-draft-file=.*<div class="ln-kt"/s);
	});

	it('should be titled with the locale when it is the only file', () => {
		const page = render(nested, { isOnlyFile: true });

		assert.ok(
			page.includes('<h1 class="ln-h1" lang="ja">日本語</h1><span class="ln-tag">ja</span>'),
		);
		assert.ok(!page.includes('<bdi>ja/ui.json</bdi>'));
		assert.ok(!page.includes('ln-pill-outdated'));
		assert.ok(page.includes('>1 up to date, 1 outdated, 1 missing</p>'));
	});

	it('should count the keys of each status in its filter, without the optional ones', () => {
		const page = render(nested);

		assert.match(
			page,
			/data-status="up-to-date"><svg.*?<\/svg><span class="ln-seg-label">Up to date<\/span> <span class="num">2<\/span>/,
		);
		assert.match(
			page,
			/data-status="missing"><svg.*?<\/svg><span class="ln-seg-label">Missing<\/span> <span class="num">1<\/span>/,
		);
	});

	it('should list every key under its group, with its status and its text to edit', () => {
		const page = render(nested);

		assert.ok(page.includes('data-count-of="&quot;{count} of {total} keys&quot;"'));
		assert.ok(!page.includes('data-show-all'));

		assert.ok(
			page.includes('<div class="ln-kt" role="table" aria-label="Keys and their 日本語 text">'),
		);
		assert.deepEqual(
			[...page.matchAll(/<div role="rowheader" class="ln-kg"><bdi>([^<]*)</g)].map(
				([, group]) => group,
			),
			['search', 'page', 'a11y'],
		);
		assert.ok(
			page.includes(
				'<div role="row" data-in="search" data-status="up-to-date" data-path="search.label search &lt;docs&gt;">',
			),
		);
		assert.match(
			page,
			/data-path="search.label[^"]*">\s*<div role="cell" class="ln-kc ln-ic"><svg class="ln-i ln-c-up-to-date"[^>]*role="img" aria-label="Up to date">/,
		);
		assert.ok(
			page.includes(
				'<span class="ln-mono ln-key"><bdi><span class="ln-subtle">search.</span>label</bdi></span>',
			),
		);
		assert.ok(page.includes('<span><bdi dir="ltr">Search &lt;docs&gt;</bdi></span>'));
		assert.match(
			page,
			/<label class="ln-sr" for="k0">日本語 for search.label<\/label><textarea class="ln-field" id="k0" lang="ja" dir="ltr"[^>]*data-key="\[&quot;search&quot;,&quot;label&quot;\]">\n検索<\/textarea>/,
		);
		assert.match(
			page,
			/data-status="missing" data-path="search.cancel[^"]*">\s*<div role="cell" class="ln-kc ln-ic"><svg class="ln-i ln-c-missing"/,
		);
	});

	it('should show what a key said before its source text changed, with its placeholders', () => {
		const page = render(nested);

		assert.ok(
			page.includes(
				'<span class="ln-chg ln-chg-del"><span class="ln-sr">Before: </span><s dir="ltr">Last updated:</s></span><span class="ln-chg ln-chg-add"><span class="ln-sr">Now: </span><bdi dir="ltr">Last updated on <bdi class="ln-ph">{date}</bdi></bdi></span>',
			),
		);
		assert.match(
			page,
			/<span id="kd2" class="ln-warn" style="display:none">.*?Add the <bdi class="ln-ph"><\/bdi> placeholder\.<\/span>/,
		);
		assert.equal(page.match(/class="ln-warn" style="display:none">/g)?.length, 1);
	});

	it('should show the source text in the direction of its language', () => {
		const page = render(
			[key('files', '{count} files', 'outdated', 'ファイル', { previous: '{count} file' })],
			{ config: makeConfig({ sourceLocale: { label: 'Arabic', lang: 'ar' } }) },
		);

		// Its first letter can be the one of a placeholder, so it can't tell the direction.
		assert.ok(page.includes('<s dir="rtl">{count} file</s>'));
		assert.ok(page.includes('<bdi dir="rtl"><bdi class="ln-ph">{count}</bdi> files</bdi>'));
	});

	it('should list the keys outside of any group before the groups', () => {
		const page = render([
			key('search.label', 'Search', 'up-to-date', '検索'),
			key('title', 'Docs', 'up-to-date', 'ドキュメント'),
			key('search.cancel', 'Cancel', 'missing'),
		]);

		// After a group, an ungrouped key would read as part of it.
		assert.ok(page.indexOf('data-path="title docs"') < page.indexOf('class="ln-kg"><bdi>search<'));
		assert.ok(page.indexOf('class="ln-kg"><bdi>search<') < page.indexOf('data-path="search.label'));
	});

	it('should keep optional keys in the list, tagged', () => {
		const page = render(nested);

		assert.match(
			page,
			/<div role="row" class="ln-opt" data-in="a11y" data-status="optional" data-path="a11y.skip[^"]*">\s*<div role="cell" class="ln-kc ln-ic"><span class="ln-skip" role="img" aria-label="Optional, not localized"><\/span>/,
		);
		assert.doesNotMatch(page, /id="key-(?!q")/);
		assert.match(page, /<div role="row" class="ln-opt" data-in="a11y" data-status="up-to-date"/);
		assert.equal(
			page.match(/<span class="ln-pill ln-pill-quiet"[^>]*>Optional<\/span>/g)?.length,
			2,
		);
		assert.doesNotMatch(page, /id="k3"[^>]*placeholder=/);
	});

	it('should find placeholders in single and double braces', () => {
		const page = render([
			key('tutorial.title', 'Build a blog: {{title}} in {count} steps', 'up-to-date', 'ブログ'),
		]);

		assert.ok(
			page.includes(
				'Build a blog: <bdi class="ln-ph">{{title}}</bdi> in <bdi class="ln-ph">{count}</bdi> steps',
			),
		);
		assert.equal(page.match(/class="ln-warn" style="display:none">/g)?.length, 1);
	});

	it('should find the placeholders in plural forms, but not the forms themselves', () => {
		const page = render([
			key(
				'moved',
				'{name} moved {count, plural, one {# file to {folder}} other {# files}}',
				'up-to-date',
				'{name}が{count, plural, other {#個のファイル}}を移動しました',
			),
		]);

		assert.ok(
			page.includes(
				'<bdi class="ln-ph">{name}</bdi> moved {count, plural, one {# file to <bdi class="ln-ph">{folder}</bdi>} other {# files}}</bdi>',
			),
		);
	});

	it('should find the placeholders a project writes in its own way', () => {
		const page = render(
			[
				key('hello', 'Hello %s, you have %d {new} messages', 'up-to-date', 'こんにちは'),
				key('bye', 'Bye {name}', 'up-to-date', 'さようなら'),
			],
			{ placeholders: /%[sd]/ },
		);

		assert.ok(
			page.includes(
				'Hello <bdi class="ln-ph">%s</bdi>, you have <bdi class="ln-ph">%d</bdi> {new} messages',
			),
		);
		assert.ok(page.includes('<bdi dir="ltr">Bye {name}</bdi>'));
		assert.equal(page.match(/class="ln-warn" style="display:none">/g)?.length, 1);
	});

	it('should show keys that are the source text itself without a key column', () => {
		const page = render([
			key('Save', 'Save', 'up-to-date', '保存'),
			key('{count} submissions', '{count} submissions', 'missing'),
		]);

		assert.ok(page.includes('<div class="ln-kt ln-kt-src" role="table"'));
		assert.doesNotMatch(page, /ln-kg|>Key<\/div>/);
		assert.ok(page.includes('<bdi class="ln-ph">{count}</bdi> submissions'));
	});

	it('should send a JSON dictionary as its whole file', () => {
		const page = render(nested);

		assert.ok(
			page.includes(
				'data-draft-file="https://example.com/edit/src/i18n/ja/ui.json" data-url="https://example.com/edit/src/i18n/ja/ui.json">',
			),
		);
		assert.ok(page.includes('data-file="src/i18n/ja/ui.json"'));
		// The file is embedded as JSON, with `<` escaped so it can't end the script.
		assert.ok(
			page.includes(
				'<script type="application/json" id="ln-dictionary">"{\\n\\t\\"a\\": \\"\\u003c/script>\\"\\n}\\n"</script>',
			),
		);
		assert.ok(page.includes('>Edit a key to propose changes.</span>'));
		assert.match(page, /data-role="send"[^>]*>Copy and open GitHub</);
	});

	it('should write YAML and module dictionaries whole with their own format', () => {
		for (const path of ['src/i18n/en/ui.ts', 'src/i18n/en/ui.yml']) {
			const page = render([key('a', 'Source', 'up-to-date', 'Texto')], {
				path,
				contents: "export default { a: '</script>' };\r\n",
				extraTexts: [{ key: ['b'], text: '<b>' }],
			});

			// The file's line breaks are the browser's, which keeps the code around the texts the same.
			assert.ok(
				page.includes(
					'<script type="application/json" id="ln-dictionary">"export default { a: \'\\u003c/script>\' };\\n"</script>',
				),
			);
			assert.match(page, /data-format="\.\/format-\d+\.js"/);

			assert.ok(
				page.includes(
					'<script type="application/json" id="ln-extra">[{"key":["b"],"text":"\\u003cb>"}]</script>',
				),
			);
		}
	});

	it('should tell a text that is empty in the file from one it does not have', () => {
		const page = render([
			key('prefix', 'The', 'up-to-date', ''),
			key('home', 'Home', 'missing'),
			key('about', 'About', 'up-to-date', 'について'),
		]);

		assert.match(page, /data-key="\[&quot;prefix&quot;\]" data-has-empty>/);
		assert.equal(page.match(/data-has-empty/g)?.length, 1);
	});

	it('should start a new dictionary from its source', () => {
		const page = render([key('a', 'Source', 'missing')], {
			path: 'src/i18n/en/ui.yml',
			status: 'missing',
			source: 'a: </script>\r\n',
		});

		assert.ok(
			page.includes('<script type="application/json" id="ln-source">"a: \\u003c/script>\\n"'),
		);
		assert.doesNotMatch(page, /id="ln-dictionary"/);
		assert.match(page, /data-new data-prefill/);
	});

	it('should send only the changed keys of a dictionary whose format cannot write it', () => {
		const config = makeConfig();
		config.dictionary.formats = [{ name: 'lines', extensions: ['.txt'], parse: () => ({}) }];

		const page = render(nested, { path: 'src/i18n/en/ui.txt', config });

		assert.doesNotMatch(page, /data-format|id="ln-(?:dictionary|source)"/);
	});

	it("should write the file with the format's own writer", () => {
		const config = makeConfig();
		config.dictionary.formats = [
			{ name: 'lines', extensions: ['.txt'], parse: () => ({}), serialize: () => '' },
		];

		const page = render(nested, { path: 'src/i18n/en/ui.txt', config, source: 'a\n' });

		assert.ok(
			page.includes('data-file="src/i18n/ja/ui.txt" data-lang="ja" data-format="./format-3.js"'),
		);
		assert.ok(page.includes('<script type="application/json" id="ln-dictionary">'));
		assert.ok(page.includes('<script type="application/json" id="ln-source">"a\\n"</script>'));
	});

	it('should create a dictionary that does not exist yet', () => {
		const page = render(
			nested.map((row) => ({ ...row, text: undefined, status: 'missing' as const })),
			{ status: 'missing' },
		);

		assert.match(page, /ln-pill-missing"><svg[^>]*>.*?<\/svg>Missing<\/span>/);
		assert.doesNotMatch(page, /Localization on GitHub|id="ln-dictionary"/);
		assert.ok(
			page.includes(
				'data-url="https://example.com/new?filename=src/i18n/ja/ui.json" data-new data-prefill>',
			),
		);
		assert.match(page, /data-role="send"[^>]*>Create file on GitHub</);
	});
});
