import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { readSort, sortRows, writeSort } from '../../../src/dashboard/client/sort.ts';

describe('Table sorting', () => {
	const rows = [
		{ dataset: { lang: 'ja', out: '9' } },
		{ dataset: { lang: 'es', out: '5' } },
		{ dataset: { lang: 'fr', out: '50' } },
	] as unknown as HTMLElement[];

	it('should read the sort from the address, when it has one', () => {
		assert.deepEqual(readSort('?sort=out&dir=desc', ['lang', 'out']), {
			key: 'out',
			descending: true,
		});
		assert.equal(readSort('', ['out']), undefined);
		assert.equal(readSort('?sort=out', ['path']), undefined);
	});

	it('should write the sort to the address and keep the other parameters', () => {
		assert.equal(
			writeSort('?q=guide', { key: 'out', descending: true }),
			'?q=guide&sort=out&dir=desc',
		);
		assert.equal(
			writeSort('?sort=out&dir=desc&q=x', { key: 'up', descending: false }),
			'?q=x&sort=up&dir=asc',
		);
	});

	it('should sort text and numbers in either direction', () => {
		assert.deepEqual(
			sortRows(rows, { key: 'out', descending: true }).map((row) => row.dataset.out),
			['50', '9', '5'],
		);
		assert.deepEqual(
			sortRows(rows, { key: 'lang', descending: false }).map((row) => row.dataset.lang),
			['es', 'fr', 'ja'],
		);
		assert.deepEqual(
			rows.map((row) => row.dataset.lang),
			['ja', 'es', 'fr'],
		);
	});
});
