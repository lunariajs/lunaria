import { join } from 'node:path';
import type { LunariaConfig } from '../config/types.ts';
import { findLatestTrackedCommit, type LunariaGitInstance } from '../git/git.ts';
import type { Commit } from '../git/types.ts';
import { readDictionary, valueAt } from './dictionaries.ts';
import type { KeyPath } from './types.ts';

export type KeyChange = { key: KeyPath; commit: Commit; previous: string };

/** Finds the last change to each key's source text. */
export async function findKeyChanges(
	git: LunariaGitInstance,
	config: LunariaConfig,
	path: string,
	keys: KeyPath[],
) {
	const commits = await git.getFileCommits(path);
	const changes = new Map<string, KeyChange>();
	const remaining = new Set(keys);
	// The last text read for each key, and the oldest commit with it.
	const newerTexts = new Map<KeyPath, { text: string; index: number }>();

	for await (const { index, contents } of readVersions(git, path, commits)) {
		// This commit removed the file.
		if (contents === undefined) break;

		const version = await readVersion(git, config, path, contents);
		if (!version) continue;

		const changedBy = new Map<number, Commit | undefined>();

		for (const key of remaining) {
			const text = valueAt(version, key);
			// Adding a key isn't a change.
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

/** Finds the keys that weren't updated after their source text changed. */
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

	// The localization was updated later, but maybe not these keys.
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

		// A commit that changes both files also updates the localization.
		const before = versionsByChange.has(change)
			? versionsByChange.get(change)
			: commits.find((commit) => git.isLaterCommit(change, commit));
		versionsByChange.set(change, before);
		if (!before) continue;

		const keys = keysByVersion.get(before);
		if (keys) keys.push([id, key]);
		else keysByVersion.set(before, [[id, key]]);
	}

	// Git is faster in the order of the history.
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

/** Reads 50 versions at a time to save memory. */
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

async function readVersion(
	git: LunariaGitInstance,
	config: LunariaConfig,
	path: string,
	contents: string,
) {
	try {
		return await readDictionary(
			config.external ? join(git.cwd, path) : path,
			contents,
			config.dictionary.formats,
		);
	} catch {
		return undefined;
	}
}
