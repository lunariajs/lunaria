import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { diffSource } from '../../src/status/diff.ts';

describe('Source diff', () => {
	const text = (diff: ReturnType<typeof diffSource>) =>
		diff.lines.map(({ type, segments }) => [type, segments.map(({ text }) => text).join('')]);

	it('should list every line, with the removed ones before what replaced them', () => {
		const diff = diffSource(
			'One\nAdd a `locales` object.\nThree\n',
			'One\nAdd a `locales` array.\nA new line.\nThree\n',
		);

		assert.equal(diff.added, 2);
		assert.equal(diff.removed, 1);
		assert.deepEqual(text(diff), [
			['context', 'One'],
			['removed', 'Add a `locales` object.'],
			['added', 'Add a `locales` array.'],
			['added', 'A new line.'],
			['context', 'Three'],
		]);
	});

	it('should mark the words that changed in a line that was rewritten', () => {
		const [removed, added] = diffSource(
			'Add a `locales` object.\n',
			'Add a `locales` array.\n',
		).lines;

		assert.deepEqual(removed?.segments, [
			{ text: 'Add a `locales` ', changed: false },
			{ text: 'object', changed: true },
			{ text: '.', changed: false },
		]);
		assert.deepEqual(added?.segments, [
			{ text: 'Add a `locales` ', changed: false },
			{ text: 'array', changed: true },
			{ text: '.', changed: false },
		]);
	});

	it('should leave a line with nothing in common with the old one unmarked', () => {
		const [removed, added] = diffSource('First\n', 'Second\n').lines;

		assert.deepEqual(removed?.segments, [{ text: 'First', changed: false }]);
		assert.deepEqual(added?.segments, [{ text: 'Second', changed: false }]);
	});

	it('should leave a line that was mostly rewritten unmarked', () => {
		const [removed, added] = diffSource(
			'The cache stores the response of a page for later.\n',
			'Responses are kept in a provider, so the next request of any user is fast.\n',
		).lines;

		assert.equal(removed?.segments.length, 1);
		assert.equal(added?.segments.length, 1);
	});

	it('should mark what was added to a line that kept its text', () => {
		const [, added] = diffSource(
			'Short line.\n',
			'Short line. A much longer sentence that comes after it, to explain it.\n',
		).lines;

		assert.deepEqual(added?.segments[0], { text: 'Short line.', changed: false });
		assert.equal(added?.segments[1]?.changed, true);
	});

	it('should keep removed lines that nothing replaced, even at the end', () => {
		const diff = diffSource('a\nb\nc\nd\ne\nf\ng\n', 'a\nB\nd\ne\n');

		assert.deepEqual(text(diff), [
			['context', 'a'],
			['removed', 'b'],
			['removed', 'c'],
			['added', 'B'],
			['context', 'd'],
			['context', 'e'],
			['removed', 'f'],
			['removed', 'g'],
		]);
	});

	it('should have only unchanged lines when nothing changed', () => {
		assert.deepEqual(diffSource('Same\n', 'Same\n'), {
			added: 0,
			removed: 0,
			lines: [{ type: 'context', segments: [{ text: 'Same', changed: false }] }],
		});
	});

	it('should leave a last line unchanged when only its line break is new or gone', () => {
		assert.deepEqual(text(diffSource('One\nTwo', 'One\nTwo\nThree\n')), [
			['context', 'One'],
			['context', 'Two'],
			['added', 'Three'],
		]);
		assert.deepEqual(text(diffSource('One\nTwo\n', 'One\nTwo')), [
			['context', 'One'],
			['context', 'Two'],
		]);
	});

	it('should ignore the line endings of Windows', () => {
		assert.deepEqual(text(diffSource('One\r\nTwo\r\n', 'One\r\nThree\r\n')), [
			['context', 'One'],
			['removed', 'Two'],
			['added', 'Three'],
		]);
	});
});
