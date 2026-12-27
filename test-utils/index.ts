import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

interface FileTree {
	[name: string]: string | FileTree;
}

export function makeTestRepo(parentPath = tmpdir()) {
	const repoPath = realpathSync(mkdtempSync(join(parentPath, 'lunaria-test-git-')));

	function runInRepo(command: string, args: string[], env: NodeJS.ProcessEnv = {}) {
		const result = spawnSync(command, args, {
			cwd: repoPath,
			env: { ...process.env, ...env },
			encoding: 'utf8',
		});

		if (result.status !== 0) {
			throw new Error(
				[
					`Failed to execute test repository command: '${command} ${args.join(' ')}'`,
					result.stdout,
					result.stderr,
					result.error?.message,
				]
					.filter(Boolean)
					.join('\n'),
			);
		}

		return result.stdout;
	}

	runInRepo('git', ['init', '--initial-branch', 'main']);
	runInRepo('git', ['config', 'user.name', 'lunaria-test']);
	runInRepo('git', ['config', 'user.email', 'lunaria-test@example.com']);
	runInRepo('git', ['config', 'commit.gpgsign', 'false']);

	return {
		runInRepo,
		commitAllChanges(message: string, dateStr: string, body?: string) {
			const date = dateStr.endsWith('Z') ? dateStr : `${dateStr}T00:00:00Z`;

			runInRepo('git', ['add', '-A']);
			runInRepo('git', ['commit', '-m', message, ...(body ? ['-m', body] : [])], {
				GIT_AUTHOR_DATE: date,
				GIT_COMMITTER_DATE: date,
			});

			return runInRepo('git', ['rev-parse', 'HEAD']).trim();
		},
		cleanup() {
			// On Windows, Git can still be using the directory.
			rmSync(repoPath, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
		},
		getRepoPath() {
			return repoPath;
		},
		getFilePath(name: string) {
			return join(repoPath, name);
		},
		writeFile(name: string, content: string) {
			const filePath = join(repoPath, name);
			mkdirSync(dirname(filePath), { recursive: true });
			writeFileSync(filePath, content);
		},
		writeFileTree(fileTree: FileTree) {
			const directories = [{ root: repoPath, fileTree }];

			for (const directory of directories) {
				for (const [name, entry] of Object.entries(directory.fileTree)) {
					const path = join(directory.root, name);

					if (typeof entry === 'string') {
						mkdirSync(dirname(path), { recursive: true });
						writeFileSync(path, entry);
					} else {
						mkdirSync(path, { recursive: true });
						directories.push({ root: path, fileTree: entry });
					}
				}
			}
		},
	};
}

export async function withTestRepo<T>(
	callback: (repo: ReturnType<typeof makeTestRepo>) => T | Promise<T>,
) {
	const previousCwd = process.cwd();
	const repo = makeTestRepo();

	process.chdir(repo.getRepoPath());

	try {
		return await callback(repo);
	} finally {
		process.chdir(previousCwd);
		repo.cleanup();
	}
}

export function makeTestSite(packagePath: string) {
	// Astro fails to build a site in `/tmp` that shares no parent folder with its packages.
	const repo = makeTestRepo(process.platform === 'win32' ? tmpdir() : packagePath);
	const packages = join(packagePath, 'node_modules');
	const { dependencies, devDependencies } = JSON.parse(
		readFileSync(join(packagePath, 'package.json'), 'utf8'),
	);

	// Keeps the caches of Astro and Vite inside the site.
	mkdirSync(repo.getFilePath('node_modules'));
	for (const name of readdirSync(packages)) {
		if (!name.startsWith('.')) {
			symlinkSync(join(packages, name), repo.getFilePath(join('node_modules', name)), 'junction');
		}
	}

	repo.writeFile(
		'package.json',
		JSON.stringify({ type: 'module', dependencies: { ...dependencies, ...devDependencies } }),
	);

	repo.writeFile('.git/info/exclude', '/package.json\n/node_modules/\n/dist/\n/.astro/\n');

	return {
		...repo,
		cleanup() {
			// On Windows, a build can still be using the directory.
			try {
				repo.cleanup();
			} catch {}
		},
	};
}

/** Checks that all languages match `en.json`. */
export function checkTexts(dir: string) {
	const read = (file: string): Record<string, string | Record<string, string>> =>
		JSON.parse(readFileSync(join(dir, file), 'utf8'));
	const placeholders = (text: unknown): string[] => JSON.stringify(text).match(/\{\w+\}/g) ?? [];

	const english = read('en.json');

	for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
		for (const [key, text] of Object.entries(read(file))) {
			const source = english[key];
			const name = `${key} in ${file}`;

			assert.ok(source, `${name} is not in en.json`);
			assert.equal(typeof text, typeof source, `${name} has another shape than in en.json`);
			assert.ok(typeof text === 'string' || text.other, `${name} needs an \`other\` form`);

			for (const placeholder of placeholders(text)) {
				assert.ok(
					placeholders(source).includes(placeholder),
					`${name} has ${placeholder}, which has no value`,
				);
			}
		}
	}
}
