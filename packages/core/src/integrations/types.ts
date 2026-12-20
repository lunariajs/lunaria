import type { File, Locale, LunariaUserConfig } from '../config/types.ts';
import type { LunariaLogger } from '../logger/types.ts';

export interface LunariaIntegration {
	name: string;
	hooks: {
		setup?: (options: {
			config: LunariaUserConfig;
			updateConfig: (config: Partial<LunariaUserConfig>) => void;
			logger: LunariaLogger;
		}) => void | Promise<void>;
	};
}

export interface CompleteLunariaUserConfig extends LunariaUserConfig {
	sourceLocale: Locale;
	locales: [Locale, ...Locale[]];
	files: [File, ...File[]];
}
