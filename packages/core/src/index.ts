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
import { LunariaGitInstance } from './status/git.ts';
import { getDictionaryKeys, getMissingDictionaryKeys } from './status/status.ts';
import type {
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
	#cwd: string;
	/** Path resolvers by pattern, so each pattern is only parsed once. */
	#pathResolvers = new Map<string, PathResolver>();
	#sourceChanges = new WeakMap<StatusEntry, ReturnType<Lunaria['getSourceChanges']>>();

	constructor(
		config: LunariaConfig,
		git: LunariaGitInstance,
		logger: ConsolaInstance,
		cwd: string,
	) {
		this.config = config;
		this.git = git;
		this.#logger = logger;
		this.#cwd = cwd;
	}

	/** Returns an array of the source path of all tracked files. */
	async getSourcePaths() {
		const { files } = this.config;

		const sourcePaths: string[] = [];

		for (const entry of files) {
			const { include, exclude, pattern } = entry;

			this.#logger.debug(
				`Processing files with pattern: ${
					typeof pattern === 'string'
						? pattern
						: `${pattern.source} (source) - ${pattern.locales} (locales)`
				}`,
			);

			// Paths that were filtered out by not matching the source pattern.
			// We keep track of those to warn the user about them.
			const filteredOutPaths: string[] = [];

			const { isSourcePath } = this.getPathResolver(pattern);

			const globbedPaths = (
				await glob(include, {
					expandDirectories: false,
					ignore: exclude,
					cwd: this.#cwd,
				})
			).filter((path) => {
				if (!isSourcePath(path)) {
					filteredOutPaths.push(path);
					return false;
				}
				return true;
			});

			if (filteredOutPaths.length > 0) {
				this.#logger.warn(
					`The following paths were filtered out by not matching the source pattern: ${filteredOutPaths
						.map((path) => `\n- ${path}`)
						.join(
							'',
						)}\n\nVerify if your \`files\`'s \`pattern\`, \`include\`, and \`exclude\` are correctly set.`,
				);
			}

			const sortedPaths = globbedPaths.sort((a, b) => a.localeCompare(b));
			for (const path of sortedPaths) {
				sourcePaths.push(path);
			}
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
		const entries = new Array<Awaited<ReturnType<Lunaria['getFileStatus']>>>(sourcePaths.length);
		const paths = sourcePaths.entries();

		await Promise.all(
			Array.from({ length: 10 }, async () => {
				for (const [index, path] of paths) entries[index] = await this.#getFileStatus(path);
			}),
		);

		return entries.filter((entry) => entry !== undefined);
	}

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

			// To certify an entry matches fully, we have to first check if the path does match the existing
			// pattern for that entry, then we convert the path to the source path and check if it matches
			// against `include` and `exclude` properties. Otherwise, patterns could be matched incorrectly
			// by matching only partially.
			try {
				if (!isSourcePath(path) && !isLocalesPath(path)) return false;

				const sourcePath = isSourcePath(path) ? path : toPath(path, this.config.sourceLocale.lang);
				return picomatch.isMatch(sourcePath, file.include, {
					ignore: file.exclude,
				});
			} catch {
				// If it fails to match, we assume it's not the respective `files` config and return false.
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
			{ fsPath, contents: contents ?? (await readTextFile(fsPath)) },
			entry?.type === 'dictionary' ? entry.optionalKeys : undefined,
			this.config.dictionary.formats,
		);
	}

	/** Gets a file system path compatible with `external: true` repositories. */
	#getFsPath(path: string) {
		if (this.config.external) {
			return join(this.#cwd, path);
		}
		return path;
	}

	#isFileLocalizable(path: string, contents: string) {
		// If the file doesn't support frontmatter, it's automatically considered to be localizable.
		if (!/\.(md|markdown|mdx|mdoc)$/.test(path)) return true;

		const localizableProperty = this.config.tracking.localizableProperty;
		// If no localizableProperty is specified, all files are supposed to be localizable.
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
		const { sourceLocale } = this.config;
		const fsPath = this.#getFsPath(path);

		// In case a source path is passed, we error out if the file doesn't exist
		// since otherwise there's no way any status can be made out of it.
		if (!(await exists(fsPath))) {
			if (lang === sourceLocale.lang) this.#logger.debug(FileNotFound.message(path));
			return undefined;
		}

		const contents = await readTextFile(fsPath);
		// We only check if the source file is localizable, all other locales are automatically considered localizable.
		const isLocalizable =
			lang === sourceLocale.lang ? this.#isFileLocalizable(path, contents) : true;

		if (!isLocalizable) {
			this.#logger.debug(
				`The file \`${path}\` is being tracked but is not localizable. The frontmatter property \`${this.config.tracking.localizableProperty}\` needs to be \`true\` to get a status for this file.`,
			);
			return undefined;
		}

		// A file with no commits has no history to compare yet, like one just added in a dev server.
		if ((await this.git.getFileCommits(path)).length === 0) {
			this.#logger.warn(
				`The file \`${path}\` is tracked but not committed yet, so it is left out of the status until it is.${lang === sourceLocale.lang ? '' : ' Until then, its locale counts it as missing.'}`,
			);
			return undefined;
		}

		const git = await this.git.getFileLatestCommits(path);

		return { path, contents, lang, git };
	}

	async #getFileStatus(path: string) {
		const entry = this.findFilesEntry(path);

		if (!entry) {
			this.#logger.debug(FilesEntryNotFound.message(path));
			return undefined;
		}

		// The method accepts a path for either the source or another locale's path,
		// therefore we have to make sure to convert the `path` to the source locale's `path`.
		const { isSourcePath, toPath } = this.getPathResolver(entry.pattern);
		const sourcePath = isSourcePath(path) ? path : toPath(path, this.config.sourceLocale.lang);

		const sourceFileData = await this.#getFileData(sourcePath, this.config.sourceLocale.lang);
		if (!sourceFileData) return undefined;

		const localizations: StatusLocalizationEntry[] = [];

		// One after the other, so they are listed in the order of the locales.
		for (const { lang } of this.config.locales) {
			const localePath = toPath(sourcePath, lang);
			const localeFileData = await this.#getFileData(localePath, lang);

			if (!localeFileData) {
				localizations.push({
					lang: lang,
					path: localePath,
					status: 'missing',
				});
				continue;
			}

			// Outdatedness is defined when the latest tracked (that is, considered by Lunaria)
			// commit in the source file is newer than the latest tracked commit in the localized file.
			const isOutdated =
				sourceFileData.git.latestTrackedCommit.date > localeFileData.git.latestTrackedCommit.date;

			const entryTypeData = async () => {
				if (entry.type === 'dictionary') {
					// Resolve base locale dictionaries needed for merging, if set.
					const baseLangs = entry.merge?.[lang];
					const baseDictionaries = baseLangs
						? await Promise.all(
								baseLangs.map(async (baseLang) => {
									const basePath = toPath(sourcePath, baseLang);
									const baseFsPath = this.#getFsPath(basePath);

									if (!(await exists(baseFsPath))) {
										throw new Error(FileNotFound.message(basePath));
									}

									const baseContents = await readTextFile(baseFsPath);
									return { fsPath: baseFsPath, contents: baseContents };
								}),
							)
						: undefined;

					const missingKeys = await getMissingDictionaryKeys(
						{
							fsPath: this.#getFsPath(sourceFileData.path),
							contents: sourceFileData.contents,
						},
						{
							fsPath: this.#getFsPath(localeFileData.path),
							contents: localeFileData.contents,
						},
						baseDictionaries,
						entry.optionalKeys,
						this.config.dictionary.formats,
					);

					return {
						type: 'dictionary' as const,
						missingKeys,
					};
				}
				return { type: 'universal' as const };
			};

			const typeData = await entryTypeData();

			localizations.push({
				...localeFileData,
				// A dictionary is also outdated while it misses keys, whichever file changed last.
				status:
					isOutdated || (typeData.type === 'dictionary' && typeData.missingKeys.length > 0)
						? 'outdated'
						: 'up-to-date',
				...typeData,
			});
		}

		return {
			...entry,
			source: {
				...sourceFileData,
			},
			localizations,
		};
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

	const lunariaGit = new LunariaGitInstance(config);

	// Shallow clones don't contain the commit history needed to compare source and localized files.
	// Lunaria intentionally does not unshallow given some hosting platforms disallow it, and instead
	// we automatically handle it on a per-platform basis.
	if (!config.external && (await lunariaGit.isShallowRepository())) {
		throw new Error(ShallowRepositoryFound.message);
	}

	// TODO: Refactor this so its easier to add new platforms later.
	// Netlify does a blobless clone, meaning we have to fetch the blobs to ensure it can access all files.
	if (process.env.NETLIFY) {
		logger.info('Netlify deployment detected. Missing blobs will be fetched.');
		await lunariaGit.run(['fetch', '--refetch', '--no-filter']);
	}

	if (process.env.VERCEL) {
		logger.info('Vercel deployment detected. Missing blobs will be fetched.');
		await lunariaGit.run(['fetch', '--refetch', '--no-filter']);
	}

	const cwd = config.external
		? await handleExternalRepository(config, logger, lunariaGit)
		: process.cwd();

	return new Lunaria(config, lunariaGit, logger, cwd);
}

// TODO: Using an external repo seems to introduce some sort of performance gains, this should be tested to ensure
// its not a bug e.g. not being able to read certain files or the git history not being complete and missing commits
// that are necessary for the status to be accurate.
async function handleExternalRepository(
	config: LunariaConfig,
	logger: ConsolaInstance,
	git: LunariaGitInstance,
) {
	const { cloneDir, repository } = config;
	const { name, hosting, rootDir } = repository;

	// The name can contain a slash, which is not allowed in a directory name.
	const safeName = name.replace('/', '-');
	const clonePath = resolve(cloneDir, safeName);

	// We need to prepend the root directory so it works in monorepos.
	// TODO: Test if this causes any issues in non-monorepo contexts.
	const monorepoSafePath = join(clonePath, rootDir);

	// The external repository has to be a full clone since we need the source contents for features like using `localizableProperty`.
	if (!(await exists(clonePath))) {
		// TODO: Implement a way to support private repositories.
		logger.start("External repository is enabled. Cloning repository's contents...");
		await git.run(['clone', `https://${hosting}.com/${name}.git`, clonePath]);
	} else {
		git.cwd = clonePath;
		await git.run(['pull']);
	}

	// Git can't run in a directory that is not there, and fails as if Git itself was missing.
	if (!(await exists(monorepoSafePath))) {
		throw new Error(RootDirNotFound.message(rootDir, clonePath));
	}

	// We need to change the working directory to the cloned repository, so all git commands are executed in the correct context.
	git.cwd = monorepoSafePath;

	return monorepoSafePath;
}
