import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { checkTexts } from '../../../../test-utils/index.ts';
import { html } from '../../src/dashboard/html.ts';
import { createTranslator } from '../../src/i18n/format.ts';
import { readTexts } from '../../src/i18n/index.ts';

describe('Texts', () => {
	it('should have the same keys, shapes and placeholders in every language', () => {
		checkTexts(join(import.meta.dirname, '../../src/i18n'));
	});

	it('should fall back to the base language, then to English', () => {
		assert.equal(readTexts('en-GB')['files.title'], 'Files');
		assert.deepEqual(readTexts('xx'), readTexts('en'));
	});
});

describe('Translator', () => {
	const { t, date, forms } = createTranslator({ lang: 'en', dir: 'ltr' });

	it('should choose plural forms', () => {
		assert.ok(String(t('overview.lead', { count: 1, locales: 2 })).startsWith('1 source file,'));
		assert.ok(
			String(t('overview.lead', { count: 431, locales: 13 })).startsWith('431 source files,'),
		);
	});

	it('should escape the values it is given, except html', () => {
		assert.equal(
			String(
				t('matrix.keyEdit', { key: '<b>', path: 'a', locale: 'b', status: 'c', hosting: 'd' }),
			),
			'&lt;b&gt; in a, b: c. Edit it on d',
		);
		assert.equal(String(t('footer.built', { ref: html`<b>main</b>` })), 'Built from <b>main</b>');
	});

	it('should format dates for the language of the dashboard, in UTC', () => {
		assert.equal(String(date(new Date('2026-11-17T00:30:00Z'))), 'Nov 17, 2026');
		assert.equal(String(date(new Date('2026-11-17T23:30:00Z'))), 'Nov 17, 2026');
	});

	it('should format numbers for the language of the dashboard', () => {
		assert.equal(String(t('files.count', { count: 1234567 })), '1,234,567 files');
		assert.equal(
			String(createTranslator({ lang: 'de', dir: 'ltr' }).t('files.count', { count: 1234567 })),
			'1.234.567 files',
		);
	});

	it('should hand a script the text of a key, with all of its forms', () => {
		assert.equal(
			forms('files.showAll'),
			'{"one":"Show all {count} file","other":"Show all {count} files"}',
		);
		assert.equal(forms('files.countOf'), '"{count} of {total} files"');
		assert.equal(
			createTranslator({ lang: 'en', dir: 'ltr', 'files.countOf': '{count}/{total}' }).forms(
				'files.countOf',
			),
			'"{count}/{total}"',
		);
	});

	it('should use the texts a project replaces', () => {
		const translator = createTranslator({
			lang: 'en',
			dir: 'ltr',
			'overview.title': 'Translation progress',
			'overview.lead': { one: '{count} page', other: '{count} pages' },
		});

		assert.equal(String(translator.t('overview.title')), 'Translation progress');
		assert.equal(String(translator.t('overview.lead', { count: 2, locales: 1 })), '2 pages');
		assert.equal(String(translator.t('locales.title')), 'Locales');
	});
});
