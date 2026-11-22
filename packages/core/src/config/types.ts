import type {
	Dashboard,
	DashboardUserConfig,
	RendererConfig,
	RendererUserConfig,
} from '../dashboard/types.ts';
import type { LunariaIntegration } from '../integrations/types.ts';

export type Pattern = string | { source: string; locales: string };

type BaseFile = {
	include: [string, ...string[]];
	exclude?: string[];
	pattern: Pattern;
};

export type UniversalFileEntry = 'universal';
export type DictionaryFileEntry = 'dictionary';
export type EntryFileType = UniversalFileEntry | DictionaryFileEntry;

export type Merge = Record<string, [string, ...string[]]>;
export type OptionalKeys = { [k: string]: boolean | OptionalKeys };

export type File =
	| (BaseFile & { type: UniversalFileEntry })
	| (BaseFile & {
			type: DictionaryFileEntry;
			merge?: Merge;
			optionalKeys?: OptionalKeys;
	  });

export type GitHostingOptions = 'github' | 'gitlab';

export type Locale = {
	label: string;
	lang: string;
	parameters?: Record<string, string>;
};

export interface LunariaConfig {
	repository: {
		name: string;
		branch: string;
		rootDir: string;
		hosting: GitHostingOptions;
	};
	sourceLocale: Locale;
	locales: [Locale, ...Locale[]];
	files: [File, ...File[]];
	tracking: {
		ignoredKeywords: string[];
		localizableProperty?: string;
	};
	external: boolean;
	integrations: LunariaIntegration[];
	/** @deprecated Nothing is cached between builds anymore, so this option does nothing. */
	cacheDir: string;
	cloneDir: string;
	dashboard: Dashboard;
	renderer: RendererConfig;
	outDir: string;
}

export interface LunariaUserConfig {
	repository: {
		name: string;
		branch?: string;
		rootDir?: string;
		hosting?: GitHostingOptions;
	};
	sourceLocale?: Locale;
	locales?: [Locale, ...Locale[]];
	files?: [File, ...File[]];
	tracking?: {
		ignoredKeywords?: string[];
		localizableProperty?: string;
	};
	external?: boolean;
	integrations?: LunariaIntegration[];
	/** @deprecated Nothing is cached between builds anymore, so this option does nothing. */
	cacheDir?: string;
	cloneDir?: string;
	dashboard?: DashboardUserConfig;
	renderer?: RendererUserConfig;
	outDir?: string;
}
