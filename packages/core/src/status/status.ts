import { join } from 'node:path';
import type { LunariaConfig } from '../config/types.ts';
import {
	findMissingKeys,
	getDictionaryKeys,
	mergeBaseDictionaries,
	readDictionary,
	valueAt,
} from '../dictionaries/dictionaries.ts';
import { findKeyChanges, findOutdatedKeys, type KeyChange } from '../dictionaries/keys.ts';
import type { Dictionary, KeyPath } from '../dictionaries/types.ts';
import { FileNotFound, FilesEntryNotFound } from '../errors/errors.ts';
import { findLatestTrackedCommit } from '../git/git.ts';
import type { Lunaria } from '../index.ts';
import type { LunariaLogger } from '../logger/types.ts';
import { readTextFile } from '../utils/utils.ts';
import type { StatusEntry, StatusLocalizationEntry } from './types.ts';

export async function readFileStatus(lunaria: Lunaria, logger: LunariaLogger, path: string) {
	const entry = lunaria.findFilesEntry(path);
	if (!entry) {
		logger.debug(FilesEntryNotFound(path));
		return undefined;
	}

	const { sourceLocale, locales, dictionary } = lunaria.config;
	const { isSourcePath, toPath } = lunaria.getPathResolver(entry.pattern);
	const sourcePath = isSourcePath(path) ? path : toPath(path, sourceLocale.lang);
	const source = await readFile(lunaria, logger, sourcePath, sourceLocale.lang);
	if (!source) return undefined;

	const sourceDictionary =
		entry.type === 'dictionary'
			? await readDictionary(fsPath(lunaria, sourcePath), source.contents, dictionary.formats)
			: undefined;
	const bases = new Map<string, Promise<{ path: string; fileDictionary: Dictionary }>>();
	const sourceKeys = sourceDictionary ? getDictionaryKeys(sourceDictionary) : [];

	// Many locales can share the same base.
	let keyChanges: Promise<Map<string, KeyChange>> | undefined;
	const outdatedInFile = new Map<string, Promise<Set<string>>>();

	// No Git process should outlive an error.
	const results = await Promise.allSettled(
		locales.map(async ({ lang }): Promise<StatusLocalizationEntry> => {
			const localePath = toPath(sourcePath, lang);
			const localization = await readFile(lunaria, logger, localePath, lang);
			if (!localization) return { lang, path: localePath, status: 'missing' };

			if (entry.type !== 'dictionary' || !sourceDictionary) {
				const isOutdated = lunaria.git.isLaterCommit(
					source.git.latestTrackedCommit,
					localization.git.latestTrackedCommit,
				);

				return {
					...localization,
					status: isOutdated ? 'outdated' : 'up-to-date',
					type: 'universal',
				};
			}

			const baseFiles = await Promise.all(
				(entry.merge?.[lang] ?? []).map((baseLang) => {
					const path = toPath(sourcePath, baseLang);
					const baseFsPath = fsPath(lunaria, path);
					const base =
						bases.get(baseLang) ??
						readContents(lunaria, path).then(async (contents) => {
							if (contents === undefined) throw new Error(FileNotFound(path));

							return {
								path,
								fileDictionary: await readDictionary(baseFsPath, contents, dictionary.formats),
							};
						});

					bases.set(baseLang, base);
					return base;
				}),
			);

			const localeDictionary = await readDictionary(
				fsPath(lunaria, localePath),
				localization.contents,
				dictionary.formats,
			);

			const missingKeys = findMissingKeys(
				entry.optionalKeys,
				sourceDictionary,
				mergeBaseDictionaries(
					localeDictionary,
					baseFiles.map(({ fileDictionary }) => fileDictionary),
				),
			);

			// The text can come from a base dictionary.
			const files = [{ path: localePath, fileDictionary: localeDictionary }, ...baseFiles];

			// In gettext, the source text is the key, so a change creates a new key.
			keyChanges ??= sourceKeys.some(({ key, text }) => key.at(-1) !== text)
				? findKeyChanges(
						lunaria.git,
						lunaria.config,
						sourcePath,
						sourceKeys.map(({ key }) => key),
					)
				: Promise.resolve(new Map());
			const outdatedKeys: KeyPath[] = [];

			for (const { key } of sourceKeys) {
				const file = files.find(
					({ fileDictionary }) => typeof valueAt(fileDictionary, key) === 'string',
				);
				if (!file) continue;

				const outdated =
					outdatedInFile.get(file.path) ??
					findOutdatedKeys(lunaria.git, lunaria.config, file.path, await keyChanges);
				outdatedInFile.set(file.path, outdated);

				if ((await outdated).has(JSON.stringify(key))) outdatedKeys.push(key);
			}

			return {
				...localization,
				status: outdatedKeys.length > 0 || missingKeys.length > 0 ? 'outdated' : 'up-to-date',
				type: 'dictionary',
				missingKeys,
				outdatedKeys,
			};
		}),
	);

	const localizations = results.map((result) => {
		if (result.status === 'rejected') throw result.reason;
		return result.value;
	});

	const status: StatusEntry = { ...entry, source, localizations };

	return { status, keyChanges: await keyChanges };
}

async function readFile(lunaria: Lunaria, logger: LunariaLogger, path: string, lang: string) {
	const isSource = lang === lunaria.config.sourceLocale.lang;
	const contents = await readContents(lunaria, path);

	if (contents === undefined) {
		if (isSource) logger.debug(FileNotFound(path));
		return undefined;
	}

	// Only source files need to be localizable.
	if (isSource && !isLocalizable(lunaria.config, path, contents)) {
		logger.debug(
			`The file \`${path}\` is being tracked but is not localizable. The frontmatter property \`${lunaria.config.tracking.localizableProperty}\` needs to be \`true\` to get a status for this file.`,
		);
		return undefined;
	}

	const commits = await lunaria.git.getFileCommits(path);
	const [latestCommit] = commits;

	if (!latestCommit) {
		logger.warn(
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
			// Uses the latest commit if all are ignored.
			latestTrackedCommit:
				findLatestTrackedCommit(lunaria.config.tracking, path, commits) ?? latestCommit,
		},
	};
}

/** Returns `undefined` if the file doesn't exist. */
function readContents(lunaria: Lunaria, path: string): Promise<string | undefined> {
	const { git } = lunaria;
	if (git.commit) return git.getFileContentsAt(path, git.commit).catch(() => undefined);

	return readTextFile(fsPath(lunaria, path)).catch((error: NodeJS.ErrnoException) => {
		if (error.code === 'ENOENT') return undefined;
		throw error;
	});
}

function isLocalizable({ tracking }: LunariaConfig, path: string, contents: string) {
	const { localizableProperty } = tracking;
	if (!localizableProperty || !/\.(md|markdown|mdx|mdoc)$/.test(path)) return true;

	const [, frontmatter = ''] = /^---\r?\n([\s\S]*?)\r?\n---/.exec(contents) ?? [];

	return frontmatter
		.split(/\r?\n/)
		.some(
			(line) =>
				line.startsWith(`${localizableProperty}:`) &&
				/^\s*true\s*(#.*)?$/.test(line.slice(localizableProperty.length + 1)),
		);
}

export function fsPath({ config, git }: Lunaria, path: string) {
	return config.external ? join(git.cwd, path) : path;
}
