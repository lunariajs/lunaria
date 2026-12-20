#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { createLogger, style } from '../logger/logger.ts';
import type { Command, Option } from './types.ts';

// Each command imports its own code, so the others start faster.
const commands: Command[] = [
	{
		name: 'build',
		description: 'Build your dashboard and status to disk.',
		run: async (options) => (await import('./build/index.ts')).build(options),
	},
	{
		name: 'preview',
		description: 'Preview your built dashboard locally.',
		options: [
			{
				name: '--port <number>',
				description: 'Specify which port to open the preview server on.',
			},
		],
		run: async (options) => (await import('./preview/index.ts')).preview(options),
	},
];

const globalOptions: Option[] = [
	{
		name: '--config <path>',
		description: 'Specify the location of your config file.',
	},
	{
		name: '--help',
		description: 'Show this help message.',
	},
];

const logger = createLogger({ label: 'lunaria' });

async function showHelp(command?: string) {
	const { help } = await import('./help/index.ts');
	help({ commands, options: globalOptions }, command);
}

async function main() {
	try {
		const { positionals, values: options } = parseArgs({
			allowPositionals: true,
			options: {
				help: { type: 'boolean' },
				config: { type: 'string' },
				port: { type: 'string' },
			},
		});
		const [name] = positionals;
		const command = commands.find((command) => command.name === name);

		if (!name) {
			await showHelp();
		} else if (!command) {
			logger.error(
				`Unknown command ${style('bold', name, process.stderr)}.\n${style('dim', 'Run lunaria --help to see them.', process.stderr)}`,
			);
			process.exitCode = 1;
		} else if (options.help) {
			await showHelp(name);
		} else {
			await command.run(options);
		}
	} catch (e) {
		// The code of a Git error is its exit code, a number.
		if (
			!(e instanceof Error) ||
			!String((e as NodeJS.ErrnoException).code).startsWith('ERR_PARSE_ARGS')
		) {
			throw e;
		}

		const command = commands.find(({ name }) => name === process.argv[2]);
		const hint = command
			? `Run lunaria ${command.name} --help to see its options.`
			: 'Run lunaria --help to see the options.';

		logger.error(`${e.message}\n${style('dim', hint, process.stderr)}`);
		process.exitCode = 1;
	}
}
main().catch((e) => {
	logger.error(e instanceof Error ? e.message : String(e));
	process.exit(1);
});
