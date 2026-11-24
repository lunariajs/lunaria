import type { LunariaConfig } from '../../config/types.ts';
import type { Lunaria } from '../../index.ts';
import { diffSource } from '../../status/diff.ts';
import type { LunariaStatus } from '../../status/types.ts';
import type {
	DashboardOptions,
	DictionaryKey,
	DictionaryPage,
	FilePage,
	LocaleFile,
	LocalePage,
	LocaleSummary,
	OverviewPage,
} from '../types.ts';
import {
	collapsePath,
	filePagePath,
	groupByFolder,
	pageHref,
	rootLinks,
	topFolder,
} from './paths.ts';

const rtlScripts = ['Adlm', 'Arab', 'Hebr', 'Nkoo', 'Rohg', 'Syrc', 'Thaa'];

export async function readHistory(git: Lunaria['git'], status: LunariaStatus) {
	return Promise.all(
		status.map(async (entry) => {
			const commits = await git.getFileCommits(entry.source.path);
			// Shared by locales last updated at the same commit, since diffing a long file is slow.
			const sources = new Map<
				string,
				Promise<{ base: string; diff: ReturnType<typeof diffSource> } | undefined>
			>();

			return {
				added: commits.at(-1)?.date,
				localizations: Object.fromEntries(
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

							// Ignored commits ask nothing of the localization, so only tracked ones are worth
							// a diff.
							if (baseCommit && since.some(({ tracked }) => tracked)) {
								sources.set(
									baseCommit.hash,
									sources.get(baseCommit.hash) ??
										// A file is not in every commit of its history, like the one that removed it.
										git.getFileContentsAt(entry.source.path, baseCommit.hash).then(
											(base) => ({ base, diff: diffSource(base, entry.source.contents) }),
											() => undefined,
										),
								);
							}

							const compared = await sources.get(baseCommit?.hash ?? '');

							return [
								localization.lang,
								{
									since,
									base: compared?.base,
									diff: compared?.diff,
									lines: Math.max(compared?.diff.added ?? 0, compared?.diff.removed ?? 0),
								},
							] as const;
						}),
					),
				),
			};
		}),
	);
}

export async function readKeys(
	lunaria: Lunaria,
	status: LunariaStatus,
	history: Awaited<ReturnType<typeof readHistory>>,
) {
	return Promise.all(
		status.map(async (entry, index) => {
			if (entry.type !== 'dictionary') return undefined;

			const sourceKeys = await lunaria.getDictionaryKeys(entry.source.path, entry.source.contents);

			// Locales updated at the same commit share a base, so each is parsed once.
			const bases = new Map<string, Promise<Map<string, string>>>();

			return Object.fromEntries(
				await Promise.all(
					entry.localizations.map(async (localization) => {
						const base = history[index]?.localizations[localization.lang]?.base;

						const localizationKeys =
							localization.status === 'missing'
								? []
								: await lunaria.getDictionaryKeys(localization.path, localization.contents);
						const texts = new Map(
							localizationKeys.map(({ key, text }) => [JSON.stringify(key), text]),
						);

						if (base !== undefined && !bases.has(base)) {
							bases.set(
								base,
								lunaria
									.getDictionaryKeys(entry.source.path, base)
									// An earlier source isn't always a dictionary that still loads.
									.catch(() => [])
									.then(
										(keys) => new Map(keys.map(({ key, text }) => [JSON.stringify(key), text])),
									),
							);
						}

						const before = base === undefined ? undefined : await bases.get(base);

						// Core decides what is missing, because a key can also come from another locale.
						const missing = new Set(
							localization.status !== 'missing' && localization.type === 'dictionary'
								? localization.missingKeys.map((key) => JSON.stringify(key))
								: [],
						);

						const keys = sourceKeys.map(({ key, text: source, optional }): DictionaryKey => {
							const id = JSON.stringify(key);
							const text = texts.get(id);
							const earlier = before?.get(id);
							const previous =
								text !== undefined && earlier !== undefined && earlier !== source
									? earlier
									: undefined;

							const status: DictionaryKey['status'] =
								previous !== undefined
									? 'outdated'
									: text === undefined && optional
										? 'optional'
										: text === undefined && (localization.status === 'missing' || missing.has(id))
											? 'missing'
											: 'up-to-date';

							return { key, source, optional, text, previous, status };
						});

						// Frozen, as the pages share it.
						return [localization.lang, Object.freeze(keys)] as const;
					}),
				),
			);
		}),
	);
}

export function overviewData({
	config,
	status,
	keys,
	url,
}: {
	config: LunariaConfig;
	status: LunariaStatus;
	keys: Awaited<ReturnType<typeof readKeys>>;
	url?: string | undefined;
}): OverviewPage {
	const path = 'index.html';
	const { root, home } = rootLinks(path, url);

	// The lists are frozen, as the pages share them.
	return {
		type: 'overview',
		path,
		root,
		home,
		locales: Object.freeze(summarizeLocales(config, status, home)),
		recentChanges: Object.freeze(recentChanges(status)),
		dictionaryKeys: Object.assign(
			// No prototype, so a path like `constructor` finds no keys.
			Object.create(null),
			Object.fromEntries(
				status.flatMap((entry, index) => {
					const entryKeys = keys[index];

					return entryKeys ? [[entry.source.path, entryKeys]] : [];
				}),
			),
		),
	};
}

export function localeData({
	status,
	history,
	keys,
	options,
	locale,
	url,
}: {
	status: LunariaStatus;
	history: Awaited<ReturnType<typeof readHistory>>;
	keys: Awaited<ReturnType<typeof readKeys>>;
	options: DashboardOptions;
	locale: LocaleSummary;
	url?: string | undefined;
}) {
	const { lang } = locale;
	const path = `${lang}/index.html`;
	const { root, home } = rootLinks(path, url);

	const localeFiles = status.flatMap((entry, index) => {
		const localization = entry.localizations.find((localization) => localization.lang === lang);
		if (!localization) return [];

		const entryHistory = history[index];
		const entryKeys = keys[index]?.[lang];
		const changes = entryHistory?.localizations[lang];
		const path = collapsePath(
			entry.type === 'dictionary' ? localization.path : entry.source.path,
			options.basesToHide,
		);

		const file: LocaleFile = {
			entry,
			localization,
			path,
			folder: topFolder(path),
			href: pageHref(filePagePath(lang, entry.source.path), home),
			sourceChanges: changes?.since.filter(({ tracked }) => tracked).length ?? 0,
			changedLines: changes?.lines ?? 0,
			sourceAdded: entryHistory?.added,
			outdatedKeys: entryKeys?.filter(({ status }) => status === 'outdated').length ?? 0,
		};

		return [{ file, changes, keys: entryKeys }];
	});

	const orderedFiles = groupByFolder(localeFiles, ({ file }) => file.folder).flatMap(
		([, inFolder]) => inFolder,
	);

	const filePages = orderedFiles.map(
		({ file, changes, keys: fileKeys }, index): FilePage | DictionaryPage => {
			const path = filePagePath(lang, file.entry.source.path);
			const page = {
				path,
				...rootLinks(path, url),
				locale,
				file,
				previous: orderedFiles[index - 1]?.file,
				next: orderedFiles[index + 1]?.file,
			};

			if (fileKeys) return { type: 'dictionary', ...page, keys: fileKeys };

			return {
				type: 'file',
				...page,
				diff: file.localization.status === 'outdated' ? changes?.diff : undefined,
			};
		},
	);

	const files = orderedFiles.map(({ file }) => file);
	const universal = files.filter(({ entry }) => entry.type === 'universal');
	const quickUpdates = universal
		.filter(
			({ localization, sourceChanges }) => localization.status === 'outdated' && sourceChanges > 0,
		)
		.sort((a, b) => a.changedLines - b.changedLines)
		.slice(0, 2);
	const shortMissing = universal
		.filter(({ localization }) => localization.status === 'missing')
		.sort((a, b) => a.entry.source.contents.length - b.entry.source.contents.length);

	const page: LocalePage = {
		type: 'locale',
		path,
		root,
		home,
		locale,
		files: Object.freeze(files),
		starters: Object.freeze([...quickUpdates, ...shortMissing].slice(0, 4)),
	};

	return { page, filePages };
}

/** Returns each locale with how many of its files are up to date, outdated and missing. */
export function summarizeLocales(config: LunariaConfig, status: LunariaStatus, home = './') {
	return config.locales.map(({ lang, label }) => {
		const localizations = status.flatMap(
			(entry) => entry.localizations.find((localization) => localization.lang === lang) ?? [],
		);
		const upToDate = localizations.filter(({ status }) => status === 'up-to-date').length;
		const outdated = localizations.filter(({ status }) => status === 'outdated').length;

		return {
			lang,
			label,
			dir: textDirection(lang),
			counts: {
				upToDate,
				outdated,
				missing: status.length - upToDate - outdated,
				total: status.length,
			},
			lastUpdated: localizations
				.flatMap((localization) =>
					localization.status === 'missing' ? [] : localization.git.latestTrackedCommit.date,
				)
				.sort((a, b) => b.getTime() - a.getTime())[0],
			href: pageHref(`${lang}/index.html`, home),
		};
	});
}

export function recentChanges(status: LunariaStatus) {
	return status
		.map((entry) => ({
			entry,
			outdatedIn: entry.localizations
				.filter((localization) => localization.status === 'outdated')
				.map((localization) => localization.lang)
				.sort(),
		}))
		.sort(
			(a, b) =>
				b.entry.source.git.latestTrackedCommit.date.getTime() -
				a.entry.source.git.latestTrackedCommit.date.getTime(),
		)
		.slice(0, 5);
}

export function textDirection(lang: string): 'ltr' | 'rtl' {
	try {
		const { script = '' } = new Intl.Locale(lang.replaceAll('_', '-')).maximize();

		return rtlScripts.includes(script) ? 'rtl' : 'ltr';
	} catch {
		// Invalid language tag.
		return 'ltr';
	}
}
