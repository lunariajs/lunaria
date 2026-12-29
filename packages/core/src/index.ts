import picomatch from 'picomatch';
import { glob } from 'tinyglobby';
import { loadConfig, validateInitialConfig } from './config/config.ts';
import type { File, LunariaConfig, Pattern } from './config/types.ts';
import { getDictionaryKeys, readDictionary } from './dictionaries/dictionaries.ts';
import type { KeyChange } from './dictionaries/keys.ts';
import { ShallowRepositoryFound } from './errors/errors.ts';
import { createPathResolver, describePattern } from './files/paths.ts';
import type { PathResolver } from './files/types.ts';
import { cloneRepository } from './git/clone.ts';
import { LunariaGitInstance } from './git/git.ts';
import { createGitHostingLinks } from './git/links.ts';
import type { SourceChanges } from './git/types.ts';
import { runSetupHook } from './integrations/integrations.ts';
import { createLogger } from './logger/logger.ts';
import type { LunariaLogger } from './logger/types.ts';
import { fsPath, readFileStatus } from './status/status.ts';
import type { LunariaStatus, StatusEntry } from './status/types.ts';
import type { LunariaOptions } from './types.ts';

export { defineConfig } from './config/config.ts';
export type * from './config/types.ts';
export { type HtmlContent, html } from './dashboard/html.ts';
export type {
	DashboardContext,
	DashboardOptions,
	DashboardOverride,
	DashboardOverrides,
	DashboardPage,
	DashboardSlot,
	DashboardSlots,
	DashboardUserOptions,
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
export type { LunariaGitInstance } from './git/git.ts';
export type * from './git/types.ts';
export type * from './integrations/types.ts';
export type * from './logger/types.ts';
export type * from './status/types.ts';
export type { LunariaOptions } from './types.ts';

const alwaysExcluded = '**/node_modules/**';

export class Lunaria {
	readonly config: LunariaConfig;
	readonly git: LunariaGitInstance;
	#logger: LunariaLogger;
	#pathResolvers = new Map<string, PathResolver>();
	#sourceMatchers = new Map<File, (path: string) => boolean>();
	#sourceChanges = new WeakMap<StatusEntry, ReturnType<Lunaria['getSourceChanges']>>();
	#keyChanges = new WeakMap<StatusEntry, Map<string, KeyChange>>();

	/** @internal Use `createLunaria()`. */
	constructor(config: LunariaConfig, git: LunariaGitInstance, logger: LunariaLogger) {
		this.config = config;
		this.git = git;
		this.#logger = logger;
	}

	/** Returns an array of the source path of all tracked files. */
	async getSourcePaths() {
		const sourcePaths: string[] = [];

		for (const { include, exclude = [], pattern } of this.config.files) {
			this.#logger.debug(`Processing files with pattern: ${describePattern(pattern)}`);

			const { isSourcePath } = this.getPathResolver(pattern);
			const paths = await glob(include, {
				expandDirectories: false,
				ignore: [alwaysExcluded, ...exclude],
				cwd: this.git.cwd,
			});

			const filteredOutPaths = paths.filter((path) => !isSourcePath(path));

			if (filteredOutPaths.length > 0) {
				const list = filteredOutPaths.map((path) => `\n- ${path}`).join('');

				this.#logger.warn(
					`The following paths were filtered out by not matching the source pattern: ${list}\n\nVerify if your \`files\`'s \`pattern\`, \`include\`, and \`exclude\` are correctly set.`,
				);
			}

			sourcePaths.push(
				...paths.filter((path) => isSourcePath(path)).sort((a, b) => a.localeCompare(b)),
			);
		}

		// A file can match more than one entry.
		return [...new Set(sourcePaths)];
	}

	/** Returns the status of all tracked files. */
	async getFullStatus(): Promise<LunariaStatus> {
		const sourcePaths = await this.getSourcePaths();

		await this.git.refreshHistory();

		// Reading all files at once can exceed the system's limit.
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
	 * Returns the status of a file from its source or localized path, or `undefined` if it isn't
	 * tracked.
	 */
	async getFileStatus(path: string) {
		await this.git.refreshHistory();

		return this.#getFileStatus(path);
	}

	/** Returns the source changes since each localization was last updated, by `lang`. */
	getSourceChanges(entry: StatusEntry): Promise<Record<string, SourceChanges | undefined>> {
		const cached = this.#sourceChanges.get(entry);
		if (cached) return cached;

		const changes = import('./git/changes.ts').then(({ readSourceChanges }) =>
			readSourceChanges(this.git, entry),
		);
		this.#sourceChanges.set(entry, changes);
		return changes;
	}

	/**
	 * Returns the last change to each key's source text.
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

			// The pattern can match files left out by `include` and `exclude`.
			try {
				if (!isSourcePath(path) && !isLocalesPath(path)) return false;

				const sourcePath = isSourcePath(path) ? path : toPath(path, this.config.sourceLocale.lang);
				const matcher = this.#sourceMatchers.get(file) ?? createSourceMatcher(file);

				this.#sourceMatchers.set(file, matcher);
				return matcher(sourcePath);
			} catch {
				return false;
			}
		});
	}

	/** Returns functions that create links to the repository, e.g. `source()` and `history()`. */
	gitHostingLinks() {
		return createGitHostingLinks(this.config.repository);
	}

	/**
	 * Returns an instance that reads the files at a commit, without checking it out.
	 * @internal
	 */
	at(commit: string) {
		const git = new LunariaGitInstance(this.config, commit);
		git.cwd = this.git.cwd;

		return new Lunaria(this.config, git, this.#logger);
	}

	/** @internal */
	async getDictionaryKeys(path: string, contents: string) {
		const entry = this.findFilesEntry(path);

		return getDictionaryKeys(
			await readDictionary(fsPath(this, path), contents, this.config.dictionary.formats),
			entry?.type === 'dictionary' ? entry.optionalKeys : undefined,
		);
	}

	async #getFileStatus(path: string) {
		const file = await readFileStatus(this, this.#logger, path);
		if (file?.keyChanges) this.#keyChanges.set(file.status, file.keyChanges);

		return file?.status;
	}
}

/** Creates a Lunaria instance from your configuration. */
export async function createLunaria(opts?: LunariaOptions) {
	const logger = createLogger({ level: opts?.logLevel ?? 'info', label: 'lunaria' });

	const config = await runSetupHook(
		opts?.config ? validateInitialConfig(opts.config) : await loadConfig(),
		logger,
	);

	const git = new LunariaGitInstance(config);

	if (config.external) {
		await cloneRepository(git, config, logger);
	} else {
		// Some hosting platforms don't allow fetching the rest of the history.
		if (await git.isShallowRepository()) {
			// The Astro integration checks the code.
			throw Object.assign(new Error(ShallowRepositoryFound), { code: 'SHALLOW_REPOSITORY' });
		}

		// Netlify and Vercel clone without the file contents.
		const platform = ['Netlify', 'Vercel'].find((name) => process.env[name.toUpperCase()]);
		if (platform) {
			logger.info(`${platform} deployment detected. Missing blobs will be fetched.`);
			await git.run(['fetch', '--refetch', '--no-filter']);
		}
	}

	return new Lunaria(config, git, logger);
}

/** Matches the same files as `glob()`, which also accepts folders and patterns with `!`. */
function createSourceMatcher({ include, exclude = [] }: File) {
	const isNegated = (pattern: string) => /^!(?!\()/.test(pattern);

	const excluded = [
		alwaysExcluded,
		...exclude.filter((pattern) => !isNegated(pattern)),
		...include.filter(isNegated).map((pattern) => pattern.slice(1)),
	].map((pattern) => pattern.replace(/\/$/, ''));

	return picomatch(
		include.filter((pattern) => !isNegated(pattern)),
		{ ignore: excluded.flatMap((pattern) => [pattern, `${pattern}/**`]) },
	);
}
