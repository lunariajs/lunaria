import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { compareRows, matchesRow, nextCell } from '../../../src/dashboard/client/grid.ts';

describe('Files matrix rows', () => {
	it('should match a status in any locale, or in the locale the files are sorted by', () => {
		const statuses = ['up-to-date', 'outdated', 'missing'];

		assert.equal(matchesRow(statuses, '', -1), true);
		assert.equal(matchesRow(statuses, 'outdated', -1), true);
		assert.equal(matchesRow(['up-to-date', 'missing'], 'outdated', -1), false);
		assert.equal(matchesRow(statuses, 'outdated', 1), true);
		assert.equal(matchesRow(statuses, 'outdated', 2), false);
	});

	it('should sort files by name, by how many locales are behind, or by one locale', () => {
		const rows = [
			{ path: 'b.mdx', statuses: ['up-to-date', 'up-to-date', 'missing'] },
			{ path: 'a.mdx', statuses: ['up-to-date', 'up-to-date', 'up-to-date'] },
			{ path: 'c.mdx', statuses: ['outdated', 'missing', 'outdated'] },
			{ path: 'd.mdx', statuses: ['missing', 'up-to-date', 'outdated'] },
		];

		const order = (by: 'name' | 'outdated' | number) =>
			[...rows].sort((a, b) => compareRows(by, a, b)).map(({ path }) => path[0]);

		assert.deepEqual(order('name'), ['a', 'b', 'c', 'd']);
		assert.deepEqual(order('outdated'), ['c', 'd', 'b', 'a']);
		// Sorted by a locale, its outdated files come first, then the missing ones, then the rest,
		// each from A to Z.
		assert.deepEqual(order(0), ['c', 'd', 'a', 'b']);
		assert.deepEqual(order(2), ['c', 'd', 'b', 'a']);
	});
});

describe('Files matrix keys', () => {
	// Three rows, with a header of three cells, a folder with only its button, and a file with
	// three cells.
	const cells = [
		{ row: 0, col: 0 },
		{ row: 0, col: 1 },
		{ row: 0, col: 2 },
		{ row: 1, col: 0 },
		{ row: 2, col: 0 },
		{ row: 2, col: 1 },
		{ row: 2, col: 2 },
	];

	const move = (from: number, key: string, wantedCol = cells[from]?.col ?? 0, rtl = false) =>
		nextCell(cells, from, key, wantedCol, rtl);

	it('should move along a row, and stop at its ends', () => {
		assert.equal(move(0, 'ArrowRight'), 1);
		assert.equal(move(2, 'ArrowRight'), undefined);
		assert.equal(move(1, 'ArrowLeft'), 0);
		assert.equal(move(5, 'End'), 6);
		assert.equal(move(6, 'Home'), 4);
	});

	it('should move the other way in a language written from right to left', () => {
		assert.equal(move(1, 'ArrowRight', 1, true), 0);
		assert.equal(move(1, 'ArrowLeft', 1, true), 2);
	});

	it('should keep the column while moving through rows that do not have it', () => {
		assert.equal(move(2, 'ArrowDown'), 3);
		// Past the folder row, the column being walked down is picked up again.
		assert.equal(move(3, 'ArrowDown', 2), 6);
		assert.equal(move(6, 'ArrowUp'), 3);
		assert.equal(move(3, 'ArrowUp', 2), 2);
		assert.equal(move(0, 'ArrowUp'), undefined);
		assert.equal(move(6, 'ArrowDown'), undefined);
	});

	it('should leave other keys alone', () => {
		assert.equal(move(0, 'Enter'), undefined);
		assert.equal(move(0, 'a'), undefined);
	});
});
