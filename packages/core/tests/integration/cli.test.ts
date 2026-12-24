import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import {
	chmodSync,
	existsSync,
	lstatSync,
	readdirSync,
	readFileSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { stripVTControlCharacters } from 'node:util';
import { makeTestRepo, withTestRepo } from '../../../../test-utils/index.ts';
import { createConfigFile, runCli, sampleValidConfig, startPreview } from '../utils.ts';

describe('CLI', () => {
	it('should build the status and dashboard to disk', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({
					...sampleValidConfig,
					dashboard: { title: 'Test Dashboard' },
				}),
				src: {
					content: {
						en: { 'guide.mdx': '# Guide\n', 'missing.mdx': '# Missing\n' },
						es: { 'guide.mdx': '# Guía\n' },
					},
				},
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const result = runCli(repo.getRepoPath(), ['build']);
			assert.equal(result.status, 0, result.stderr + result.stdout);

			const output = stripVTControlCharacters(result.stdout);
			assert.match(
				output,
				/^\[build\] ✓ Status built to dist\/lunaria\/status\.json (\d+ms|\d+\.\d\ds)$/m,
			);
			assert.match(output, /^\[build\] ✓ Dashboard built to dist\/lunaria\/ (\d+ms|\d+\.\d\ds)$/m);

			const statusPath = repo.getFilePath(join('dist', 'lunaria', 'status.json'));
			const dashboardPath = repo.getFilePath(join('dist', 'lunaria', 'index.html'));

			assert.ok(existsSync(statusPath));
			assert.ok(existsSync(dashboardPath));
			assert.ok(existsSync(repo.getFilePath(join('dist', 'lunaria', '_lunaria', 'dashboard.css'))));
			assert.ok(!existsSync(repo.getFilePath(join('node_modules', '.cache', 'lunaria'))));

			const status = JSON.parse(readFileSync(statusPath, 'utf8'));
			assert.deepEqual(
				status.map((entry: { source: { path: string } }) => entry.source.path),
				['src/content/en/guide.mdx', 'src/content/en/missing.mdx'],
			);
			assert.equal(status[0].source.contents, undefined);
			assert.equal(status[0].localizations[0].contents, undefined);

			const dashboard = readFileSync(dashboardPath, 'utf8');
			assert.ok(dashboard.includes('<title>Localization status | Test Dashboard</title>'));
			assert.ok(
				dashboard.includes('aria-label="Spanish: 1 up to date, 0 outdated, 1 missing of 2"'),
			);
		});
	});

	it('should build the status alone when the dashboard is turned off', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({ ...sampleValidConfig, dashboard: false }),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const result = runCli(repo.getRepoPath(), ['build']);
			assert.equal(result.status, 0, result.stderr + result.stdout);
			assert.doesNotMatch(result.stdout + result.stderr, /dashboard/i);

			assert.deepEqual(readdirSync(repo.getFilePath(join('dist', 'lunaria'))), ['status.json']);

			// Building again wouldn't create a dashboard.
			const preview = runCli(repo.getRepoPath(), ['preview']);
			assert.equal(preview.status, 1);
			assert.match(preview.stderr, /dashboard.*false/);
			assert.doesNotMatch(preview.stderr, /lunaria build/);
		});
	});

	it('should empty the output directory before building', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			repo.writeFileTree({
				dist: {
					lunaria: {
						'old.html': '<title>Old page</title>',
						ja: { 'index.html': '<title>A locale that is tracked no more</title>' },
					},
					// Left by a build that stopped.
					'lunaria.lunaria-old': { 'index.html': '<title>Older dashboard</title>' },
				},
			});

			const result = runCli(repo.getRepoPath(), ['build']);
			assert.equal(result.status, 0, result.stderr + result.stdout);

			assert.ok(existsSync(repo.getFilePath(join('dist', 'lunaria', 'status.json'))));
			assert.ok(existsSync(repo.getFilePath(join('dist', 'lunaria', 'es', 'index.html'))));
			assert.ok(!existsSync(repo.getFilePath(join('dist', 'lunaria', 'old.html'))));
			assert.ok(!existsSync(repo.getFilePath(join('dist', 'lunaria', 'ja'))));
			assert.ok(!existsSync(repo.getFilePath(join('dist', 'lunaria.lunaria-old'))));
		});
	});

	it('should build into the folder a linked output directory leads to', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');
			repo.writeFileTree({
				published: { 'old.html': '<title>Old page</title>' },
				dist: {},
			});

			const outDir = repo.getFilePath(join('dist', 'lunaria'));
			symlinkSync(repo.getFilePath('published'), outDir, 'junction');

			const result = runCli(repo.getRepoPath(), ['build']);
			assert.equal(result.status, 0, result.stderr + result.stdout);
			assert.ok(result.stdout.includes('Dashboard built to dist/lunaria/ '), result.stdout);

			assert.ok(lstatSync(outDir).isSymbolicLink());
			assert.ok(existsSync(repo.getFilePath(join('published', 'status.json'))));
			assert.ok(existsSync(repo.getFilePath(join('published', 'index.html'))));
			assert.ok(!existsSync(repo.getFilePath(join('published', 'old.html'))));
		});
	});

	it('should refuse to empty a linked output directory that leads to tracked files', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({ ...sampleValidConfig, outDir: './output' }),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');
			symlinkSync(
				repo.getFilePath(join('src', 'content', 'es')),
				repo.getFilePath('output'),
				'junction',
			);

			const result = runCli(repo.getRepoPath(), ['build']);

			assert.notEqual(result.status, 0, result.stdout);
			assert.match(result.stderr, /src\/content\/es\/guide\.mdx/);
			assert.ok(existsSync(repo.getFilePath(join('src', 'content', 'es', 'guide.mdx'))));
		});
	});

	it('should keep the output of the last build when the status cannot be built', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({
					...sampleValidConfig,
					files: [
						...sampleValidConfig.files,
						{ include: ['src/i18n/en.json'], pattern: 'src/i18n/@lang.json', type: 'dictionary' },
					],
				}),
				src: {
					content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } },
					i18n: { 'en.json': '{ "hello": "Hello" }\n', 'es.json': '{ "hello": "Hola" }\n' },
				},
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const statusPath = repo.getFilePath(join('dist', 'lunaria', 'status.json'));

			assert.equal(runCli(repo.getRepoPath(), ['build']).status, 0);
			const lastStatus = readFileSync(statusPath, 'utf8');

			repo.writeFile('src/i18n/es.json', '{ "hello": ');

			const result = runCli(repo.getRepoPath(), ['build']);
			assert.notEqual(result.status, 0, result.stdout + result.stderr);
			assert.equal(readFileSync(statusPath, 'utf8'), lastStatus);
		});
	});

	it('should build with a warning when a tracked file is not committed yet', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');
			repo.writeFile('src/content/en/new.mdx', '# New\n');

			const result = runCli(repo.getRepoPath(), ['build']);
			const output = stripVTControlCharacters(result.stdout + result.stderr);

			assert.equal(result.status, 0, output);
			assert.match(output, /src\/content\/en\/new\.mdx.*not committed yet/);

			const status = JSON.parse(
				readFileSync(repo.getFilePath(join('dist', 'lunaria', 'status.json')), 'utf8'),
			);
			assert.deepEqual(
				status.map(({ source }: { source: { path: string } }) => source.path),
				['src/content/en/guide.mdx'],
			);
		});
	});

	it('should refuse to empty an output directory that contains the project', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({ ...sampleValidConfig, outDir: '.' }),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const result = runCli(repo.getRepoPath(), ['build']);
			const output = result.stdout + result.stderr;

			assert.notEqual(result.status, 0, output);
			assert.ok(output.includes('outDir'), output);
			assert.ok(existsSync(repo.getFilePath('lunaria.config.mjs')));
			assert.ok(existsSync(repo.getFilePath(join('src', 'content', 'en', 'guide.mdx'))));
		});
	});

	it('should refuse to empty an output directory that contains tracked files', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({
					...sampleValidConfig,
					outDir: './src/content/es',
				}),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const result = runCli(repo.getRepoPath(), ['build']);
			const output = result.stdout + result.stderr;

			assert.notEqual(result.status, 0, output);
			assert.ok(output.includes('outDir'), output);
			assert.match(output, /src\/content\/es\/guide\.mdx/);
			assert.ok(existsSync(repo.getFilePath(join('src', 'content', 'es', 'guide.mdx'))));
			assert.ok(!existsSync(repo.getFilePath(join('src', 'content', 'es', 'status.json'))));
		});
	});

	it('should refuse to empty an output directory that contains files of the dashboard', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'.gitignore': 'dist\n',
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
				dist: { lunaria: { 'logo.svg': '<svg></svg>' } },
			});

			for (const dashboard of [
				{ logo: { src: './dist/lunaria/logo.svg' } },
				{ favicon: './dist/lunaria/logo.svg' },
				{ customCss: ['./dist/lunaria/logo.svg'] },
			]) {
				repo.writeFile('lunaria.config.mjs', createConfigFile({ ...sampleValidConfig, dashboard }));
				repo.commitAllChanges('change the configuration', '2024-01-01');

				const result = runCli(repo.getRepoPath(), ['build']);
				const output = stripVTControlCharacters(result.stdout + result.stderr);

				assert.notEqual(result.status, 0, output);
				assert.match(output, /outDir/);
				assert.match(output, /logo\.svg/);
				assert.ok(existsSync(repo.getFilePath(join('dist', 'lunaria', 'logo.svg'))));
			}
		});
	});

	it('should build with a warning in a repository without commits', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});

			const result = runCli(repo.getRepoPath(), ['build']);
			const output = stripVTControlCharacters(result.stdout + result.stderr);

			assert.equal(result.status, 0, output);
			assert.match(output, /src\/content\/en\/guide\.mdx.*not committed yet/);
			assert.ok(existsSync(repo.getFilePath(join('dist', 'lunaria', 'index.html'))));
		});
	});

	it('should empty an output directory that cannot be moved or removed itself', {
		// Administrators can write to any directory.
		skip: process.platform !== 'win32' && process.getuid?.() === 0,
	}, async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');
			repo.writeFileTree({ dist: { lunaria: { 'old.html': '<title>Old page</title>' } } });

			const outDir = repo.getFilePath(join('dist', 'lunaria'));
			/*
			 * Simulates a mounted volume, which can't be moved. Windows needs a running process, and
			 * other systems a read-only parent.
			 */
			const holder =
				process.platform === 'win32'
					? spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { cwd: outDir })
					: undefined;
			const stopped = holder && once(holder, 'exit');
			if (holder) await once(holder, 'spawn');
			else chmodSync(repo.getFilePath('dist'), 0o555);

			try {
				const result = runCli(repo.getRepoPath(), ['build']);
				assert.equal(result.status, 0, result.stderr + result.stdout);

				assert.ok(existsSync(join(outDir, 'status.json')));
				assert.ok(existsSync(join(outDir, 'index.html')));
				assert.ok(!existsSync(join(outDir, 'old.html')));
			} finally {
				holder?.kill();
				await stopped;
				if (!holder) chmodSync(repo.getFilePath('dist'), 0o755);
			}
		});
	});

	it('should keep the last output when a file of the dashboard options is missing', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({
					...sampleValidConfig,
					dashboard: { logo: { src: 'https://example.com/logo.svg' } },
				}),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const dashboardPath = repo.getFilePath(join('dist', 'lunaria', 'index.html'));

			const built = runCli(repo.getRepoPath(), ['build']);
			assert.equal(built.status, 0, built.stderr + built.stdout);
			const lastDashboard = readFileSync(dashboardPath, 'utf8');

			for (const dashboard of [
				{ customCss: ['./lunaria.cs'] },
				{ logo: { src: './lunaria.cs' } },
				{ logo: { light: 'https://example.com/logo.svg', dark: './lunaria.cs' } },
				{ favicon: ['https://example.com/favicon.ico', './lunaria.cs.svg'] },
			]) {
				repo.writeFile('lunaria.config.mjs', createConfigFile({ ...sampleValidConfig, dashboard }));

				const result = runCli(repo.getRepoPath(), ['build']);
				const output = stripVTControlCharacters(result.stdout + result.stderr);

				assert.notEqual(result.status, 0, output);
				assert.match(output, /Could not find.*lunaria\.cs/, JSON.stringify(dashboard));
				assert.match(output, /dashboard/);
				assert.equal(readFileSync(dashboardPath, 'utf8'), lastDashboard);
			}
		});
	});

	it('should say when the root directory of an external repository does not exist', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({
					...sampleValidConfig,
					repository: { name: 'lunaria/test', rootDir: 'docs' },
					external: true,
					cloneDir: './clones',
				}),
				src: { content: { en: { 'guide.mdx': '# Guide\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');
			// This older clone doesn't have a `docs` directory.
			repo.runInRepo('git', ['clone', '--quiet', '.', 'clones/lunaria-test']);

			const result = runCli(repo.getRepoPath(), ['build']);
			const output = stripVTControlCharacters(result.stdout + result.stderr);

			assert.notEqual(result.status, 0, output);
			assert.match(output, /rootDir/);
			// Git shouldn't seem to be missing.
			assert.doesNotMatch(output, /ENOENT/);
		});
	});

	it('should clone an external repository again after a clone that did not finish', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({
					...sampleValidConfig,
					repository: { name: 'lunaria/test' },
					external: true,
					cloneDir: './clones',
				}),
				src: { content: { en: { 'guide.mdx': '# Guide\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');
			const clonePath = repo.getFilePath(join('clones', 'lunaria-test'));

			const failed = runCli(
				repo.getRepoPath(),
				['build'],
				[],
				cloneFrom(repo.getFilePath('missing')),
			);
			const output = stripVTControlCharacters(failed.stdout + failed.stderr);

			assert.notEqual(failed.status, 0, output);
			assert.match(output, /git clone/);
			assert.ok(!existsSync(clonePath));

			const result = runCli(repo.getRepoPath(), ['build'], [], cloneFrom(repo.getRepoPath()));

			assert.equal(result.status, 0, result.stderr + result.stdout);
			assert.ok(existsSync(join(clonePath, 'src', 'content', 'en', 'guide.mdx')));
		});
	});

	it('should keep the clone of an external repository on its branch, fetched from its origin', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({
					...sampleValidConfig,
					repository: { name: 'lunaria/test', branch: 'docs' },
					external: true,
					cloneDir: './clones',
				}),
				src: { content: { en: { 'guide.mdx': '# Guide\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');
			repo.runInRepo('git', ['checkout', '--quiet', '-b', 'docs']);
			repo.writeFileTree({ src: { content: { en: { 'branch.mdx': '# Branch\n' } } } });
			repo.commitAllChanges('add branch', '2024-01-02');
			repo.runInRepo('git', ['checkout', '--quiet', 'main']);

			const clonePath = repo.getFilePath(join('clones', 'lunaria-test'));
			const cloned = runCli(repo.getRepoPath(), ['build'], [], cloneFrom(repo.getRepoPath()));

			assert.equal(cloned.status, 0, cloned.stderr + cloned.stdout);
			assert.ok(existsSync(join(clonePath, 'src', 'content', 'en', 'branch.mdx')));

			// The branch was rewritten, and the clone has its own changes. The tag has the same name.
			repo.runInRepo('git', ['tag', 'docs', 'main']);
			repo.runInRepo('git', ['checkout', '--quiet', 'docs', '--']);
			repo.runInRepo('git', ['commit', '--quiet', '--amend', '-m', 'rewrite branch']);
			repo.runInRepo('git', ['checkout', '--quiet', 'main']);
			writeFileSync(join(clonePath, 'src', 'content', 'en', 'guide.mdx'), '# Edited\n');
			writeFileSync(join(clonePath, 'src', 'content', 'en', 'extra.mdx'), '# Extra\n');
			// `origin` can be a different URL, e.g. with SSH.
			repo.runInRepo('git', ['-C', clonePath, 'remote', 'set-url', 'origin', repo.getRepoPath()]);

			const updated = runCli(
				repo.getRepoPath(),
				['build'],
				[],
				cloneFrom(repo.getFilePath('missing')),
			);

			assert.equal(updated.status, 0, updated.stderr + updated.stdout);
			assert.equal(
				repo.runInRepo('git', ['-C', clonePath, 'log', '-1', '--format=%s']).trim(),
				'rewrite branch',
			);
			assert.equal(repo.runInRepo('git', ['-C', clonePath, 'status', '--porcelain']), '');
		});
	});

	it('should fail when the external repository does not have the branch', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({
					...sampleValidConfig,
					repository: { name: 'lunaria/test', branch: 'missing' },
					external: true,
					cloneDir: './clones',
				}),
				src: { content: { en: { 'guide.mdx': '# Guide\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const cloned = runCli(repo.getRepoPath(), ['build'], [], cloneFrom(repo.getRepoPath()));

			assert.notEqual(cloned.status, 0);
			assert.match(cloned.stderr + cloned.stdout, /branch missing not found/);

			// Cloned before the branch changed.
			repo.runInRepo('git', ['clone', '--quiet', '.', 'clones/lunaria-test']);
			const updated = runCli(repo.getRepoPath(), ['build'], [], cloneFrom(repo.getRepoPath()));

			assert.notEqual(updated.status, 0);
			assert.match(updated.stderr + updated.stdout, /refs\/heads\/missing/);
		});
	});

	it('should not update a clone of an external repository that is not a repository of its own', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile({
					...sampleValidConfig,
					repository: { name: 'lunaria/test' },
					external: true,
					cloneDir: './clones',
				}),
				src: { content: { en: { 'guide.mdx': '# Guide\n' } } },
				// This directory isn't a repository, so Git would use the project's.
				clones: { 'lunaria-test': { 'notes.md': '# Notes\n' } },
			});
			const head = repo.commitAllChanges('add docs', '2024-01-01');

			const result = runCli(repo.getRepoPath(), ['build'], [], cloneFrom(repo.getRepoPath()));
			const output = stripVTControlCharacters(result.stdout + result.stderr);

			assert.notEqual(result.status, 0, output);
			assert.match(output, /not a Git repository of its own/);
			assert.equal(repo.runInRepo('git', ['rev-parse', 'HEAD']).trim(), head);
			assert.ok(existsSync(repo.getFilePath(join('clones', 'lunaria-test', 'notes.md'))));
		});
	});

	it('should leave the project alone in a Git hook, with an external repository', async () => {
		const external = makeTestRepo();

		try {
			external.writeFile('src/i18n/en.json', '{ "hello": "Hello" }\n');
			external.writeFile('src/i18n/es.json', '{ "hello": "Hola" }\n');
			external.commitAllChanges('add dictionaries', '2024-01-01');
			external.writeFile('src/i18n/en.json', '{ "hello": "Hello!" }\n');
			external.commitAllChanges('update hello', '2024-01-02');

			await withTestRepo(async (repo) => {
				repo.writeFileTree({
					'.gitignore': 'clones\ndist\n',
					'lunaria.config.mjs': createConfigFile({
						...sampleValidConfig,
						repository: { name: 'lunaria/test' },
						files: [
							{ include: ['src/i18n/en.json'], pattern: 'src/i18n/@lang.json', type: 'dictionary' },
						],
						external: true,
						cloneDir: './clones',
					}),
				});
				const head = repo.commitAllChanges('set up lunaria', '2024-01-01');
				repo.runInRepo('git', ['clone', '--quiet', external.getRepoPath(), 'clones/lunaria-test']);
				// With the same `origin`, Git could update the project by mistake.
				repo.runInRepo('git', ['remote', 'add', 'origin', external.getRepoPath()]);

				// Git hooks set these, which would override the directory.
				const result = runCli(repo.getRepoPath(), ['build'], [], {
					GIT_DIR: repo.getFilePath('.git'),
					GIT_INDEX_FILE: repo.getFilePath(join('.git', 'index')),
					GIT_WORK_TREE: repo.getRepoPath(),
				});

				assert.equal(result.status, 0, result.stderr + result.stdout);
				assert.equal(repo.runInRepo('git', ['rev-parse', 'HEAD']).trim(), head);
				assert.equal(repo.runInRepo('git', ['status', '--porcelain']), '');

				const [entry] = JSON.parse(
					readFileSync(repo.getFilePath(join('dist', 'lunaria', 'status.json')), 'utf8'),
				);
				assert.deepEqual(entry.localizations[0].outdatedKeys, [['hello']]);
			});
		} finally {
			external.cleanup();
		}
	});

	it('should load the configuration from the `--config` path', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				config: {
					'custom.config.mjs': createConfigFile({
						...sampleValidConfig,
						dashboard: { title: 'Custom Path' },
					}),
				},
				src: { content: { en: { 'guide.mdx': '# Guide\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const result = runCli(repo.getRepoPath(), [
				'build',
				'--config',
				'./config/custom.config.mjs',
			]);
			assert.equal(result.status, 0, result.stderr + result.stdout);

			const dashboard = readFileSync(
				repo.getFilePath(join('dist', 'lunaria', 'index.html')),
				'utf8',
			);
			assert.ok(dashboard.includes('<title>Localization status | Custom Path</title>'));

			const missing = runCli(repo.getRepoPath(), ['build', '--config', './nope.config.mjs']);
			assert.notEqual(missing.status, 0);
			assert.ok(missing.stderr.includes('./nope.config.mjs'));
		});
	});

	it('should only load what a command uses', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const record = [
				'--import',
				`data:text/javascript,${encodeURIComponent(
					'import { registerHooks } from "node:module"; registerHooks({ resolve(specifier, context, next) { process.stderr.write("loaded " + specifier + "\\n"); return next(specifier, context); } });',
				)}`,
			];

			// The help doesn't need the libraries used by the status.
			const help = runCli(repo.getRepoPath(), ['--help'], record);
			assert.equal(help.status, 0, help.stderr);
			assert.ok(help.stderr.includes('loaded ./help/index.ts\n'), help.stderr);
			for (const library of ['consola', 'zod', 'jiti', 'yaml', 'diff']) {
				assert.ok(!help.stderr.includes(`loaded ${library}\n`), library);
			}

			const build = runCli(repo.getRepoPath(), ['build'], record);
			assert.equal(build.status, 0, build.stderr);
			assert.ok(build.stderr.includes('loaded zod\n'), build.stderr);
			assert.ok(!build.stderr.includes('loaded yaml\n'), build.stderr);
			assert.ok(!build.stderr.includes('loaded consola\n'), build.stderr);

			assert.ok(build.stderr.includes('loaded diff\n'), build.stderr);
			repo.writeFile(
				'lunaria.config.mjs',
				createConfigFile({ ...sampleValidConfig, dashboard: false }),
			);

			const statusOnly = runCli(repo.getRepoPath(), ['build'], record);
			assert.equal(statusOnly.status, 0, statusOnly.stderr);
			assert.ok(!statusOnly.stderr.includes('loaded diff\n'), statusOnly.stderr);
		});
	});

	it('should show the help message', async () => {
		await withTestRepo(async (repo) => {
			const result = runCli(repo.getRepoPath(), ['--help']);
			assert.equal(result.status, 0);
			for (const command of ['build', 'preview']) {
				assert.ok(result.stdout.includes(command));
			}
			assert.doesNotMatch(result.stdout, /\binit\b/);
			assert.ok(result.stdout.includes('Localization management for open source'));
			assert.match(result.stdout, /Usage {2}lunaria <command> \[options\]/);

			const preview = runCli(repo.getRepoPath(), ['preview', '--help']);
			assert.match(
				preview.stdout,
				/Usage {2}lunaria preview \[options\]\n\n {2}Options\n {4}--port <number> +.+\n {4}--config <path> +.+\n {4}--help +.+\n/,
			);

			// Replaced by create-lunaria.
			const init = runCli(repo.getRepoPath(), ['init']);
			assert.equal(init.status, 1);
			assert.match(init.stderr, /Unknown command.*init/);
			assert.doesNotMatch(init.stderr + init.stdout, /create/);
		});
	});

	it('should fail on unknown commands and options', async () => {
		await withTestRepo(async (repo) => {
			const unknownCommand = runCli(repo.getRepoPath(), ['bulid']);
			assert.equal(unknownCommand.status, 1);
			assert.match(unknownCommand.stderr, /Unknown command.*bulid/);
			assert.ok(unknownCommand.stderr.includes('Run lunaria --help to see them.'));
			assert.equal(unknownCommand.stdout, '');

			const unknownOption = runCli(repo.getRepoPath(), ['build', '--skip-stauts']);
			assert.equal(unknownOption.status, 1);
			assert.ok(unknownOption.stderr.includes('--skip-stauts'), unknownOption.stderr);
			assert.ok(unknownOption.stderr.includes('Run lunaria build --help to see its options.'));
			assert.equal(unknownOption.stdout, '');
		});
	});

	// These would wait forever if the server doesn't answer.
	it('should only serve the preview to the machine it runs on', { timeout: 60_000 }, async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				dist: { lunaria: { 'index.html': '<title>Dashboard</title>' } },
			});

			const { port, stop } = await startPreview(repo.getRepoPath(), '0');

			try {
				const response = await fetch(`http://localhost:${port}/`);
				assert.equal(await response.text(), '<title>Dashboard</title>');

				const { address } =
					Object.values(networkInterfaces())
						.flat()
						.find((network) => network?.family === 'IPv4' && !network.internal) ?? {};
				if (address) await assert.rejects(fetch(`http://${address}:${port}/`));
			} finally {
				await stop();
			}
		});
	});

	it('should reject a port that only starts with a number', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				dist: { lunaria: { 'index.html': '<title>Dashboard</title>' } },
			});

			await assert.rejects(startPreview(repo.getRepoPath(), '39abc').then(({ stop }) => stop()));
		});
	});

	it('should preview on another port when the one asked for is taken on this machine', {
		timeout: 60_000,
	}, async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				dist: { lunaria: { 'index.html': '<title>Dashboard</title>' } },
			});

			const other = createServer().listen(0, '127.0.0.1');
			await once(other, 'listening');
			const taken = (other.address() as AddressInfo).port;

			try {
				const { port, stop } = await startPreview(repo.getRepoPath(), String(taken));

				await stop();
				assert.notEqual(Number(port), taken);
			} finally {
				other.close();
			}
		});
	});

	it('should preview the dashboard from the output directory set by integrations', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				// Integration hooks are functions, so this configuration is written as a module by hand.
				'lunaria.config.mjs': `export default {
	...${JSON.stringify(sampleValidConfig)},
	integrations: [
		{
			name: 'test',
			hooks: { setup: ({ updateConfig }) => updateConfig({ outDir: './out-sync' }) },
		},
	],
};
`,
			});

			const result = runCli(repo.getRepoPath(), ['preview']);
			assert.notEqual(result.status, 0);
			assert.ok(result.stderr.includes('out-sync'), result.stderr);
		});
	});
});

/** Makes Git clone from a local directory instead of GitHub. */
function cloneFrom(path: string) {
	return {
		GIT_CONFIG_COUNT: '1',
		GIT_CONFIG_KEY_0: `url.${path.replaceAll('\\', '/')}.insteadOf`,
		GIT_CONFIG_VALUE_0: 'https://github.com/lunaria/test.git',
	};
}
