import { type InspectColor, styleText } from 'node:util';
import type { LogLevel, LunariaLogger } from './types.ts';

// A logger shows the messages of its level and the ones after it.
const levels: LogLevel[] = ['debug', 'info', 'warn', 'error', 'silent'];

// Any other label is the name of an integration, in blue.
const labelColors = new Map<string, InspectColor>([
	['lunaria', 'magenta'],
	['build', 'cyan'],
	['preview', 'green'],
]);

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
		const markers = {
			debug: '',
			info: '',
			warn: `${style('yellow', '▲', stream)} `,
			error: `${style('red', '✗', stream)} `,
		};
		// Aligns the other lines past the label.
		const text = message.replaceAll(/\n(?=.)/g, `\n${' '.repeat(label.length + 3)}`);

		stream.write(
			`${style(['bold', labelColors.get(label) ?? 'blue'], `[${label}]`, stream)} ${markers[messageLevel]}${text}\n`,
		);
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
 * `FORCE_COLOR` wins over what the stream supports. We check both here, since the `validateStream`
 * option of `styleText()` only exists from Node.js 22.13.
 */
export function style(
	format: Parameters<typeof styleText>[0],
	text: string,
	stream: NodeJS.WriteStream = process.stdout,
) {
	const force = process.env.FORCE_COLOR;
	const hasColors = force === undefined ? stream.hasColors?.() : force !== '0' && force !== 'false';

	return hasColors ? styleText(format, text, { validateStream: false }) : text;
}
