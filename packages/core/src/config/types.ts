import type {
	Dashboard,
	DashboardUserConfig,
	RendererConfig,
	RendererUserConfig,
} from '../dashboard/types.ts';
import type { LunariaIntegration } from '../integrations/types.ts';
import type { Dictionary, KeyPath } from '../status/types.ts';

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

export interface DictionaryFormat {
	name: string;
	/** The file extensions it reads, with the dot, like `'.po'`. */
	extensions: string[];
	parse: (contents: string, path: string) => Dictionary | Promise<Dictionary>;
	/**
	 * Writes edited texts back, as the whole file or only their entries. It runs in the browser, so
	 * it can only use what is in its own body.
	 */
	serialize?: (input: {
		path: string;
		contents: string | undefined;
		edits: { key: KeyPath; text: string }[];
	}) => { whole: boolean; text: string };
}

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
	dictionary: {
		formats: DictionaryFormat[];
	};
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
	dictionary?: {
		/** Formats besides JSON, YAML and JS or TS modules. One with their extension replaces it. */
		formats?: DictionaryFormat[];
	};
	/** @deprecated Nothing is cached between builds anymore, so this option does nothing. */
	cacheDir?: string;
	cloneDir?: string;
	dashboard?: DashboardUserConfig;
	renderer?: RendererUserConfig;
	outDir?: string;
}
