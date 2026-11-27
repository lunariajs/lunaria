import { createConsola } from 'consola';
import { colors } from 'consola/utils';

export const logger = createConsola({
	formatOptions: {
		date: false,
	},
});

export function createCommandLogger(command: string) {
	return logger.withTag(command);
}

export function highlight(message: string) {
	return colors.blue(message);
}

export function bold(message: string) {
	return colors.bold(message);
}

export function failure(message: string) {
	return colors.red(`✕ ${message}`);
}

export function exitOnCancel<T>(value: T): Exclude<T, symbol> {
	if (value === Symbol.for('cancel')) {
		logger.log(failure('Operation cancelled.'));
		process.exit(0);
	}

	return value as Exclude<T, symbol>;
}
