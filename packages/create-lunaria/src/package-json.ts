import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function addScripts(cwd: string) {
	const path = join(cwd, 'package.json');
	const contents = new TextDecoder().decode(readFileSync(path));

	const packageJson = JSON.parse(contents);
	packageJson.scripts = {
		...packageJson.scripts,
		'lunaria:build': 'lunaria build',
		'lunaria:preview': 'lunaria preview',
		// Keeps the project's own versions.
		...packageJson.scripts,
	};

	const indent = /\n([ \t]+)"/.exec(contents)?.[1] ?? '  ';
	const updated = `${JSON.stringify(packageJson, null, indent)}\n`;

	writeFileSync(path, contents.includes('\r\n') ? updated.replaceAll('\n', '\r\n') : updated);
}

export function readPackageJson(path: string) {
	try {
		// Unlike `utf8`, this removes the byte order mark.
		return JSON.parse(new TextDecoder().decode(readFileSync(path)));
	} catch {
		return {};
	}
}
