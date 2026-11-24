import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
	matchesFilters,
	readFilters,
	writeFilters,
} from '../../../src/dashboard/client/filters.ts';

describe('File filters', () => {
	it('should read the filters from the address', () => {
		assert.deepEqual(readFilters('?q=Guide&status=outdated&folders=guides,ui'), {
			q: 'Guide',
			status: 'outdated',
			folders: ['guides', 'ui'],
		});
		assert.deepEqual(readFilters('?status=nope'), { q: '', status: '', folders: undefined });
		// No folder open is a choice too, unlike no choice at all.
		assert.deepEqual(readFilters('?folders=').folders, []);
	});

	it('should write the filters to the address and keep the other parameters', () => {
		assert.equal(
			writeFilters('?theme=x', { q: 'a b', status: 'missing', folders: ['guides'] }),
			'?theme=x&q=a+b&status=missing&folders=guides',
		);
		assert.equal(
			writeFilters('?q=old&status=missing', { q: '', status: '', folders: undefined }),
			'',
		);
	});

	it('should match a file by its status and by a part of its path', () => {
		const row = { status: 'outdated', path: 'guides/i18n.mdx' };

		assert.ok(matchesFilters(row, { q: '', status: '' }));
		assert.ok(matchesFilters(row, { q: ' I18N ', status: 'outdated' }));
		assert.ok(!matchesFilters(row, { q: 'images', status: '' }));
		assert.ok(!matchesFilters(row, { q: '', status: 'missing' }));
	});
});
