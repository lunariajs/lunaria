import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { type AddressInfo, createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { stripVTControlCharacters } from 'node:util';
import { createConfigFile, runCli, sampleValidConfig, startPreview, withTestRepo } from '../utils.ts';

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

			const result = runCli(repo.getRepoPath(), ['build', '--force']);
			assert.equal(result.status, 0, result.stderr + result.stdout);

			const statusPath = repo.getFilePath(join('dist', 'lunaria', 'status.json'));
			const dashboardPath = repo.getFilePath(join('dist', 'lunaria', 'index.html'));
			assert.ok(existsSync(statusPath));
			assert.ok(existsSync(dashboardPath));

			const status = JSON.parse(readFileSync(statusPath, 'utf8'));
			assert.deepEqual(
				status.map((entry: { source: { path: string } }) => entry.source.path),
				['src/content/en/guide.mdx', 'src/content/en/missing.mdx'],
			);
			// The files' contents are not written to disk.
			assert.equal(status[0].source.contents, undefined);
			assert.equal(status[0].localizations[0].contents, undefined);

			const dashboard = readFileSync(dashboardPath, 'utf8');
			assert.ok(dashboard.includes('<title>Test Dashboard</title>'));
			assert.ok(dashboard.includes('1 done, 0 outdated, 1 missing'));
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
			// The repository as it was cloned by an earlier build, with no `docs` directory.
			repo.runInRepo('git', ['clone', '--quiet', '.', 'clones/lunaria-test']);

			const result = runCli(repo.getRepoPath(), ['build']);
			const output = stripVTControlCharacters(result.stdout + result.stderr);

			assert.notEqual(result.status, 0, output);
			assert.match(output, /rootDir/);
			// Git is installed. It's the directory to run it in that's missing.
			assert.doesNotMatch(output, /ENOENT/);
		});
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
				'--force',
				'--config',
				'./config/custom.config.mjs',
			]);
			assert.equal(result.status, 0, result.stderr + result.stdout);

			const dashboard = readFileSync(
				repo.getFilePath(join('dist', 'lunaria', 'index.html')),
				'utf8',
			);
			assert.ok(dashboard.includes('<title>Custom Path</title>'));

			const missing = runCli(repo.getRepoPath(), ['build', '--config', './nope.config.mjs']);
			assert.notEqual(missing.status, 0);
			assert.ok(missing.stderr.includes('./nope.config.mjs'));
		});
	});

	it('should pass the status to renderer components', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				// Renderer components are functions, so this configuration is written as a module by hand.
				'lunaria.config.mjs': `export default {
	...${JSON.stringify(sampleValidConfig)},
	renderer: {
		overrides: {
			statusByFile: (_, status) =>
				'<ul>' +
				status
					.map((entry) => '<li>' + entry.source.git.latestCommit.date.toISOString() + '</li>')
					.join('') +
				'</ul>',
		},
	},
};
`,
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			const result = runCli(repo.getRepoPath(), ['build', '--force']);
			assert.equal(result.status, 0, result.stderr + result.stdout);

			const dashboard = readFileSync(
				repo.getFilePath(join('dist', 'lunaria', 'index.html')),
				'utf8',
			);
			assert.ok(dashboard.includes('<li>2024-01-01T00:00:00.000Z</li>'));
		});
	});

	it('should only load what a command uses', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			// Records every module loaded while the command runs.
			const record = [
				'--import',
				`data:text/javascript,${encodeURIComponent(
					'import { registerHooks } from "node:module"; registerHooks({ resolve(specifier, context, next) { process.stderr.write("loaded " + specifier + "\\n"); return next(specifier, context); } });',
				)}`,
			];

			// The help loads only the CLI's own code, not the libraries that build the status.
			const help = runCli(repo.getRepoPath(), ['--help'], record);
			assert.equal(help.status, 0, help.stderr);
			assert.ok(help.stderr.includes('loaded consola\n'), help.stderr);
			for (const library of ['zod', 'jiti', 'yaml']) {
				assert.ok(!help.stderr.includes(`loaded ${library}\n`), library);
			}

			// A build without YAML dictionaries does not load their parser.
			const build = runCli(repo.getRepoPath(), ['build'], record);
			assert.equal(build.status, 0, build.stderr);
			assert.ok(build.stderr.includes('loaded zod\n'), build.stderr);
			assert.ok(!build.stderr.includes('loaded yaml\n'), build.stderr);
		});
	});

	it('should show the help message', async () => {
		await withTestRepo(async (repo) => {
			const result = runCli(repo.getRepoPath(), ['--help']);
			assert.equal(result.status, 0);
			for (const command of ['build', 'init', 'preview']) {
				assert.ok(result.stdout.includes(command));
			}

			const commandHelp = runCli(repo.getRepoPath(), ['build', '--help']);
			assert.ok(commandHelp.stdout.includes('--force'));
		});
	});
	it('should fail on unknown commands and options', async () => {
		await withTestRepo(async (repo) => {
			const unknownCommand = runCli(repo.getRepoPath(), ['bulid']);
			assert.equal(unknownCommand.status, 1);
			assert.match(unknownCommand.stderr, /Unknown command.*bulid/);
			assert.ok(unknownCommand.stdout.includes('Commands'), unknownCommand.stdout);

			const unknownOption = runCli(repo.getRepoPath(), ['build', '--skip-stauts']);
			assert.equal(unknownOption.status, 1);
			assert.ok(unknownOption.stderr.includes('--skip-stauts'), unknownOption.stderr);
			assert.ok(unknownOption.stdout.includes('lunaria build'), unknownOption.stdout);
		});
	});

	// A server that never answers would keep the tests waiting, so these two have a time limit.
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

	it('should preview on another port when the one asked for is taken on this machine', {
		timeout: 60_000,
	}, async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'lunaria.config.mjs': createConfigFile(sampleValidConfig),
				dist: { lunaria: { 'index.html': '<title>Dashboard</title>' } },
			});

			// Another server, on the address most servers use.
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

			// Without a build, the error names the directory the dashboard was looked for in.
			const result = runCli(repo.getRepoPath(), ['preview']);
			assert.notEqual(result.status, 0);
			assert.ok(result.stderr.includes('out-sync'), result.stderr);
		});
	});
});
