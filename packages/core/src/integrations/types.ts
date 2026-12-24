import type { File, Locale, LunariaUserConfig } from '../config/types.ts';
import type { LunariaLogger } from '../logger/types.ts';

/** The configuration an integration gets, with every locale as an object with its `label`. */
export interface LunariaSetupConfig extends Omit<LunariaUserConfig, 'sourceLocale' | 'locales'> {
	sourceLocale?: Locale;
	locales?: Locale[];
}

export interface LunariaIntegration {
	name: string;
	hooks: {
		setup?: (options: {
			config: LunariaSetupConfig;
			updateConfig: (config: Partial<LunariaUserConfig>) => void;
			logger: LunariaLogger;
		}) => void | Promise<void>;
	};
}

export interface CompleteLunariaUserConfig extends LunariaUserConfig {
	sourceLocale: Locale;
	locales: Locale[];
	files: File[];
}
