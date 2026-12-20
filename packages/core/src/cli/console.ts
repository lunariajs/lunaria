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
