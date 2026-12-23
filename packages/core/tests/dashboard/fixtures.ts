import type { LunariaConfig } from '../../src/config/types.ts';
import { pageParts } from '../../src/dashboard/components/layout.tsx';
import {
	localeData,
	overviewData,
	type readHistory,
	type readKeys,
	summarizeLocales,
} from '../../src/dashboard/data/pages.ts';
import { DashboardOptionsSchema } from '../../src/dashboard/schema.ts';
import type {
	DashboardOptions,
	DictionaryKey,
	DictionaryPage,
	LocaleSummary,
	PartContext,
} from '../../src/dashboard/types.ts';
import type {
	LunariaStatus,
	StatusEntry,
	StatusLocalizationEntry,
} from '../../src/status/types.ts';
import { createGitHostingLinks } from '../../src/utils/utils.ts';

export function makeConfig(partial: Partial<LunariaConfig> = {}): LunariaConfig {
	return {
		repository: { name: 'lunariajs/lunaria', branch: 'main', rootDir: '.', hosting: 'github' },
		sourceLocale: { label: 'English', lang: 'en' },
		locales: [
			{ label: 'Spanish', lang: 'es' },
			{ label: 'Japanese', lang: 'ja' },
		],
		files: [
			{
				include: ['src/content/en/**/*.mdx'],
				exclude: ['node_modules'],
				pattern: 'src/content/@lang/@path',
				type: 'universal',
			},
		],
		tracking: { ignoredKeywords: ['lunaria-ignore', 'fix typo'] },
		external: false,
		integrations: [],
		dictionary: { formats: [] },
		cloneDir: './node_modules/.cache/lunaria/history',
		dashboard: DashboardOptionsSchema.parse({}),
		outDir: './dist/lunaria',
		...partial,
	};
}

export const links = {
	source: (path: string) => `https://example.com/blob/${path}`,
	edit: (path: string) => `https://example.com/edit/${path}`,
	create: (path: string) => `https://example.com/new?filename=${path}`,
	history: (path: string, since?: string) => `https://example.com/commits/${path}?since=${since}`,
} as PartContext['links'];

export function makeEntry({
	path,
	type = 'universal',
	date = '2026-01-01',
	message = 'Update the source',
	localizations,
}: {
	path: string;
	type?: 'universal' | 'dictionary';
	date?: string;
	message?: string;
	localizations: Record<
		string,
		| StatusLocalizationEntry['status']
		| {
				status: StatusLocalizationEntry['status'];
				date?: string;
				missingKeys?: string[][];
				outdatedKeys?: string[][];
		  }
	>;
}) {
	const commit = (commitDate: string, commitMessage: string) => ({
		author: { name: 'Luna', email: 'luna@example.com' },
		message: commitMessage,
		body: '',
		date: new Date(`${commitDate}T00:00:00Z`),
		hash: `${commitDate}-${commitMessage}`,
		refs: '',
	});

	return {
		include: ['src/content/en/**/*'],
		pattern: 'src/content/@lang/@path',
		type,
		source: {
			path,
			lang: 'en',
			git: { latestCommit: commit(date, message), latestTrackedCommit: commit(date, message) },
			contents: '',
		},
		localizations: Object.entries(localizations).map(([lang, value]) => {
			const localization = typeof value === 'string' ? { status: value } : value;
			const localizedPath = path.replace('/en/', `/${lang}/`);

			if (localization.status === 'missing') {
				return { lang, path: localizedPath, status: localization.status };
			}

			const localizationCommit = commit(localization.date ?? date, 'Update the localization');

			return {
				lang,
				path: localizedPath,
				status: localization.status,
				type,
				git: { latestCommit: localizationCommit, latestTrackedCommit: localizationCommit },
				contents: '',
				...(type === 'dictionary' && {
					missingKeys: localization.missingKeys ?? [],
					outdatedKeys: localization.outdatedKeys ?? [],
				}),
			};
		}),
	} as StatusEntry;
}

export function makeKeys(statuses: DictionaryKey['status'][]) {
	const keys = statuses.map(
		(status, index): DictionaryKey => ({
			key: [`key${index}`],
			source: `Key ${index}`,
			optional: status === 'optional',
			text: undefined,
			previous: undefined,
			status,
		}),
	);

	return { keys, extraTexts: [] };
}

/** A page's content parts as the dashboard builds them, without overrides. */
function renderParts(context: Omit<PartContext, 'hosting'>) {
	return pageParts({
		...context,
		hosting: context.config.repository.hosting === 'gitlab' ? 'GitLab' : 'GitHub',
	})
		.map(([, render]) => String(render()))
		.join('\n');
}

export function overviewPage({
	config,
	status,
	keys = [],
	options,
	now,
	sourceUrl,
}: {
	config: LunariaConfig;
	status: LunariaStatus;
	keys?: Awaited<ReturnType<typeof readKeys>>;
	options: DashboardOptions;
	now: Date;
	sourceUrl: (path: string) => string;
}) {
	return renderParts({
		config,
		status,
		options,
		now,
		links: { ...createGitHostingLinks(config.repository), source: sourceUrl },
		page: overviewData({ config, status, keys }),
	});
}

export function localePage({
	config,
	status,
	history,
	keys,
	options,
	lang,
}: {
	config: LunariaConfig;
	status: LunariaStatus;
	history: Awaited<ReturnType<typeof readHistory>>;
	keys: Awaited<ReturnType<typeof readKeys>>;
	options: DashboardOptions;
	lang: string;
}) {
	const locale = summarizeLocales(config, status, keys).find((locale) => locale.lang === lang);
	if (!locale) throw new Error(`The locale \`${lang}\` is not in the configuration.`);

	return renderParts({
		config,
		status,
		options,
		now: new Date(0),
		links,
		page: localeData({ status, history, keys, options, locale }).page,
	});
}

export function filePage({
	config,
	entry,
	status = [entry],
	history,
	keys,
	extraTexts = [],
	options,
	locale,
	links,
}: {
	config: LunariaConfig;
	entry: StatusEntry;
	/** Every tracked file, for a page that tells how many there are. */
	status?: LunariaStatus;
	history?: Awaited<ReturnType<typeof readHistory>>[number];
	keys?: readonly DictionaryKey[];
	extraTexts?: DictionaryPage['extraTexts'];
	options: DashboardOptions;
	locale: Pick<LocaleSummary, 'lang' | 'label' | 'dir'>;
	links: PartContext['links'];
}) {
	const [page] = localeData({
		status: [entry],
		history: history ? [history] : [],
		keys: [keys && { [locale.lang]: { keys, extraTexts } }],
		options,
		locale: locale as LocaleSummary,
	}).filePages;
	if (!page) throw new Error(`\`${entry.source.path}\` is not tracked in \`${locale.lang}\`.`);

	return renderParts({ config, status, options, now: new Date(0), links, page });
}
