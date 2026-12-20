import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { countUnlocalized, formatKeys, nestTexts } from '../../../src/dashboard/client/draft.ts';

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
	it('should keep an edited text when the localization has its name as a group, or the reverse', () => {
		const edited = { key: ['nav', 'home'], text: 'Início' };
		const old = { key: ['nav'], text: 'Navegação' };

		assert.deepEqual(nestTexts([edited, old]), { nav: { home: 'Início' } });
		assert.deepEqual(nestTexts([old, edited]), { nav: 'Navegação' });
		// Names that every object has are free.
		assert.deepEqual(nestTexts([{ key: ['constructor'], text: 'Construtor' }]), {
			constructor: 'Construtor',
		});
	});

	it('should write only the edited keys, as JSON, for a format that cannot write its file', () => {
		assert.equal(
			formatKeys([
				{ key: ['search', 'label'], text: '検索' },
				{ key: ['hello'], text: 'こんにちは' },
			]),
			'{\n  "search": {\n    "label": "検索"\n  },\n  "hello": "こんにちは"\n}\n',
		);
	});
});
