import { diffLines, diffWordsWithSpace } from 'diff';

/** Returns the lines of both versions, each removed line before the one that replaced it. */
export function diffSource(base: string, current: string) {
	const blocks = diffLines(base, current, {
		stripTrailingCr: true,
		ignoreNewlineAtEof: true,
	}).map((change) =>
		change.value
			.replace(/\n$/, '')
			.split('\n')
			.map((text) => ({
				type: change.added ? 'added' : change.removed ? 'removed' : 'context',
				segments: [{ text, changed: false }],
			})),
	);

	for (const [index, removed] of blocks.entries()) {
		if (removed[0]?.type !== 'removed') continue;

		const next = blocks[index + 1];
		const added = next?.[0]?.type === 'added' ? next : [];

		for (const [lineIndex, line] of removed.entries()) {
			const rewritten = added[lineIndex];
			if (!rewritten) continue;

			const before = line.segments[0]?.text ?? '';
			const after = rewritten.segments[0]?.text ?? '';
			const words = diffWordsWithSpace(before, after);
			const kept = words
				.filter((word) => !word.added && !word.removed)
				.map((word) => word.value.trim())
				.join('').length;

			// Lines with little in common read better whole than as many scattered marks.
			if (kept < Math.min(before.length, after.length) / 2) continue;

			line.segments = words
				.filter((word) => !word.added)
				.map((word) => ({ text: word.value, changed: word.removed }));
			rewritten.segments = words
				.filter((word) => !word.removed)
				.map((word) => ({ text: word.value, changed: word.added }));
		}
	}

	const lines = blocks.flat();

	return {
		added: lines.filter(({ type }) => type === 'added').length,
		removed: lines.filter(({ type }) => type === 'removed').length,
		lines,
	};
}
