import type { LunariaUserConfig } from './config/types.ts';
import type { LogLevel } from './logger/types.ts';

export interface LunariaOpts {
	logLevel?: LogLevel;
	config?: LunariaUserConfig;
}
