import { styleText } from 'node:util';
import type { LogLevel, LunariaLogger } from './types.ts';

// A logger shows the messages of its level and the ones after it.
const levels: LogLevel[] = ['debug', 'info', 'warn', 'error', 'silent'];

export function createLogger({
	level = 'info',
	label,
}: {
	level?: LogLevel;
	label: string;
}): LunariaLogger {
	function log(messageLevel: Exclude<LogLevel, 'silent'>, message: string) {
		if (levels.indexOf(messageLevel) < levels.indexOf(level)) return;

		const stream =
			messageLevel === 'warn' || messageLevel === 'error' ? process.stderr : process.stdout;
		const text =
			messageLevel === 'warn'
				? style('yellow', message, stream)
				: messageLevel === 'error'
					? style('red', message, stream)
					: message;

		stream.write(`${style('dim', `[${label}]`, stream)} ${text}\n`);
	}

	return {
		debug: (message) => log('debug', message),
		info: (message) => log('info', message),
		warn: (message) => log('warn', message),
		error: (message) => log('error', message),
		fork: (label) => createLogger({ level, label }),
	};
}

/**
 * Styles text for a terminal, when the stream it's written to has colors, stdout by default. Asked
 * of the stream rather than left to `styleText`, since its `validateStream` option only exists from
 * Node.js 22.13. It also covers `NO_COLOR`, `FORCE_COLOR` and piped output.
 */
export function style(
	format: Parameters<typeof styleText>[0],
	text: string,
	stream: NodeJS.WriteStream = process.stdout,
) {
	return stream.hasColors?.() ? styleText(format, text, { validateStream: false }) : text;
}
