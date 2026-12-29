import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { availableParallelism } from 'node:os';
import { sep } from 'node:path';
import { normalize, relative } from 'node:path/posix';
import { promisify } from 'node:util';
import picomatch from 'picomatch';
import type { LunariaConfig } from '../config/types.ts';
import type { Commit } from './types.ts';

export class LunariaGitInstance {
	/** The directory where Git runs. */
	cwd = process.cwd();
	/**
	 * The commit to read, instead of the files checked out.
	 * @internal
	 */
	readonly commit: string | undefined;
	/** Git hooks set these, which would override `cwd`. */
	#env = {
		...process.env,
		GIT_DIR: undefined,
		GIT_INDEX_FILE: undefined,
		GIT_WORK_TREE: undefined,
	};
	#config: LunariaConfig;
	/** Keyed by commit range, empty for all commits. */
	#histories = new Map<string, Promise<Map<string, Commit[]>>>();
	#head: string | undefined;
	/** Paths before a rename, keyed by commit hash and current path. */
	#renamedPaths = new Map<string, string>();
	/** The position of each commit, latest first. */
	#positions = new Map<string, number>();
	#isReading = false;
	#wanted: {
		path: string;
		hash: string;
		resolve: (contents: string) => void;
		reject: (error: unknown) => void;
	}[] = [];

	constructor(config: LunariaConfig, commit?: string) {
		this.#config = config;
		this.commit = commit;
	}

	async run(args: string[]) {
		const { stdout } = await promisify(execFile)('git', args, {
			cwd: this.cwd,
			env: this.#env,
			// The default limit is 1 MB.
			maxBuffer: Number.POSITIVE_INFINITY,
			windowsHide: true,
		});

		return stdout;
	}

	async isShallowRepository() {
		return (await this.run(['rev-parse', '--is-shallow-repository'])).trim() === 'true';
	}

	/** @internal */
	async getHeadCommit() {
		if (!(await this.#readHead())) return undefined;

		const [shortHash, branch] = await Promise.all([
			this.run(['show', '--no-patch', '--no-show-signature', '--format=%h', 'HEAD']),
			this.run(['rev-parse', '--abbrev-ref', 'HEAD']),
		]);

		return {
			shortHash: shortHash.trim(),
			// CI often uses a detached head, named `HEAD`.
			branch: branch.trim() === 'HEAD' ? this.#config.repository.branch : branch.trim(),
		};
	}

	/** @internal */
	getFileContentsAt(path: string, hash: string) {
		const pathAtCommit = this.#renamedPaths.get(`${hash}:${toGitPath(path)}`);

		return new Promise<string>((resolve, reject) => {
			this.#wanted.push({ path: pathAtCommit ?? path, hash, resolve, reject });

			// Files are read together, since a process for each one is slow.
			if (!this.#isReading) {
				this.#isReading = true;
				setImmediate(() => this.#readContents());
			}
		});
	}

	async #readContents() {
		while (this.#wanted.length > 0) {
			// Git reads the versions of a path faster in the same process.
			const allWanted = this.#wanted.splice(0);
			const paths = [...new Set(allWanted.map(({ path }) => path))];
			const parts = Math.min(8, availableParallelism(), paths.length);

			await Promise.all(
				Array.from({ length: parts }, async (_, part) => {
					const partPaths = new Set(paths.filter((_, index) => index % parts === part));
					const wanted = allWanted.filter(({ path }) => partPaths.has(path));

					try {
						const git = spawn('git', ['cat-file', '--batch'], {
							cwd: this.cwd,
							env: this.#env,
							windowsHide: true,
						});
						const chunks: Buffer[] = [];

						git.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
						// If Git closes early, the files are rejected below.
						git.stdin.on('error', () => {});
						// Git takes one path per line.
						git.stdin.end(
							wanted.map(({ path, hash }) => `${hash}:./${path.replaceAll('\n', '')}\n`).join(''),
						);

						await once(git, 'close');

						let output = Buffer.concat(chunks);

						// Git writes a header with the size before the contents.
						for (const { path, hash, resolve, reject } of wanted) {
							const start = output.indexOf('\n') + 1;
							const header = output.toString('utf8', 0, start);
							const [, type, size] = /^[0-9a-f]+ (\w+) (\d+)\n$/.exec(header) ?? [];
							const contents = output.subarray(start, start + Number(size));

							// Unlike `toString()`, this removes the byte order mark.
							if (type === 'blob') resolve(new TextDecoder().decode(contents));
							else reject(new Error(`Could not read \`${path}\` at the commit \`${hash}\`.`));

							output = output.subarray(size === undefined ? start : start + Number(size) + 1);
						}
					} catch (error) {
						for (const { reject } of wanted) reject(error);
					}
				}),
			);
		}

		this.#isReading = false;
	}

	/**
	 * Compares positions, since rebased commits keep their old date.
	 * @internal
	 */
	isLaterCommit(commit: Commit, than: Commit) {
		const position = this.#positions.get(commit.hash);
		const thanPosition = this.#positions.get(than.hash);

		// Commits from a range don't have a position.
		if (position === undefined || thanPosition === undefined) return commit.date > than.date;
		return position < thanPosition;
	}

	/** Checks if a commit counts as a change to a file. */
	isTrackedCommit(path: string, commit: Commit) {
		return findLatestTrackedCommit(this.#config.tracking, path, [commit]) !== undefined;
	}

	/**
	 * Clears the history if `HEAD` changed.
	 * @internal
	 */
	async refreshHistory() {
		if (this.commit) return;

		const head = await this.#readHead();

		if (head !== this.#head) {
			this.#histories.clear();
			this.#renamedPaths.clear();
			this.#positions.clear();
		}

		this.#head = head;
	}

	/** Returns `undefined` if there are no commits. */
	#readHead() {
		return this.run(['rev-parse', '--verify', '--quiet', this.commit ?? 'HEAD']).then(
			(head) => head.trim(),
			(error) => {
				if (error.code === 1) return undefined;
				throw error;
			},
		);
	}

	/**
	 * Reads the commits of all files at once, which is faster than one `git log` for each. Unlike
	 * `--follow`, it keeps commits discarded by a merge.
	 */
	async #readLog(range: string) {
		// All processes need to read the same `HEAD`.
		const revision = range || this.#head || (await this.#readHead());
		if (!revision) return new Map<string, Commit[]>();

		// `--end-of-options` requires Git 2.24, so only ranges use it.
		const revisionArgs = range ? ['--end-of-options', revision] : [revision];
		const count = await this.run(['rev-list', '--count', ...revisionArgs]);

		// Large histories are split into processes of 500 commits.
		const parts = Math.max(1, Math.min(8, availableParallelism(), Math.ceil(Number(count) / 500)));
		const size = Math.ceil(Number(count) / parts);
		// Messages can contain any text, so it's random.
		const separator = randomUUID();

		const [prefix, ...logs] = await Promise.all([
			// Log paths are relative to the repository, not `cwd`.
			this.run(['rev-parse', '--show-prefix']).then((prefix) => prefix.trim()),
			...Array.from({ length: parts }, (_, part) =>
				this.run([
					/*
					 * The user's Git configuration can change these. Older versions of Git don't have
					 * `--no-relative`.
					 */
					'-c',
					'log.showRoot=true',
					'-c',
					'diff.relative=false',
					'log',
					'-z',
					'--name-status',
					// `-B` finds more renames, but is much slower.
					'-M',
					// Without a limit, large commits take minutes.
					'-l7000',
					'--no-show-signature',
					`--format=${separator}%H%x00%aI%x00%an%x00%ae%x00%s%x00%b`,
					`--skip=${part * size}`,
					`--max-count=${size}`,
					...revisionArgs,
				]),
			),
		]);

		// `HEAD` can change while the log is read.
		const isCurrent = !range && (this.#head === undefined || this.#head === revision);

		const history = new Map<string, Commit[]>();
		// The newer paths of each renamed file.
		const renamedTo = new Map<string, string[]>();

		const fromCwd = (path = '') =>
			path.startsWith(prefix) ? path.slice(prefix.length) : relative(prefix, path);

		// Joining the logs could exceed the maximum string length.
		for (const record of logs.flatMap((log) => log.split(separator).slice(1))) {
			const [hash = '', date = '', name = '', email = '', message = '', body = '', ...files] =
				record.split('\0');

			const commit = Object.freeze({
				author: Object.freeze({ name, email }),
				message,
				body,
				date: new Date(date),
				hash,
			});
			if (isCurrent) this.#positions.set(hash, this.#positions.size);

			const fields = files.filter(Boolean);
			const followers = new Set<string>();
			// The new paths of each file.
			const renames = new Map<string, string[]>();
			const taken: string[] = [];

			let index = 0;
			while (index < fields.length) {
				// Copies are treated like renames.
				const isRename = /^\s*[RC]\d*$/.test(fields[index++] ?? '');
				const from = isRename ? fromCwd(fields[index++]) : undefined;
				const path = fromCwd(fields[index++]);

				for (const name of from === undefined ? [path] : [path, from]) {
					for (const follower of renamedTo.get(name) ?? [name]) {
						followers.add(follower);
						if (isCurrent && follower !== name) this.#renamedPaths.set(`${hash}:${follower}`, name);
					}
				}

				if (from !== undefined) {
					const laterNames = renamedTo.get(path) ?? [path];

					renames.set(from, [...(renames.get(from) ?? []), ...laterNames]);
					taken.push(path);
				}
			}

			for (const follower of followers) {
				const commits = history.get(follower);

				if (commits) commits.push(commit);
				else history.set(follower, [commit]);
			}

			// Before a rename, the new path was a different file.
			for (const path of taken) renamedTo.set(path, []);
			for (const [from, to] of renames) {
				renamedTo.set(from, [...new Set([...(renamedTo.get(from) ?? [from]), ...to])]);
			}
		}

		for (const commits of history.values()) Object.freeze(commits);
		return history;
	}

	/** Returns the commits of a file, latest first, including renames. */
	async getFileCommits(path: string, from?: string, to?: string): Promise<readonly Commit[]> {
		const range = from || to ? `${from ?? ''}...${to ?? ''}` : '';
		const history =
			this.#histories.get(range) ??
			this.#readLog(range).catch((error) => {
				this.#histories.delete(range);
				throw error;
			});

		this.#histories.set(range, history);
		return (await history).get(toGitPath(path)) ?? [];
	}
}

function toGitPath(path: string) {
	return normalize(path.split(sep).join('/'));
}

export function findLatestTrackedCommit(
	tracking: LunariaConfig['tracking'],
	path: string,
	commits: readonly Commit[],
) {
	return commits.find((commit) => {
		// Keywords are plain text, e.g. `[i18nIgnore]`.
		if (
			['lunaria-ignore', ...tracking.ignoredKeywords].some((keyword) =>
				commit.message.toLowerCase().includes(keyword.toLowerCase()),
			)
		) {
			return false;
		}

		// Without a list of paths, a directive applies to all files.
		const directive = [
			...commit.body.matchAll(/(@lunaria-track|@lunaria-ignore)(?::([^\n]*)|(?![\w-]))/g),
		]
			.map(([, name, list]) => ({
				name,
				// Paths copied from GitHub have an invisible mark.
				globs: list
					?.replaceAll('\u200e', '')
					.split(';')
					.map((glob) => glob.trim())
					.filter(Boolean),
			}))
			.find(({ globs }) => globs === undefined || globs.length > 0);
		if (!directive) return true;

		const listed =
			directive.globs === undefined ||
			directive.globs.some((glob) => picomatch.isMatch(path, glob));

		// `@lunaria-track` tracks the listed files, and `@lunaria-ignore` the others.
		return listed === (directive.name === '@lunaria-track');
	});
}
