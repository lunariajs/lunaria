import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { formatText } from '../../../src/dashboard/client/text.ts';

describe('Texts a script fills in', () => {
	Object.assign(globalThis, { document: { documentElement: { lang: 'en' } } });

	it('should pick the plural form of the count', () => {
		const forms = JSON.stringify({ one: 'Show all {count} file', other: 'Show all {count} files' });

		assert.equal(formatText(forms, { count: 1 }), 'Show all 1 file');
		assert.equal(formatText(forms, { count: 14 }), 'Show all 14 files');
	});

	it('should write every number for the language of the page', () => {
		assert.equal(
			formatText('"{count} of {total} files"', { count: 1234, total: 56789 }),
			'1,234 of 56,789 files',
		);
	});

	it('should leave out a value it is not given, as the page does', () => {
		assert.equal(formatText('"Change {current} of {total}"', { current: 2 }), 'Change 2 of ');
		assert.equal(formatText(undefined, { count: 1 }), '');
	});
});
