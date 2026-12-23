import type { z } from 'zod';
import type { LunariaConfig } from '../config/types.ts';
import type { Texts } from '../i18n/index.ts';
import type { Lunaria } from '../index.ts';
import type {
	LunariaStatus,
	SourceChanges,
	StatusEntry,
	StatusLocalizationEntry,
} from '../status/types.ts';
import type { HtmlContent, RawHtml } from './html.ts';
import type { DashboardOptionsSchema } from './schema.ts';

export type DashboardOptions = z.output<typeof DashboardOptionsSchema>;

// Lists the `ui` texts, so that editors suggest them.
export type DashboardUserOptions = Omit<z.input<typeof DashboardOptionsSchema>, 'ui'> & {
	ui?: { lang?: string; dir?: 'ltr' | 'rtl' } & {
		[Key in keyof Texts]?: Texts[Key] extends string
			? string
			: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
	};
};

export interface LocaleSummary {
	lang: string;
	label: string;
	dir: 'ltr' | 'rtl';
	/** Of files, or of keys when every file is a dictionary. */
	counts: { upToDate: number; outdated: number; missing: number; total: number };
	lastUpdated: Date | undefined;
	/** From the root of the dashboard. When a dictionary is the only file, it's the file's page. */
	href: string;
}

export interface RecentChange {
	entry: StatusEntry;
	/** In alphabetical order. */
	outdatedIn: string[];
}

export interface DictionaryKey {
	key: string[];
	source: string;
	optional: boolean;
	text: string | undefined;
	/** The source text when the locale was last updated, if it changed since. */
	previous: string | undefined;
	status: 'up-to-date' | 'outdated' | 'missing' | 'optional';
}

export interface LocaleFile {
	entry: StatusEntry;
	localization: StatusLocalizationEntry;
	/** Without `basesToHide`. The localization's for a dictionary, and the source's otherwise. */
	path: string;
	/** The first folder of `path`, or `.` for a file outside of any. */
	folder: string;
	/** From the root of the dashboard. */
	href: string;
	/** Tracked commits to the source since the localization was last updated. */
	sourceChanges: number;
	/** Lines those commits added or removed. */
	changedLines: number;
	sourceAdded: Date | undefined;
	/** Keys whose source text changed since the localization was last updated. */
	outdatedKeys: number;
	/** Of a dictionary, without its optional keys. */
	keyCounts: LocaleSummary['counts'] | undefined;
}

interface PageBase {
	/** From the root of the dashboard, like `ja/index.html`. */
	path: string;
	/** The start of every link, like `../`. Empty on the overview of a dashboard without a URL. */
	root: string;
	/** The link to the overview. */
	home: string;
}

export interface OverviewPage extends PageBase {
	type: 'overview';
	locales: readonly LocaleSummary[];
	recentChanges: readonly RecentChange[];
	/** By the path of each source, then by locale. */
	dictionaryKeys: Record<string, Record<string, readonly DictionaryKey[]>>;
}

export interface LocalePage extends PageBase {
	type: 'locale';
	locale: LocaleSummary;
	files: readonly LocaleFile[];
	/** Quick updates first, then short files nobody started and dictionaries with few keys left. */
	starters: readonly LocaleFile[];
}

interface LocaleFilePage extends PageBase {
	locale: LocaleSummary;
	file: LocaleFile;
	previous: LocaleFile | undefined;
	next: LocaleFile | undefined;
}

export interface FilePage extends LocaleFilePage {
	type: 'file';
	diff: SourceChanges['diff'];
}

export interface DictionaryPage extends LocaleFilePage {
	type: 'dictionary';
	keys: readonly DictionaryKey[];
	/** The texts the localization has and its source doesn't. */
	extraTexts: readonly { key: string[]; text: string }[];
}

export type DashboardPage = OverviewPage | LocalePage | FilePage | DictionaryPage;

/** What every slot and override of the dashboard receives. */
export interface DashboardContext<Page extends DashboardPage = DashboardPage> {
	config: LunariaConfig;
	status: Readonly<LunariaStatus>;
	page: Page;
	links: ReturnType<Lunaria['gitHostingLinks']>;
}

export interface PartContext<Page extends DashboardPage = DashboardPage>
	extends DashboardContext<Page> {
	options: DashboardOptions;
	now: Date;
	hosting: 'GitHub' | 'GitLab';
}

export type DashboardSlot<Page extends DashboardPage = DashboardPage> = (
	context: DashboardContext<Page>,
) => HtmlContent;

export type DashboardOverride<Page extends DashboardPage = DashboardPage> = (
	context: DashboardContext<Page> & {
		/** The part as the dashboard builds it, to wrap or fall back on. */
		defaultContent: RawHtml;
	},
) => HtmlContent;

export interface DashboardSlots {
	/** At the end of `<head>`. */
	head?: DashboardSlot;
	/** Between the header and the page. */
	banner?: DashboardSlot;
	/** In the header, before the link to the repository. */
	headerEnd?: DashboardSlot;
	beforeTitle?: DashboardSlot;
	afterTitle?: DashboardSlot;
	/** At the end of the page. */
	afterContent?: DashboardSlot;
}

export interface DashboardOverrides {
	/** The title, description and icons in `<head>`. */
	meta?: DashboardOverride;
	header?: DashboardOverride;
	themeSelect?: DashboardOverride;
	breadcrumbs?: DashboardOverride;
	/** The heading of the page and the summary under it. */
	pageTitle?: DashboardOverride;
	footer?: DashboardOverride;
	locales?: DashboardOverride<OverviewPage>;
	recentChanges?: DashboardOverride<OverviewPage>;
	/** The grid of every file and locale, on the one-page layout. */
	matrix?: DashboardOverride<OverviewPage>;
	starters?: DashboardOverride<LocalePage>;
	files?: DashboardOverride<LocalePage>;
	/** The source and the localization side by side, with the bar below them. */
	editor?: DashboardOverride<FilePage>;
	/** The keys of a dictionary and their texts, with the bar below them. */
	keys?: DashboardOverride<DictionaryPage>;
	pagination?: DashboardOverride<FilePage | DictionaryPage>;
}
