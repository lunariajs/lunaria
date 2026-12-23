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
	/** Where Git runs. That's the project, or the clone of an external repository. */
	cwd = process.cwd();
	/** Without the repository Git sets for its hooks, which it would use over the one in `cwd`. */
	#env = {
		...process.env,
		GIT_DIR: undefined,
		GIT_INDEX_FILE: undefined,
		GIT_WORK_TREE: undefined,
	};
	#config: LunariaConfig;
	/** Histories read so far, by commit range. The whole history's range is empty. */
	#histories = new Map<string, Promise<Map<string, Commit[]>>>();
	/** The commit the history was last checked at. */
	#head: string | undefined;
	/** The path a file had at a commit, by the commit's hash and the file's current path. */
	#renamedPaths = new Map<string, string>();
	/** The index of each commit in the history, latest first. */
	#positions = new Map<string, number>();
	#isReading = false;
	#wanted: {
		path: string;
		hash: string;
		resolve: (contents: string) => void;
		reject: (error: unknown) => void;
	}[] = [];

	constructor(config: LunariaConfig) {
		this.#config = config;
	}

	/** Runs Git and resolves with what it printed. */
	async run(args: string[]) {
		const { stdout } = await promisify(execFile)('git', args, {
			cwd: this.cwd,
			env: this.#env,
			// A whole history is printed at once, which is far more than the megabyte allowed by default.
			maxBuffer: Number.POSITIVE_INFINITY,
			windowsHide: true,
		});

		return stdout;
	}

	async isShallowRepository() {
		return (await this.run(['rev-parse', '--is-shallow-repository'])).trim() === 'true';
	}

	/**
	 * The commit the dashboard was built from.
	 * @internal
	 */
	async getHeadCommit() {
		const [commit, branch] = await Promise.all([
			// Without the signature, which Git can be set to show and prints before the rest.
			this.run(['show', '--no-patch', '--no-show-signature', '--format=%H%n%h%n%aI', 'HEAD']),
			this.run(['rev-parse', '--abbrev-ref', 'HEAD']),
		]);
		const [hash = '', shortHash = '', date = ''] = commit.trim().split('\n');

		return {
			hash,
			shortHash,
			// A detached head, common in continuous integration, has no branch and is named `HEAD`.
			branch: branch.trim() === 'HEAD' ? this.#config.repository.branch : branch.trim(),
			date: new Date(date),
		};
	}

	/** @internal */
	getFileContentsAt(path: string, hash: string) {
		// Where the file was at the commit, if it was renamed since.
		const pathAtCommit = this.#renamedPaths.get(`${hash}:${normalize(path.split(sep).join('/'))}`);

		return new Promise<string>((resolve, reject) => {
			this.#wanted.push({ path: pathAtCommit ?? path, hash, resolve, reject });

			// Files asked for together are read together, since a process per file is slow.
			if (!this.#isReading) {
				this.#isReading = true;
				setImmediate(() => this.#readContents());
			}
		});
	}

	async #readContents() {
		while (this.#wanted.length > 0) {
			// Each path stays in one process, which reuses what it unpacked for its other versions.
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
						// Git can close early, and every file is then rejected below.
						git.stdin.on('error', () => {});
						// Git takes one path per line.
						git.stdin.end(
							wanted.map(({ path, hash }) => `${hash}:./${path.replaceAll('\n', '')}\n`).join(''),
						);

						await once(git, 'close');

						let output = Buffer.concat(chunks);

						// Each answer is a header that ends in the size, then the contents.
						for (const { path, hash, resolve, reject } of wanted) {
							const start = output.indexOf('\n') + 1;
							const header = output.toString('utf8', 0, start);
							const [, type, size] = /^[0-9a-f]+ (\w+) (\d+)\n$/.exec(header) ?? [];
							const contents = output.subarray(start, start + Number(size));

							// Unlike `toString()`, this drops the byte order mark.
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
	 * Follows the order of the log, since a rebased commit keeps its old date.
	 * @internal
	 */
	isLaterCommit(commit: Commit, than: Commit) {
		const position = this.#positions.get(commit.hash);
		const thanPosition = this.#positions.get(than.hash);

		// Commits read from a range have no position.
		if (position === undefined || thanPosition === undefined) return commit.date > than.date;
		return position < thanPosition;
	}

	isTrackedCommit(path: string, commit: Commit) {
		return findLatestTrackedCommit(this.#config.tracking, path, [commit]) !== undefined;
	}

	/**
	 * Forgets histories read at another `HEAD`, so they are read again.
	 * @internal
	 */
	async refreshHistory() {
		// A repository without commits has no `HEAD` yet, and no history to forget either.
		const head = await this.run(['rev-parse', 'HEAD']).then(
			(head) => head.trim(),
			() => undefined,
		);

		if (head !== this.#head) {
			this.#histories.clear();
			this.#renamedPaths.clear();
			this.#positions.clear();
		}

		this.#head = head;
	}

	/**
	 * Reads every file's commits from a single `git log`, since a process per file is slow with
	 * thousands of files. Unlike `--follow`, it follows a file to where its contents came from, and
	 * keeps a branch's commits even when a merge left their change out.
	 */
	async #readLog(range: string) {
		// `HEAD` is pinned so every part reads the same history. `--end-of-options` keeps a range
		// that starts with "-" from being read as an option. Only ranges get it, since it needs Git 2.24.
		const revision = range
			? ['--end-of-options', range]
			: [this.#head ?? (await this.run(['rev-parse', 'HEAD'])).trim()];

		// Counted on its own, so a range that Git doesn't know fails here, with nothing else running.
		const count = await this.run(['rev-list', '--count', ...revision]);

		// Long histories are split across processes, one per 500 commits up to the processor count,
		// since comparing each commit's files is what's slow.
		const parts = Math.max(1, Math.min(8, availableParallelism(), Math.ceil(Number(count) / 500)));
		const size = Math.ceil(Number(count) / parts);
		// Goes before each commit, and is random since names and messages can have any other text.
		const separator = randomUUID();

		const [prefix, ...logs] = await Promise.all([
			// The log names the files from the root of the repository.
			this.run(['rev-parse', '--show-prefix']).then((prefix) => prefix.trim()),
			...Array.from({ length: parts }, (_, part) =>
				this.run([
					// Settings that leave the first commit without files, and that name files from the
					// current directory. Set back here, since older versions of Git lack `--no-relative`.
					'-c',
					'log.showRoot=true',
					'-c',
					'diff.relative=false',
					'log',
					'-z',
					'--name-status',
					// Without `-B`, which also follows files renumbered or replaced in place, but is far
					// slower for large files that change often, like dictionaries.
					'-M',
					// The limit Git has for merges. Without one, a commit that adds and removes
					// thousands of unrelated files takes minutes to compare.
					'-l7000',
					// Git can be set to check the signature of every commit, which is slow.
					'--no-show-signature',
					// A null character ends each field, since no name, message or path can have one.
					`--format=${separator}%H%x00%aI%x00%an%x00%ae%x00%D%x00%s%x00%b`,
					`--skip=${part * size}`,
					`--max-count=${size}`,
					...revision,
				]),
			),
		]);

		// `HEAD` can change while the log is read.
		const isCurrent = !range && (this.#head === undefined || this.#head === revision[0]);

		const history = new Map<string, Commit[]>();
		// The paths a path was renamed to later on, whose history its older commits belong to.
		const renamedTo = new Map<string, string[]>();

		// The history names the files from where Git runs.
		const fromCwd = (path: string | undefined) =>
			path === undefined || path.startsWith(prefix)
				? path?.slice(prefix.length)
				: relative(prefix, path);

		// A record is a commit, then the status and paths of each file it changed. Logs are split
		// one by one, since joined they can exceed the max string length.
		for (const record of logs.flatMap((log) => log.split(separator).slice(1))) {
			const [
				hash = '',
				date = '',
				name = '',
				email = '',
				refs = '',
				message = '',
				body = '',
				...files
			] = record.split('\0');

			// Frozen, since every file's history shares it.
			const commit = Object.freeze({
				author: Object.freeze({ name, email }),
				message,
				body,
				date: new Date(date),
				hash,
				refs,
			});
			if (isCurrent) this.#positions.set(hash, this.#positions.size);

			const fields = files.filter(Boolean);
			const followers = new Set<string>();
			// The paths files were renamed from in this commit, and the paths they were renamed to.
			const renames = new Map<string, string[]>();
			const taken: string[] = [];

			let index = 0;
			while (index < fields.length) {
				// A copy continues the file like a rename, and the original goes on too.
				const isRename = /^\s*[RC]\d*$/.test(fields[index++] ?? '');
				const from = isRename ? fromCwd(fields[index++]) : undefined;
				const path = fromCwd(fields[index++]) ?? '';
				const pathFollowers = renamedTo.get(path) ?? [path];

				// The whole history notes where each file was before a rename, to read it there.
				for (const follower of pathFollowers) {
					followers.add(follower);
					if (isCurrent && follower !== path) this.#renamedPaths.set(`${hash}:${follower}`, path);
				}

				if (from !== undefined) {
					for (const follower of renamedTo.get(from) ?? [from]) {
						followers.add(follower);
						if (!range && follower !== from) this.#renamedPaths.set(`${hash}:${follower}`, from);
					}

					renames.set(from, [...(renames.get(from) ?? []), ...pathFollowers]);
					taken.push(path);
				}
			}

			for (const follower of followers) {
				const commits = history.get(follower);

				if (commits) commits.push(commit);
				else history.set(follower, [commit]);
			}

			// Renames only apply to older commits, and what was at a path before a file was renamed to it
			// is another file.
			for (const path of taken) renamedTo.set(path, []);
			for (const [from, to] of renames) {
				renamedTo.set(from, [...new Set([...(renamedTo.get(from) ?? [from]), ...to])]);
			}
		}

		for (const commits of history.values()) Object.freeze(commits);
		return history;
	}

	/** The commits of a file, the latest first, following it through its renames. */
	async getFileCommits(path: string, from?: string, to?: string): Promise<readonly Commit[]> {
		const range = from || to ? `${from ?? ''}...${to ?? ''}` : '';
		const history =
			this.#histories.get(range) ??
			this.#readLog(range).catch((error) => {
				this.#histories.delete(range);
				throw error;
			});

		this.#histories.set(range, history);
		// The path is looked up the way Git writes it.
		return (await history).get(normalize(path.split(sep).join('/'))) ?? [];
	}
}

export function findLatestTrackedCommit(
	tracking: LunariaConfig['tracking'],
	path: string,
	commits: readonly Commit[],
) {
	return commits.find((commit) => {
		// Ignored keywords win over tracker directives. They are matched as plain text, ignoring case.
		// As a pattern, a keyword like `[i18nIgnore]` would match about any commit.
		if (
			['lunaria-ignore', ...tracking.ignoredKeywords].some((keyword) =>
				commit.message.toLowerCase().includes(keyword.toLowerCase()),
			)
		) {
			return false;
		}

		// A directive applies to the paths or globs after its colon, or to every file without one.
		const directive = [
			...commit.body.matchAll(/(@lunaria-track|@lunaria-ignore)(?::([^\n]*)|(?![\w-]))/g),
		]
			.map(([, name, list]) => ({
				name,
				// An invisible mark that is copied along with a path from GitHub.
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

		// `@lunaria-track` tracks only the listed files, and `@lunaria-ignore` only the others.
		return listed === (directive.name === '@lunaria-track');
	});
}
