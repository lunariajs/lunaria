import { StatusEntryNotRead } from '../errors/errors.ts';
import type { LunariaGitInstance } from './git.ts';
import type { SourceChanges, StatusEntry } from './types.ts';

export async function readSourceChanges(
	git: LunariaGitInstance,
	entry: StatusEntry,
): Promise<Record<string, (SourceChanges & { base: string | undefined }) | undefined>> {
	if (typeof entry.source.contents !== 'string') {
		throw new Error(StatusEntryNotRead.message(entry.source.path));
	}

	// A build of only the status doesn't need the diffing code.
	const { diffSource } = await import('./diff.ts');
	const commits = await git.getFileCommits(entry.source.path);

	// Locales last updated at the same commit share a diff.
	const sources = new Map<
		string,
		Promise<{ base: string; diff: ReturnType<typeof diffSource> } | undefined>
	>();

	return Object.fromEntries(
		await Promise.all(
			entry.localizations.map(async (localization) => {
				if (localization.status === 'missing') return [localization.lang, undefined] as const;

				const updated = localization.git.latestTrackedCommit.date;
				const since = commits
					.filter((commit) => commit.date > updated)
					.map((commit) => ({
						commit,
						tracked: git.isTrackedCommit(entry.source.path, commit),
					}));
				const baseCommit = commits.find((commit) => commit.date <= updated);

				if (!baseCommit || !since.some(({ tracked }) => tracked)) {
					return [localization.lang, { commits: since, base: undefined, diff: undefined }] as const;
				}

				const source =
					sources.get(baseCommit.hash) ??
					// The commit can be the one that removed the file.
					git.getFileContentsAt(entry.source.path, baseCommit.hash).then(
						(base) => ({ base, diff: diffSource(base, entry.source.contents) }),
						() => undefined,
					);
				sources.set(baseCommit.hash, source);
				const compared = await source;

				return [
					localization.lang,
					{ commits: since, base: compared?.base, diff: compared?.diff },
				] as const;
			}),
		),
	);
}
