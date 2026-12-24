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
			merge?: Record<string, string[]>;
			optionalKeys?: OptionalKeys;
	  });

export type GitHostingOptions = 'github' | 'gitlab';

export type Locale = {
	label: string;
	lang: string;
	parameters?: Record<string, string>;
};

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
		ignoredKeywords?: string[];
		localizableProperty?: string;
	};
	external?: boolean;
	integrations?: LunariaIntegration[];
	dictionary?: {
		formats?: DictionaryFormat[];
	};
	cloneDir?: string;
	dashboard?: DashboardUserOptions | false;
	outDir?: string;
}
