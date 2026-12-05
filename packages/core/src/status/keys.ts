import { join } from 'node:path';
import type { LunariaConfig } from '../config/types.ts';
import { readDictionary, valueAt } from '../dictionaries/dictionaries.ts';
import type { KeyPath } from '../dictionaries/types.ts';
import { findLatestTrackedCommit, type LunariaGitInstance } from './git.ts';
import type { Commit } from './types.ts';

/** The tracked commit that last changed the text of a key, and the text before it. */
export type KeyChange = { key: KeyPath; commit: Commit; previous: string };

/** Walks the source's history from its latest commit, until every key's change is found. */
export async function findKeyChanges(
	git: LunariaGitInstance,
	config: LunariaConfig,
	path: string,
	keys: KeyPath[],
) {
	const commits = await git.getFileCommits(path);
	const changes = new Map<string, KeyChange>();
	const remaining = new Set(keys);
	// The text each key had in the versions read so far, and the oldest one with it.
	const newerTexts = new Map<KeyPath, { text: string; index: number }>();

	for await (const { index, contents } of readVersions(git, path, commits)) {
		// The commit that removed the file.
		if (contents === undefined) break;

		const version = await readVersion(git, config, path, contents);
		if (!version) continue;

		const changedBy = new Map<number, Commit | undefined>();

		for (const key of remaining) {
			const text = valueAt(version, key);
			// A key that was only added has no change.
			if (typeof text !== 'string') continue;

			const newer = newerTexts.get(key);

			if (newer && newer.text !== text) {
				const commit = changedBy.has(newer.index)
					? changedBy.get(newer.index)
					: commits.slice(newer.index, index).find((commit) => git.isTrackedCommit(path, commit));
				changedBy.set(newer.index, commit);

				if (commit) {
					changes.set(JSON.stringify(key), { key, commit, previous: text });
					remaining.delete(key);
					continue;
				}
			}

			newerTexts.set(key, { text, index });
		}

		if (remaining.size === 0) break;
	}

	return changes;
}

/** Finds the keys whose text is still the same as before their source changed. */
export async function findOutdatedKeys(
	git: LunariaGitInstance,
	config: LunariaConfig,
	path: string,
	changes: Map<string, KeyChange>,
) {
	const commits = await git.getFileCommits(path);
	const updated = findLatestTrackedCommit(config.tracking, path, commits) ?? commits[0];
	const outdated = new Set<string>();
	if (!updated) return outdated;

	// The localization was updated after these changed, but maybe not these keys.
	const toCompare: [id: string, change: KeyChange][] = [];

	for (const [id, change] of changes) {
		if (git.isLaterCommit(change.commit, updated)) outdated.add(id);
		else toCompare.push([id, change]);
	}

	if (toCompare.length === 0) return outdated;

	const now = await git.getFileContentsAt(path, updated.hash).then(
		(contents) => readVersion(git, config, path, contents),
		() => undefined,
	);
	if (!now) return outdated;

	const keysByVersion = new Map<Commit, [id: string, key: KeyPath][]>();
	const versionsByChange = new Map<Commit, Commit | undefined>();

	for (const [id, { key, commit: change }] of toCompare) {
		if (typeof valueAt(now, key) !== 'string') continue;

		// A commit that changes both files updates the localization too, so its own version doesn't
		// count. Without an earlier one, the localization was added after the change.
		const before = versionsByChange.has(change)
			? versionsByChange.get(change)
			: commits.find((commit) => git.isLaterCommit(change, commit));
		versionsByChange.set(change, before);
		if (!before) continue;

		const keys = keysByVersion.get(before);
		if (keys) keys.push([id, key]);
		else keysByVersion.set(before, [[id, key]]);
	}

	// In the order of the history, which Git reads the fastest.
	const versions = commits.filter((commit) => keysByVersion.has(commit));

	for await (const { commit, contents } of readVersions(git, path, versions)) {
		const then =
			contents === undefined ? undefined : await readVersion(git, config, path, contents);
		if (!then) continue;

		for (const [id, key] of keysByVersion.get(commit) ?? []) {
			if (valueAt(then, key) === valueAt(now, key)) outdated.add(id);
		}
	}

	return outdated;
}

/** Reads a file at each commit, 50 at a time, so that they aren't all in memory. */
async function* readVersions(git: LunariaGitInstance, path: string, commits: readonly Commit[]) {
	for (let start = 0; start < commits.length; start += 50) {
		yield* await Promise.all(
			commits.slice(start, start + 50).map(async (commit, index) => ({
				commit,
				index: start + index,
				contents: await git.getFileContentsAt(path, commit.hash).catch(() => undefined),
			})),
		);
	}
}

function readVersion(
	git: LunariaGitInstance,
	config: LunariaConfig,
	path: string,
	contents: string,
) {
	return readDictionary(
		config.external ? join(git.cwd, path) : path,
		contents,
		config.dictionary.formats,
	).catch(() => undefined);
}
