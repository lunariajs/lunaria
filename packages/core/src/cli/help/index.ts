import { style } from '../../logger/logger.ts';
import type { Command, Option } from '../types.ts';

export function help(cli: { commands: Command[]; options: Option[] }, name?: string) {
	const command = cli.commands.find((command) => command.name === name);
	const options = [...(command?.options ?? []), ...cli.options];
	const commands = command ? [] : cli.commands;

	const width = Math.max(...[...commands, ...options].map(({ name }) => name.length)) + 2;

	const lines = [
		'',
		` ${style(['bgMagenta', 'black'], ' Lunaria ')} ${command?.description ?? 'Localization management for open source'}`,
		'',
		`  ${style('bold', 'Usage')}  lunaria ${command?.name ?? '<command>'} [options]`,
		...(command ? [] : ['', `  ${style('bold', 'Commands')}`, ...table(commands, width)]),
		'',
		`  ${style('bold', 'Options')}`,
		...table(options, width),
	];

	process.stdout.write(`${lines.join('\n')}\n\n`);
}

function table(rows: Option[], width: number) {
	// Narrow terminals show the descriptions below the names.
	return rows.map(({ name, description }) =>
		process.stdout.columns < 60
			? `    ${name}\n      ${style('dim', description)}`
			: `    ${name.padEnd(width)}${style('dim', description)}`,
	);
}
