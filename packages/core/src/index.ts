import { join, resolve } from 'node:path';
import { type ConsolaInstance, createConsola } from 'consola';
import picomatch from 'picomatch';
import { glob } from 'tinyglobby';
import { loadConfig, validateInitialConfig } from './config/config.ts';
import type { LunariaConfig, Pattern } from './config/types.ts';
import { CONSOLE_LEVELS } from './constants.ts';
import {
	FileNotFound,
	FilesEntryNotFound,
	RootDirNotFound,
	ShallowRepositoryFound,
} from './errors/errors.ts';
import { createPathResolver } from './files/paths.ts';
import type { PathResolver } from './files/types.ts';
import { runSetupHook } from './integrations/integrations.ts';
import { readSourceChanges } from './status/changes.ts';
import { findLatestTrackedCommit, LunariaGitInstance } from './status/git.ts';
import {
	findMissingKeys,
	getDictionaryKeys,
	mergeBaseDictionaries,
	readDictionary,
} from './status/status.ts';
import type {
	Dictionary,
	LunariaStatus,
	SourceChanges,
	StatusEntry,
	StatusLocalizationEntry,
} from './status/types.ts';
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
	getSourceChanges(entry: StatusEntry): Promise<
		Record<
			string,
			| (SourceChanges & {
					/** @internal The source at the last update, when it was compared. */
					base: string | undefined;
			  })
			| undefined
		>
	> {
		const cached = this.#sourceChanges.get(entry);
		if (cached) return cached;

		const changes = readSourceChanges(this.git, entry);
		this.#sourceChanges.set(entry, changes);
		return changes;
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
		const fsPath = this.#getFsPath(path);

		return getDictionaryKeys(
			await readDictionary(
				fsPath,
				contents ?? (await readTextFile(fsPath)),
				this.config.dictionary.formats,
			),
			entry?.type === 'dictionary' ? entry.optionalKeys : undefined,
		);
	}

	#getFsPath(path: string) {
		return this.config.external ? join(this.git.cwd, path) : path;
	}

	#isFileLocalizable(path: string, contents: string) {
		// If the file doesn't support frontmatter, it's automatically considered to be localizable.
		if (!/\.(md|markdown|mdx|mdoc)$/.test(path)) return true;

		const localizableProperty = this.config.tracking.localizableProperty;
		if (!localizableProperty) return true;

		const [, frontmatter = ''] = /^---\r?\n([\s\S]*?)\r?\n---/.exec(contents) ?? [];

		return frontmatter
			.split(/\r?\n/)
			.some(
				(line) =>
					line.startsWith(`${localizableProperty}:`) &&
					/^\s*true\s*(#.*)?$/.test(line.slice(localizableProperty.length + 1)),
			);
	}

	async #getFileData(path: string, lang: string) {
		const isSource = lang === this.config.sourceLocale.lang;
		const contents = await readTextFile(this.#getFsPath(path)).catch((error: unknown) => {
			if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
			throw error;
		});

		// A localization that isn't there is missing, and a source that isn't there has no status.
		if (contents === undefined) {
			if (isSource) this.#logger.debug(FileNotFound(path));
			return undefined;
		}

		// Only the source decides whether a file is localizable.
		if (isSource && !this.#isFileLocalizable(path, contents)) {
			this.#logger.debug(
				`The file \`${path}\` is being tracked but is not localizable. The frontmatter property \`${this.config.tracking.localizableProperty}\` needs to be \`true\` to get a status for this file.`,
			);
			return undefined;
		}

		const commits = await this.git.getFileCommits(path);
		const [latestCommit] = commits;

		// A file with no commits has no history to compare yet, like one just added in a dev server.
		if (!latestCommit) {
			this.#logger.warn(
				`The file \`${path}\` is tracked but not committed yet, so it is left out of the status until it is.${isSource ? '' : ' Until then, its locale counts it as missing.'}`,
			);
			return undefined;
		}

		return {
			path,
			contents,
			lang,
			git: {
				latestCommit,
				// When every commit of the file was ignored, its latest one counts as tracked.
				latestTrackedCommit:
					findLatestTrackedCommit(this.config.tracking, path, commits) ?? latestCommit,
			},
		};
	}

	async #getFileStatus(path: string): Promise<StatusEntry | undefined> {
		const entry = this.findFilesEntry(path);
		if (!entry) {
			this.#logger.debug(FilesEntryNotFound(path));
			return undefined;
		}

		const { sourceLocale, locales, dictionary } = this.config;
		const { isSourcePath, toPath } = this.getPathResolver(entry.pattern);
		const sourcePath = isSourcePath(path) ? path : toPath(path, sourceLocale.lang);
		const source = await this.#getFileData(sourcePath, sourceLocale.lang);
		if (!source) return undefined;

		// The source of a dictionary is read once for all its locales, and so is each merge base.
		const sourceDictionary =
			entry.type === 'dictionary'
				? await readDictionary(this.#getFsPath(sourcePath), source.contents, dictionary.formats)
				: undefined;
		const bases = new Map<string, Promise<Dictionary>>();

		const localizations = await Promise.all(
			locales.map(async ({ lang }): Promise<StatusLocalizationEntry> => {
				const localePath = toPath(sourcePath, lang);
				const localization = await this.#getFileData(localePath, lang);
				if (!localization) return { lang, path: localePath, status: 'missing' };

				const isOutdated =
					source.git.latestTrackedCommit.date > localization.git.latestTrackedCommit.date;

				if (entry.type !== 'dictionary' || !sourceDictionary) {
					return {
						...localization,
						status: isOutdated ? 'outdated' : 'up-to-date',
						type: 'universal',
					};
				}

				// The keys of the locales it is merged with count as its own, like those of `es` for `es-419`.
				const merged = await Promise.all(
					(entry.merge?.[lang] ?? []).map((baseLang) => {
						const basePath = toPath(sourcePath, baseLang);
						const baseFsPath = this.#getFsPath(basePath);
						const base =
							bases.get(baseLang) ??
							readTextFile(baseFsPath).then(
								(contents) => readDictionary(baseFsPath, contents, dictionary.formats),
								() => {
									throw new Error(FileNotFound(basePath));
								},
							);

						bases.set(baseLang, base);
						return base;
					}),
				);

				const missingKeys = findMissingKeys(
					entry.optionalKeys,
					sourceDictionary,
					mergeBaseDictionaries(
						await readDictionary(
							this.#getFsPath(localePath),
							localization.contents,
							dictionary.formats,
						),
						merged,
					),
				);

				return {
					...localization,
					// A dictionary is also outdated while it misses keys, whichever file changed last.
					status: isOutdated || missingKeys.length > 0 ? 'outdated' : 'up-to-date',
					type: 'dictionary',
					missingKeys,
				};
			}),
		);

		return { ...entry, source, localizations };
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
