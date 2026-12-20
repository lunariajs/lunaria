import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { readPackageJson } from './package-json.ts';
import type { Integration, Project } from './types.ts';

export function openProject(cwd: string): Project {
	const packageJson = readPackageJson(join(cwd, 'package.json'));
	const dependencies = { ...packageJson.dependencies, ...packageJson.devDependencies };

	return {
		dependencies,
		getVersion(packageName) {
			// `package.json` isn't always exported.
			const installed = createRequire(join(cwd, 'package.json'))
				.resolve.paths(packageName)
				?.map((folder) => join(folder, packageName, 'package.json'))
				.find((path) => existsSync(path));

			// The first number is the lowest version.
			return installed
				? readPackageJson(installed).version
				: dependencies[packageName]?.match(/\d+(\.\d+)*/)?.[0];
		},
		readFile(path) {
			try {
				return readFileSync(join(cwd, path), 'utf8');
			} catch {
				return undefined;
			}
		},
	};
}

/** Returns `undefined` for ranges like `latest`. */
export function isSupported(project: Project, { requires }: Integration) {
	const version = project.getVersion(requires.package);

	return version
		? version.localeCompare(requires.version, 'en', { numeric: true }) >= 0
		: undefined;
}
