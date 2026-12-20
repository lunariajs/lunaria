#!/usr/bin/env node
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { styleText } from 'node:util';
import {
	box,
	cancel,
	confirm,
	intro,
	isCancel,
	log,
	multiselect,
	outro,
	select,
	spinner,
	text,
} from '@clack/prompts';
import { createPatch } from 'diff';
import { createConfigFile } from './config.ts';
import { readGitDefaults } from './git.ts';
import { getInstallCommand, runCommand } from './install.ts';
import { addScripts } from './package-json.ts';
import { isSupported, openProject } from './project.ts';
import { findProjectType, readLocalization } from './projects/index.ts';
import type { Hosting } from './types.ts';

// Uses the same order as Lunaria.
const configNames = [
	'lunaria.config.mjs',
	'lunaria.config.js',
	'lunaria.config.ts',
	'lunaria.config.mts',
	'lunaria.config.cjs',
	'lunaria.config.cts',
];
// Core already supports JSON, YAML and JavaScript.
const formats = [
	{ name: 'gettext', label: 'gettext (PO and POT files)', package: '@lunariajs/gettext' },
	{ name: 'toml', label: 'TOML', package: '@lunariajs/toml' },
	{ name: 'arb', label: 'ARB (Flutter)', package: '@lunariajs/arb' },
];

const cwd = process.cwd();
const packageJsonPath = join(cwd, 'package.json');

intro(styleText(['bgMagenta', 'black'], ' Lunaria '));

const existingConfig = configNames.find((name) => existsSync(join(cwd, name)));
if (existingConfig) {
	const overwrite = answer(
		await confirm({
			message: 'Your project already has a Lunaria configuration. Replace it?',
			initialValue: false,
		}),
	);

	if (!overwrite) {
		outro('Kept your configuration. Nothing was changed.');
		process.exit(0);
	}
}

const defaults = readGitDefaults(cwd);

const hosting = answer(
	await select<Hosting>({
		message: 'Where is your repository hosted?',
		options: [
			{ value: 'github', label: 'GitHub' },
			{ value: 'gitlab', label: 'GitLab' },
		],
		initialValue: defaults.hosting,
	}),
);

const name = answer(
	await text({
		message: 'What is the name of your repository?',
		placeholder: 'owner/name',
		initialValue: defaults.name,
		validate: (value) => (value?.trim() ? undefined : 'The name of your repository is required.'),
	}),
).trim();

const branch = answer(
	await text({
		message: 'Which branch should Lunaria track?',
		initialValue: defaults.branch,
		validate: (value) => (value?.trim() ? undefined : 'The branch is required.'),
	}),
).trim();

const rootDir = answer(
	await text({
		message: 'Where is your project in the repository? Leave it empty for the root.',
		initialValue: defaults.rootDir,
		validate: (value) =>
			value?.split(/[\\/]/).some((segment) => segment === '.' || segment === '..')
				? 'Write the path from the root of the repository, without `.` or `..`.'
				: undefined,
	}),
)
	.trim()
	.replaceAll('\\', '/')
	.replace(/^\/+|\/+$/g, '');

const project = openProject(cwd);
const projectType = findProjectType(project);
const offered = projectType?.integration;

if (offered && isSupported(project, offered) === false) {
	const { requires } = offered;
	log.info(
		`${offered.package} needs ${projectType?.name} ${requires.version} or newer, so it was left out.`,
	);
}

const integration =
	offered &&
	isSupported(project, offered) !== false &&
	answer(
		await confirm({
			message: `Add Lunaria to your ${projectType?.name} project with ${offered.package}?`,
		}),
	)
		? offered
		: undefined;

const formatPackages = answer(
	await multiselect({
		message:
			'Which other dictionary formats does your project use? JSON, YAML and JavaScript are built in.',
		options: formats.map((format) => ({
			value: format.package,
			label: format.label,
		})),
		required: false,
	}),
);
const chosenFormats = formats.filter((format) => formatPackages.includes(format.package));

const packages = [
	'@lunariajs/core',
	...(integration ? [integration.package] : []),
	...chosenFormats.map((format) => format.package),
];
const command = await getInstallCommand(cwd, packages);
const isInstalled = existsSync(packageJsonPath) && (await install());
if (!isInstalled) log.warn(`Install Lunaria with ${styleText('cyan', command)}.`);

// Installing can change the version.
const change =
	integration && isInstalled && isSupported(openProject(cwd), integration)
		? integration.addTo(project)
		: undefined;
const before = (change && project.readFile(change.path)) ?? '';
const isChanged = change !== undefined && change.contents !== before;

if (isChanged) box(showDiff(change.path, before, change.contents), change.path);

const isAccepted = isChanged
	? answer(await confirm({ message: `Make these changes to ${change.path}?` }))
	: Boolean(change);

if (change && isAccepted) {
	if (isChanged) {
		writeFileSync(join(cwd, change.path), change.contents);
		log.success(`Added Lunaria to ${change.path}.`);
	} else {
		log.info(`${change.path} already has Lunaria.`);
	}
} else if (integration) {
	log.warn(`Add Lunaria to your ${projectType?.name} configuration yourself:`);
	box(integration.instructions);
}

// The configuration uses `import`, unlike CommonJS files.
const configName =
	existingConfig && !/\.c[jt]s$/.test(existingConfig) ? existingConfig : 'lunaria.config.mjs';
const localization = projectType && readLocalization(project, projectType);
writeFileSync(
	join(cwd, configName),
	createConfigFile({
		hosting,
		name,
		branch,
		rootDir,
		formats: chosenFormats,
		localization,
	}),
);
if (existingConfig && existingConfig !== configName) rmSync(join(cwd, existingConfig));
log.success(`Created ${configName}.`);
if (!localization?.files) {
	log.warn(`Add your ${localization ? '' : 'locales and '}files to ${configName}.`);
}

if (existsSync(packageJsonPath)) {
	try {
		addScripts(cwd);
		log.success('Added the lunaria:build and lunaria:preview scripts to package.json.');
	} catch {
		log.warn("Couldn't add Lunaria's scripts to package.json.");
	}
}

const isReady = isInstalled && (!integration || isAccepted) && localization?.files;
const nextSteps = isReady
	? 'Lunaria is ready! Learn about tracking and customizing your dashboard:'
	: "Finish the steps above, then read what's next:";
outro(`${nextSteps}\n   ${styleText('cyan', 'https://lunaria.dev/getting-started/#next-steps')}`);

function answer<Value>(value: Value): Exclude<Value, symbol> {
	if (isCancel(value)) {
		cancel('Operation canceled.');
		process.exit(0);
	}

	return value as Exclude<Value, symbol>;
}

async function install() {
	const progress = spinner();
	progress.start(`Installing ${packages.join(', ')}`);

	const { isSuccessful, output } = await runCommand(command, cwd);
	if (isSuccessful) {
		progress.stop(`Installed ${packages.join(', ')}.`);
		return true;
	}

	progress.error("Couldn't install the packages.");
	if (output.trim()) log.message(styleText('dim', output.trim().split('\n').slice(-10).join('\n')));
	return false;
}

function showDiff(path: string, before: string, after: string) {
	// Removes the patch headers. The box can't measure tabs.
	return createPatch(path, before.replaceAll('\r\n', '\n'), after.replaceAll('\r\n', '\n'))
		.split('\n')
		.slice(4)
		.filter((line) => line && !line.startsWith('\\'))
		.map((line) => line.replaceAll('\t', '  '))
		.map((line) => {
			if (line.startsWith('+')) return styleText('green', line);
			if (line.startsWith('-')) return styleText('red', line);
			return line.startsWith('@@') ? styleText('dim', line) : line;
		})
		.join('\n');
}
