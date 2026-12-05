import { join, resolve } from 'node:path';
import { type ConsolaInstance, createConsola } from 'consola';
import picomatch from 'picomatch';
import { glob } from 'tinyglobby';
import { loadConfig, validateInitialConfig } from './config/config.ts';
import type { LunariaConfig, Pattern } from './config/types.ts';
import { CONSOLE_LEVELS } from './constants.ts';
import { getDictionaryKeys, readDictionary } from './dictionaries/dictionaries.ts';
import { RootDirNotFound, ShallowRepositoryFound } from './errors/errors.ts';
import { createPathResolver } from './files/paths.ts';
import type { PathResolver } from './files/types.ts';
import { runSetupHook } from './integrations/integrations.ts';
import { readSourceChanges } from './status/changes.ts';
import { LunariaGitInstance } from './status/git.ts';
import type { KeyChange } from './status/keys.ts';
import { fsPath, readFileStatus } from './status/status.ts';
import type { LunariaStatus, SourceChanges, StatusEntry } from './status/types.ts';
import type { LunariaOpts } from './types.ts';
import { createGitHostingLinks, exists, readTextFile } from './utils/utils.ts';

export type * from './config/types.ts';
export { type HtmlContent, html } from './dashboard/html.ts';
export type {
	DashboardContext,
	DashboardOptions as Dashboard,
	DashboardOverride,
	DashboardOverrides,
	DashboardPage,
	DashboardSlot,
	DashboardSlots,
	DashboardUserOptions as DashboardUserConfig,
	DictionaryKey,
	DictionaryPage,
	FilePage,
	LocaleFile,
	LocalePage,
	LocaleSummary,
	OverviewPage,
	RecentChange,
} from './dashboard/types.ts';
export type * from './dictionaries/types.ts';
export type * from './files/types.ts';
export type { LunariaIntegration } from './integrations/types.ts';
export type * from './status/types.ts';
export type { LunariaOpts } from './types.ts';

export class Lunaria {
	readonly config: LunariaConfig;
	git: LunariaGitInstance;
	#logger: ConsolaInstance;
	#pathResolvers = new Map<string, PathResolver>();
	#sourceChanges = new WeakMap<StatusEntry, ReturnType<Lunaria['getSourceChanges']>>();
	#keyChanges = new WeakMap<StatusEntry, Map<string, KeyChange>>();

	/** @internal Use `createLunaria()`. */
	constructor(config: LunariaConfig, git: LunariaGitInstance, logger: ConsolaInstance) {
		this.config = config;
		this.git = git;
		this.#logger = logger;
	}

	/** Returns an array with the source path of every tracked file. */
	async getSourcePaths() {
		const sourcePaths: string[] = [];

		for (const { include, exclude, pattern } of this.config.files) {
			this.#logger.debug(
				`Processing files with pattern: ${
					typeof pattern === 'string'
						? pattern
						: `${pattern.source} (source) - ${pattern.locales} (locales)`
				}`,
			);

			const { isSourcePath } = this.getPathResolver(pattern);
			const paths = await glob(include, {
				expandDirectories: false,
				ignore: exclude,
				cwd: this.git.cwd,
			});

			const filteredOutPaths = paths.filter((path) => !isSourcePath(path));

			if (filteredOutPaths.length > 0) {
				this.#logger.warn(
					`The following paths were filtered out by not matching the source pattern: ${filteredOutPaths
						.map((path) => `\n- ${path}`)
						.join(
							'',
						)}\n\nVerify if your \`files\`'s \`pattern\`, \`include\`, and \`exclude\` are correctly set.`,
				);
			}

			sourcePaths.push(
				...paths.filter((path) => isSourcePath(path)).sort((a, b) => a.localeCompare(b)),
			);
		}

		// More than one entry can match a file.
		return [...new Set(sourcePaths)];
	}

	async getFullStatus(): Promise<LunariaStatus> {
		const sourcePaths = await this.getSourcePaths();

		// Checked once for all the files, since each check starts a process.
		await this.git.refreshHistory();

		// Kept in source path order, so the status is stable between builds. Ten files at a time,
		// since all at once can open more files than the system allows a process.
		const entries = new Array<StatusEntry | undefined>(sourcePaths.length);
		const paths = sourcePaths.entries();

		await Promise.all(
			Array.from({ length: 10 }, async () => {
				for (const [index, path] of paths) entries[index] = await this.#getFileStatus(path);
			}),
		);

		return entries.filter((entry) => entry !== undefined);
	}

	/**
	 * Takes the path of a source or a localization. Returns `undefined` when no `files` entry matches
	 * it, or when its source is missing, not localizable or not committed.
	 */
	async getFileStatus(path: string) {
		await this.git.refreshHistory();

		return this.#getFileStatus(path);
	}

	/**
	 * Returns how the source of a file changed since each localization was last updated, by `lang`.
	 * Takes an entry from `getFullStatus()` or `getFileStatus()`, not one read from `status.json`.
	 */
	getSourceChanges(entry: StatusEntry): Promise<Record<string, SourceChanges | undefined>> {
		const cached = this.#sourceChanges.get(entry);
		if (cached) return cached;

		const changes = readSourceChanges(this.git, entry);
		this.#sourceChanges.set(entry, changes);
		return changes;
	}

	/**
	 * The last change to the source text of each key of a dictionary, by key as JSON.
	 * @internal
	 */
	getKeyChanges(entry: StatusEntry) {
		return this.#keyChanges.get(entry);
	}

	/** Returns a path resolver for the specified pattern. */
	getPathResolver(pattern: Pattern) {
		const key = JSON.stringify(pattern);
		const cached = this.#pathResolvers.get(key);
		if (cached) return cached;

		const resolver = createPathResolver(pattern, this.config.sourceLocale, this.config.locales);
		this.#pathResolvers.set(key, resolver);
		return resolver;
	}

	/** Finds the matching `files` entry for the specified path. */
	findFilesEntry(path: string) {
		return this.config.files.find((file) => {
			const { isSourcePath, isLocalesPath, toPath } = this.getPathResolver(file.pattern);

			// A pattern can match only part of a path, so we also check its source path against `include`
			// and `exclude`.
			try {
				if (!isSourcePath(path) && !isLocalesPath(path)) return false;

				const sourcePath = isSourcePath(path) ? path : toPath(path, this.config.sourceLocale.lang);
				return picomatch.isMatch(sourcePath, file.include, {
					ignore: file.exclude,
				});
			} catch {
				return false;
			}
		});
	}

	gitHostingLinks() {
		return createGitHostingLinks(this.config.repository);
	}

	/**
	 * Returns a dictionary file's keys and texts in file order, read from disk unless `contents` is
	 * given, for example from an earlier commit.
	 * @internal
	 */
	async getDictionaryKeys(path: string, contents?: string) {
		const entry = this.findFilesEntry(path);
		const filePath = fsPath(this, path);

		return getDictionaryKeys(
			await readDictionary(
				filePath,
				contents ?? (await readTextFile(filePath)),
				this.config.dictionary.formats,
			),
			entry?.type === 'dictionary' ? entry.optionalKeys : undefined,
		);
	}

	async #getFileStatus(path: string) {
		const file = await readFileStatus(this, this.#logger, path);
		if (file?.keyChanges) this.#keyChanges.set(file.status, file.keyChanges);

		return file?.status;
	}
}

export async function createLunaria(opts?: LunariaOpts) {
	const logger = createConsola({
		level: CONSOLE_LEVELS[opts?.logLevel ?? 'info'],
	});

	const config = await runSetupHook(
		opts?.config ? validateInitialConfig(opts.config) : await loadConfig(),
		logger,
	);

	const git = new LunariaGitInstance(config);

	if (config.external) {
		const { cloneDir, repository } = config;
		// `owner/name` as a folder name.
		const clonePath = resolve(cloneDir, repository.name.replace('/', '-'));
		const rootPath = join(clonePath, repository.rootDir);

		// A full clone, since the status reads the contents of the files, like for `localizableProperty`.
		if (await exists(clonePath)) {
			git.cwd = clonePath;
			await git.run(['pull']);
		} else {
			logger.start("External repository is enabled. Cloning repository's contents...");
			await git.run(['clone', createGitHostingLinks(repository).clone(), clonePath]);
		}

		// Git fails in a folder that isn't there as if Git itself were missing.
		if (!(await exists(rootPath))) {
			throw new Error(RootDirNotFound(repository.rootDir, clonePath));
		}

		git.cwd = rootPath;
	} else {
		// Shallow clones don't have the commit history we need. We don't unshallow them, since some
		// hosting platforms don't allow it.
		if (await git.isShallowRepository()) throw new Error(ShallowRepositoryFound);

		// Netlify and Vercel clone without the contents of files.
		const platform = process.env.NETLIFY ? 'Netlify' : process.env.VERCEL ? 'Vercel' : undefined;
		if (platform) {
			logger.info(`${platform} deployment detected. Missing blobs will be fetched.`);
			await git.run(['fetch', '--refetch', '--no-filter']);
		}
	}

	return new Lunaria(config, git, logger);
}
