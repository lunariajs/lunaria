import type { LunariaConfig } from '../../config/types.ts';
import type { Lunaria } from '../../index.ts';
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

export async function readHistory(lunaria: Lunaria, status: LunariaStatus) {
	return Promise.all(
		status.map(async (entry) => ({
			added: (await lunaria.git.getFileCommits(entry.source.path)).at(-1)?.date,
			changes: await lunaria.getSourceChanges(entry),
		})),
	);
}

export async function readKeys(lunaria: Lunaria, status: LunariaStatus) {
	return Promise.all(
		status.map(async (entry) => {
			if (entry.type !== 'dictionary') return undefined;

			const sourceKeys = await lunaria.getDictionaryKeys(entry.source.path, entry.source.contents);
			const keyChanges = lunaria.getKeyChanges(entry);

			return Object.fromEntries(
				await Promise.all(
					entry.localizations.map(async (localization) => {
						const localizationKeys =
							localization.status === 'missing'
								? []
								: await lunaria.getDictionaryKeys(localization.path, localization.contents);
						const texts = new Map(
							localizationKeys.map(({ key, text }) => [JSON.stringify(key), text]),
						);

						// A key's text can also come from another locale, so we don't check `texts` for these.
						const isDictionary =
							localization.status !== 'missing' && localization.type === 'dictionary';
						const missing = new Set(
							isDictionary ? localization.missingKeys.map((key) => JSON.stringify(key)) : [],
						);
						const outdated = new Set(
							isDictionary ? localization.outdatedKeys.map((key) => JSON.stringify(key)) : [],
						);

						const keys = sourceKeys.map(({ key, text: source, optional }): DictionaryKey => {
							const id = JSON.stringify(key);
							const text = texts.get(id);
							const previous = outdated.has(id) ? keyChanges?.get(id)?.previous : undefined;

							let status: DictionaryKey['status'] = 'up-to-date';
							if (outdated.has(id)) status = 'outdated';
							else if (text === undefined && optional) status = 'optional';
							else if (
								text === undefined &&
								(localization.status === 'missing' || missing.has(id))
							) {
								status = 'missing';
							}

							return { key, source, optional, text, previous, status };
						});

						// So that writing the file again keeps them.
						const sourceIds = new Set(sourceKeys.map(({ key }) => JSON.stringify(key)));
						const extraTexts = localizationKeys
							.filter(({ key }) => !sourceIds.has(JSON.stringify(key)))
							.map(({ key, text }) => ({ key, text }));

						// Frozen, since every page shares them.
						return [
							localization.lang,
							{ keys: Object.freeze(keys), extraTexts: Object.freeze(extraTexts) },
						] as const;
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
	// No prototype, so a path like `constructor` finds no keys.
	const dictionaryKeys: OverviewPage['dictionaryKeys'] = Object.create(null);

	for (const [index, entry] of status.entries()) {
		const entryKeys = keys[index];
		if (!entryKeys) continue;

		dictionaryKeys[entry.source.path] = Object.fromEntries(
			Object.entries(entryKeys).map(([lang, { keys }]) => [lang, keys]),
		);
	}

	const path = 'index.html';
	const { root, home } = rootLinks(path, url);

	return {
		type: 'overview',
		path,
		root,
		home,
		locales: Object.freeze(summarizeLocales(config, status, keys, home)),
		recentChanges: Object.freeze(recentChanges(status)),
		dictionaryKeys,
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
		const changes = entryHistory?.changes[lang];
		const entryKeys = keys[index]?.[lang];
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
			sourceChanges: changes?.commits.filter(({ tracked }) => tracked).length ?? 0,
			changedLines: Math.max(changes?.diff?.added ?? 0, changes?.diff?.removed ?? 0),
			sourceAdded: entryHistory?.added,
			outdatedKeys: entryKeys?.keys.filter(({ status }) => status === 'outdated').length ?? 0,
			keyCounts: entryKeys && countKeys(entryKeys.keys),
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

			if (fileKeys) return { type: 'dictionary', ...page, ...fileKeys };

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

	const keysLeft = ({ keyCounts }: LocaleFile) =>
		keyCounts ? keyCounts.total - keyCounts.upToDate : 0;
	const dictionaries = files
		.filter((file) => keysLeft(file) > 0)
		.sort((a, b) => keysLeft(a) - keysLeft(b));

	const page: LocalePage = {
		type: 'locale',
		path,
		root,
		home,
		locale,
		files: Object.freeze(files),
		starters: Object.freeze([...quickUpdates, ...shortMissing, ...dictionaries].slice(0, 4)),
	};

	return { page, filePages };
}

export function summarizeLocales(
	config: LunariaConfig,
	status: LunariaStatus,
	keys: Awaited<ReturnType<typeof readKeys>>,
	home = './',
) {
	const [file] = status;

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
			counts: isCountedByKey(status)
				? countKeys(keys.flatMap((entryKeys) => entryKeys?.[lang]?.keys ?? []))
				: {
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
			// The list of files would only be in the way of a single dictionary.
			href: pageHref(
				status.length === 1 && file?.type === 'dictionary'
					? filePagePath(lang, file.source.path)
					: `${lang}/index.html`,
				home,
			),
		};
	});
}

/** Files say little about the progress when all of them are dictionaries. */
export function isCountedByKey(status: Readonly<LunariaStatus>) {
	return status.length > 0 && status.every(({ type }) => type === 'dictionary');
}

/** Leaves out the optional keys. */
export function countKeys(keys: readonly DictionaryKey[]) {
	const required = keys.filter(({ optional }) => !optional);

	return {
		upToDate: required.filter(({ status }) => status === 'up-to-date').length,
		outdated: required.filter(({ status }) => status === 'outdated').length,
		missing: required.filter(({ status }) => status === 'missing').length,
		total: required.length,
	};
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
