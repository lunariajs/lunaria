import { diffLines, diffWordsWithSpace } from 'diff';
import { StatusEntryNotRead } from '../errors/errors.ts';
import type { StatusEntry } from '../status/types.ts';
import type { LunariaGitInstance } from './git.ts';
import type { SourceChanges } from './types.ts';

export async function readSourceChanges(
	git: LunariaGitInstance,
	entry: StatusEntry,
): Promise<Record<string, SourceChanges | undefined>> {
	if (typeof entry.source.contents !== 'string') {
		throw new Error(StatusEntryNotRead(entry.source.path));
	}

	const commits = await git.getFileCommits(entry.source.path);

	// Locales updated at the same commit share a diff.
	const diffs = new Map<string, Promise<ReturnType<typeof diffSource> | undefined>>();

	return Object.fromEntries(
		await Promise.all(
			entry.localizations.map(async (localization) => {
				if (localization.status === 'missing') return [localization.lang, undefined] as const;

				const updated = localization.git.latestTrackedCommit;
				const since = commits
					.filter((commit) => git.isLaterCommit(commit, updated))
					.map((commit) => ({
						commit,
						tracked: git.isTrackedCommit(entry.source.path, commit),
					}));
				const baseCommit = commits.find((commit) => !git.isLaterCommit(commit, updated));

				if (!baseCommit || !since.some(({ tracked }) => tracked)) {
					return [localization.lang, { commits: since, diff: undefined }] as const;
				}

				const diff =
					diffs.get(baseCommit.hash) ??
					// The commit can be the one that removed the file.
					git.getFileContentsAt(entry.source.path, baseCommit.hash).then(
						(base) => diffSource(base, entry.source.contents),
						() => undefined,
					);
				diffs.set(baseCommit.hash, diff);

				return [localization.lang, { commits: since, diff: await diff }] as const;
			}),
		),
	);
}

/** Returns the lines of both versions, with removed lines before added ones. */
export function diffSource(base: string, current: string) {
	const blocks = diffLines(base, current, {
		stripTrailingCr: true,
		ignoreNewlineAtEof: true,
	}).map(({ value, added, removed }) => {
		const changeType = added ? 'added' : 'removed';
		const type = added || removed ? changeType : 'context';

		return value
			.replace(/\n$/, '')
			.split('\n')
			.map((text) => ({ type, segments: [{ text, changed: false }] }));
	});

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

			// Lines that changed too much are easier to read without marks.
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
