import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { countUnlocalized, formatKeys } from '../../../src/dashboard/client/draft.ts';

describe('Draft', () => {
	const source = [
		'---',
		'title: Internationalization (i18n)',
		'---',
		'',
		"import { Steps } from '@astrojs/starlight/components';",
		'',
		'Astro can build a site for several languages from one project.',
		'Each locale gets its own pages.',
		'',
		'## Configure locales',
		'',
		'<Steps>',
		'',
		'```js',
		'export default { locales: [] };',
		'```',
		'',
		':::tip',
		'Use BCP 47 language tags, like `pt-BR`, for `lang`.',
		':::',
		'',
		'| Option | Type |',
		'',
		'`astro.config.mjs`',
	].join('\n');

	it('should count the prose paragraphs of the source still in the draft', () => {
		assert.equal(countUnlocalized(source)(source), 3);
	});

	it('should not count a paragraph once it is localized', () => {
		const count = countUnlocalized(source);

		assert.equal(
			count(
				source
					.replace('Astro can build a site for several languages from one project.', 'Astroは')
					.replace('## Configure locales', '## ロケールの設定'),
			),
			1,
		);
		// The source is read once, for every draft after it.
		assert.equal(count(''), 0);
		assert.equal(count(source), 3);
	});

	it('should find a paragraph whose lines were wrapped again', () => {
		assert.equal(
			countUnlocalized('One paragraph\nover two lines.\n')(
				'One paragraph over\n  two lines.\n\nもう一つ\n',
			),
			1,
		);
	});
});

describe('Dictionary draft', () => {
	it('should write the whole file of a JSON dictionary, as it was indented', () => {
		assert.deepEqual(
			formatKeys({
				path: 'src/i18n/ja.json',
				contents: '{\n\t"search": {\n\t\t"label": "検索"\n\t},\n\t"bye": "x"\n}\n',
				edits: [
					{ key: ['search', 'cancel'], text: 'キャンセル' },
					{ key: ['theme', 'select'], text: 'テーマ "選択"' },
					{ key: ['bye'], text: '' },
				],
			}),
			{
				whole: true,
				text: '{\n\t"search": {\n\t\t"label": "検索",\n\t\t"cancel": "キャンセル"\n\t},\n\t"theme": {\n\t\t"select": "テーマ \\"選択\\""\n\t}\n}\n',
			},
		);
	});

	it('should start a JSON dictionary that does not exist yet', () => {
		assert.deepEqual(
			formatKeys({
				path: 'src/i18n/ja.json',
				contents: undefined,
				edits: [{ key: ['a.b'], text: 'c' }],
			}),
			{
				whole: true,
				text: '{\n  "a.b": "c"\n}\n',
			},
		);
	});

	it('should write only the edited keys of a dictionary that is code', () => {
		assert.deepEqual(
			formatKeys({
				path: 'src/i18n/ja.ts',
				contents: 'export default { hello: "x" };\n',
				edits: [
					{ key: ['search', 'label'], text: '検索' },
					{ key: ['hello'], text: 'こんにちは' },
				],
			}),
			{
				whole: false,
				text: '{\n  "search": {\n    "label": "検索"\n  },\n  "hello": "こんにちは"\n}\n',
			},
		);
	});
});
