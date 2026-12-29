export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

export interface LunariaLogger {
	debug(message: string): void;
	info(message: string): void;
	warn(message: string): void;
	error(message: string): void;
	fork(label: string): LunariaLogger;
}
