import type { LunariaUserConfig } from './config/types.ts';
import type { CONSOLE_LEVELS } from './constants.ts';

export interface LunariaOpts {
	logLevel?: keyof typeof CONSOLE_LEVELS;
	/** @deprecated The status is always built from scratch, so this option does nothing. */
	force?: boolean;
	config?: LunariaUserConfig;
}
