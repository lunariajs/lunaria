import type { z } from 'zod';
import type { LunariaConfig } from '../config/types.ts';
import type { SourceChanges } from '../git/types.ts';
import type { Texts } from '../i18n/index.ts';
import type { Lunaria } from '../index.ts';
import type { LunariaStatus, StatusEntry, StatusLocalizationEntry } from '../status/types.ts';
import type { HtmlContent, RawHtml } from './html.ts';
import type { DashboardOptionsSchema } from './schema.ts';

export type DashboardOptions = z.output<typeof DashboardOptionsSchema>;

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
	counts: { upToDate: number; outdated: number; missing: number; total: number };
	lastUpdated: Date | undefined;
	href: string;
}

export interface RecentChange {
	entry: StatusEntry;
	outdatedIn: string[];
}

export interface DictionaryKey {
	key: string[];
	source: string;
	optional: boolean;
	text: string | undefined;
	previous: string | undefined;
	status: 'up-to-date' | 'outdated' | 'missing' | 'optional';
}

export interface LocaleFile {
	entry: StatusEntry;
	localization: StatusLocalizationEntry;
	path: string;
	folder: string;
	href: string;
	sourceChanges: number;
	changedLines: number;
	sourceAdded: Date | undefined;
	outdatedKeys: number;
	keyCounts: LocaleSummary['counts'] | undefined;
}

interface PageBase {
	path: string;
	root: string;
	home: string;
}

export interface OverviewPage extends PageBase {
	type: 'overview';
	locales: readonly LocaleSummary[];
	recentChanges: readonly RecentChange[];
	dictionaryKeys: Record<string, Record<string, readonly DictionaryKey[]>>;
}

export interface LocalePage extends PageBase {
	type: 'locale';
	locale: LocaleSummary;
	files: readonly LocaleFile[];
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
	extraTexts: readonly { key: string[]; text: string }[];
}

export type DashboardPage = OverviewPage | LocalePage | FilePage | DictionaryPage;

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
		defaultContent: RawHtml;
	},
) => HtmlContent;

export interface DashboardSlots {
	head?: DashboardSlot;
	banner?: DashboardSlot;
	headerEnd?: DashboardSlot;
	beforeTitle?: DashboardSlot;
	afterTitle?: DashboardSlot;
	afterContent?: DashboardSlot;
}

export interface DashboardOverrides {
	meta?: DashboardOverride;
	header?: DashboardOverride;
	themeSelect?: DashboardOverride;
	breadcrumbs?: DashboardOverride;
	pageTitle?: DashboardOverride;
	footer?: DashboardOverride;
	locales?: DashboardOverride<OverviewPage>;
	recentChanges?: DashboardOverride<OverviewPage>;
	matrix?: DashboardOverride<OverviewPage>;
	starters?: DashboardOverride<LocalePage>;
	files?: DashboardOverride<LocalePage>;
	editor?: DashboardOverride<FilePage>;
	keys?: DashboardOverride<DictionaryPage>;
	pagination?: DashboardOverride<FilePage | DictionaryPage>;
}
