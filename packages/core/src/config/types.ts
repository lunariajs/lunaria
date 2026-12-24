import type { DashboardOptions, DashboardUserOptions } from '../dashboard/types.ts';
import type { DictionaryFormat } from '../dictionaries/types.ts';
import type { LunariaIntegration } from '../integrations/types.ts';

export type Pattern = string | { source: string; locales: string };

type BaseFile = {
	include: string[];
	exclude?: string[];
	pattern: Pattern;
};

export type OptionalKeys = { [k: string]: boolean | OptionalKeys };

export type File =
	| (BaseFile & { type: 'universal' })
	| (BaseFile & {
			type: 'dictionary';
			/** For each `lang`, the locales whose keys also count for it, like `{ 'es-419': ['es'] }`. */
			merge?: Record<string, string[]>;
			optionalKeys?: OptionalKeys;
	  });

export type GitHostingOptions = 'github' | 'gitlab';

export type Locale = {
	label: string;
	lang: string;
	parameters?: Record<string, string>;
};

/** A locale, or only its `lang`. The `label` defaults to the name of its language. */
export type UserLocale = string | (Omit<Locale, 'label'> & { label?: string });

export interface LunariaConfig {
	repository: {
		name: string;
		branch: string;
		rootDir: string;
		hosting: GitHostingOptions;
	};
	sourceLocale: Locale;
	locales: Locale[];
	files: File[];
	tracking: {
		ignoredKeywords: string[];
		localizableProperty?: string;
	};
	external: boolean;
	integrations: LunariaIntegration[];
	dictionary: {
		formats: DictionaryFormat[];
	};
	cloneDir: string;
	dashboard: DashboardOptions | false;
	outDir: string;
}

export interface LunariaUserConfig {
	repository: {
		name: string;
		branch?: string;
		rootDir?: string;
		hosting?: GitHostingOptions;
	};
	sourceLocale?: UserLocale;
	locales?: UserLocale[];
	files?: File[];
	tracking?: {
		/** Commits with any of these in their title are ignored, besides `lunaria-ignore`. */
		ignoredKeywords?: string[];
		localizableProperty?: string;
	};
	external?: boolean;
	integrations?: LunariaIntegration[];
	dictionary?: {
		/** Formats besides JSON, YAML and JS or TS modules. One with their extension replaces it. */
		formats?: DictionaryFormat[];
	};
	cloneDir?: string;
	dashboard?: DashboardUserOptions | false;
	outDir?: string;
}
