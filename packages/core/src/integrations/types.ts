import type { Locale, LunariaUserConfig } from '../config/types.ts';
import type { LunariaLogger } from '../logger/types.ts';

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
