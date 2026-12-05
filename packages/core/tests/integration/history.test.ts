import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { sep } from 'node:path';
import { describe, it } from 'node:test';
import { type makeTestRepo, withTestRepo } from '../../../../test-utils/index.ts';
import { createLunaria } from '../../src/index.ts';
import type { CompleteLunariaUserConfig } from '../../src/integrations/types.ts';
import { sampleValidConfig } from '../utils.ts';

describe('History', () => {
	const config = {
		...sampleValidConfig,
		files: [
			{
				include: ['docs/en/**/*.md'],
				pattern: 'docs/@lang/@path',
				type: 'universal',
			},
		],
	} satisfies CompleteLunariaUserConfig;

	// What `git log --follow` reports for a file, to compare against.
	const followed = (repo: ReturnType<typeof makeTestRepo>, path: string) =>
		repo
			.runInRepo('git', ['log', '--follow', '--format=%H', '--', path])
			.split('\n')
			.filter(Boolean);

	it('should read the commits of every file from one log', async () => {
		await withTestRepo(async (repo) => {
			for (const page of ['a', 'b', 'c']) {
				repo.writeFile(`docs/en/${page}.md`, `# ${page}\n`);
				repo.writeFile(`docs/es/${page}.md`, `# ${page} (es)\n`);
			}

			repo.commitAllChanges('add the pages', '2024-01-01');
			repo.writeFile('docs/en/a.md', '# a, changed\n');
			repo.commitAllChanges('change a page', '2024-02-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const commands: string[] = [];
			const { run } = lunaria.git;

			lunaria.git.run = (args) => {
				commands.push(args.includes('log') ? 'log' : String(args[0]));
				return run.call(lunaria.git, args);
			};

			const status = await lunaria.getFullStatus();

			assert.equal(status.length, 3);
			assert.equal(status[0]?.source.git.latestCommit.message, 'change a page');
			assert.equal(status[0]?.localizations[0]?.status, 'outdated');
			assert.equal(status[1]?.localizations[0]?.status, 'up-to-date');
			// Git runs for `HEAD`, the prefix, the commit count and one log, not once per file.
			assert.deepEqual(commands.sort(), ['log', 'rev-list', 'rev-parse', 'rev-parse']);
		});
	});

	it('should give the same commits as the log of a single file', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', '# Guide\n\nOne.\nTwo.\nThree.\nFour.\n');
			repo.writeFile('docs/en/sp ace/日本語.md', '# Name\n');
			const first = repo.commitAllChanges('add the guide', '2024-01-01', 'A body\nover two lines.');

			repo.writeFile('docs/en/guide.md', '# Guide\n\nOne.\nTwo.\nThree.\nFour.\nFive.\n');
			repo.writeFile('docs/en/sp ace/日本語.md', '# Name, changed\n');
			repo.commitAllChanges('extend the guide', '2024-02-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });

			for (const path of ['docs/en/guide.md', 'docs/en/sp ace/日本語.md']) {
				assert.deepEqual(
					(await lunaria.git.getFileCommits(path)).map(({ hash }) => hash),
					followed(repo, path),
					path,
				);
			}

			// Each commit says the same as when it is read for one file, here since the first one.
			assert.deepEqual(
				(await lunaria.git.getFileCommits('docs/en/guide.md')).slice(0, 1),
				await lunaria.git.getFileCommits('docs/en/guide.md', first),
			);
			assert.equal(
				(await lunaria.git.getFileCommits('docs/en/guide.md')).at(-1)?.body,
				'A body\nover two lines.\n',
			);
			assert.deepEqual(await lunaria.git.getFileCommits('docs/en/missing.md'), []);
		});
	});

	it('should read messages and names with any character', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', '# Guide\n');
			repo.commitAllChanges('add the guide', '2024-01-01');

			// A log split on these characters would lose this commit, and could gain a made-up one.
			const message = `change it\x1e${'0'.repeat(40)}\x1f2030-01-01\x1fMe\x1fme@example.com\x1f\x1fmade up`;
			repo.runInRepo('git', ['config', 'user.name', 'lunaria\x1ftest']);
			repo.writeFile('docs/en/guide.md', '# Guide, changed\n');
			repo.commitAllChanges(message, '2024-02-01', 'A body\x1f with\x1e them.');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const commits = await lunaria.git.getFileCommits('docs/en/guide.md');

			assert.deepEqual(
				commits.map(({ hash }) => hash),
				followed(repo, 'docs/en/guide.md'),
			);
			assert.equal(commits[0]?.message, message);
			assert.equal(commits[0]?.body, 'A body\x1f with\x1e them.\n');
			assert.equal(commits[0]?.author.name, 'lunaria\x1ftest');
		});
	});

	it('should follow a file through its renames', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/old.md', '# Guide\n\nOne.\nTwo.\nThree.\nFour.\n');
			repo.writeFile('docs/en/other.md', '# Other\n\nNothing alike.\n');
			repo.commitAllChanges('add the guide', '2024-01-01');

			repo.writeFile('docs/en/old.md', '# Guide\n\nOne.\nTwo.\nThree.\nFour.\nFive.\n');
			repo.commitAllChanges('extend the guide', '2024-02-01');

			repo.runInRepo('git', ['mv', 'docs/en/old.md', 'docs/en/new.md']);
			repo.writeFile('docs/en/new.md', '# Guide\n\nOne.\nTwo.\nThree.\nFour.\nFive.\nSix.\n');
			repo.commitAllChanges('rename the guide', '2024-03-01');

			// A file that takes the old name later is another file.
			repo.writeFile('docs/en/old.md', '# Something else entirely\n');
			repo.commitAllChanges('reuse the name', '2024-04-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });

			assert.deepEqual(
				(await lunaria.git.getFileCommits('docs/en/new.md')).map(({ message }) => message),
				['rename the guide', 'extend the guide', 'add the guide'],
			);

			for (const path of ['docs/en/new.md', 'docs/en/old.md', 'docs/en/other.md']) {
				assert.deepEqual(
					(await lunaria.git.getFileCommits(path)).map(({ hash }) => hash),
					followed(repo, path),
					path,
				);
			}
		});
	});

	it('should leave merges out, as the log of a single file does', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', 'One.\nTwo.\nThree.\nFour.\nFive.\n');
			repo.commitAllChanges('add the guide', '2024-01-01');

			repo.runInRepo('git', ['checkout', '-b', 'side']);
			repo.writeFile('docs/en/guide.md', 'One.\nTwo.\nThree.\nFour.\nFive.\nSix.\n');
			repo.commitAllChanges('change the end', '2024-02-01');

			repo.runInRepo('git', ['checkout', '-']);
			repo.writeFile('docs/en/guide.md', 'ONE.\nTwo.\nThree.\nFour.\nFive.\n');
			repo.commitAllChanges('change the start', '2024-03-01');

			repo.runInRepo('git', ['merge', 'side', '-m', 'merge the side'], {
				GIT_AUTHOR_DATE: '2024-04-01T00:00:00Z',
				GIT_COMMITTER_DATE: '2024-04-01T00:00:00Z',
			});

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const commits = await lunaria.git.getFileCommits('docs/en/guide.md');

			assert.deepEqual(
				commits.map(({ message }) => message),
				['change the start', 'change the end', 'add the guide'],
			);
			assert.deepEqual(
				commits.map(({ hash }) => hash),
				followed(repo, 'docs/en/guide.md'),
			);
		});
	});

	it('should name the files from the directory it runs in', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('site/docs/en/guide.md', '# Guide\n');
			repo.writeFile('docs/en/guide.md', '# Another guide, outside\n');
			repo.commitAllChanges('add the guides', '2024-01-01');

			repo.writeFile('docs/en/guide.md', '# Another guide, changed\n');
			repo.commitAllChanges('change the guide outside', '2024-02-01');

			const root = process.cwd();
			process.chdir(repo.getFilePath('site'));

			try {
				const lunaria = await createLunaria({ config, logLevel: 'silent' });

				assert.deepEqual(
					(await lunaria.git.getFileCommits('docs/en/guide.md')).map(({ message }) => message),
					['add the guides'],
				);
			} finally {
				process.chdir(root);
			}
		});
	});

	it('should read the history the same with any Git settings', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('site/docs/en/guide.md', '# Guide\n');
			repo.writeFile('site/docs/es/guide.md', '# Guía\n');
			repo.commitAllChanges('add the guide', '2024-01-01');
			// Leaves the first commit without files, and names files from the current directory.
			repo.runInRepo('git', ['config', 'log.showRoot', 'false']);
			repo.runInRepo('git', ['config', 'diff.relative', 'true']);
			process.chdir('site');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const [entry] = await lunaria.getFullStatus();

			assert.equal(entry?.source.git.latestCommit.message, 'add the guide');
			assert.equal(entry?.localizations[0]?.status, 'up-to-date');
		});
	});

	it('should read the history of files from outside the directory it runs in', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', '# Guide\n\nOne.\nTwo.\nThree.\nFour.\n');
			repo.writeFile('shared/en/ui.json', '{ "hello": "Hello" }\n');
			repo.writeFile('site/package.json', '{}\n');
			repo.commitAllChanges('add the files', '2024-01-01');

			// The docs move into the directory Lunaria runs in, and bring their history along.
			repo.runInRepo('git', ['mv', 'docs', 'site/docs']);
			repo.commitAllChanges('move the docs', '2024-02-01');

			const root = process.cwd();
			process.chdir(repo.getFilePath('site'));

			try {
				const lunaria = await createLunaria({ config, logLevel: 'silent' });

				assert.deepEqual(
					(await lunaria.git.getFileCommits('docs/en/guide.md')).map(({ message }) => message),
					['move the docs', 'add the files'],
				);
				assert.deepEqual(
					(await lunaria.git.getFileCommits('../shared/en/ui.json')).map(({ message }) => message),
					['add the files'],
				);
				// Their contents at a commit are looked up from that directory too.
				assert.deepEqual(
					await Promise.all(
						['docs/en/guide.md', '../shared/en/ui.json'].map((path) =>
							lunaria.git.getFileContentsAt(path, 'HEAD'),
						),
					),
					['# Guide\n\nOne.\nTwo.\nThree.\nFour.\n', '{ "hello": "Hello" }\n'],
				);
			} finally {
				process.chdir(root);
			}
		});
	});

	it('should keep the history of a path that another file takes in place', async () => {
		await withTestRepo(async (repo) => {
			const page = (name: string) =>
				`# ${name}\n\n${Array.from({ length: 40 }, (_, line) => `${name}, line ${line}.`).join('\n')}\n`;

			repo.writeFile('docs/en/intro.md', page('Intro'));
			repo.writeFile('docs/en/overview.md', page('Overview'));
			repo.commitAllChanges('add the pages', '2024-01-01');

			repo.writeFile('docs/en/intro.md', `${page('Intro')}More.\n`);
			repo.commitAllChanges('change the intro', '2024-02-01');

			repo.writeFile('docs/en/overview.md', `${page('Overview')}More.\n`);
			repo.commitAllChanges('change the overview', '2024-03-01');

			repo.runInRepo('git', ['mv', 'docs/en/intro.md', 'docs/en/getting-started.md']);
			repo.runInRepo('git', ['mv', 'docs/en/overview.md', 'docs/en/intro.md']);
			repo.commitAllChanges('reorganize', '2024-04-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });

			// Without `-B`, the path keeps its history, and the file moved away starts anew.
			assert.deepEqual(
				(await lunaria.git.getFileCommits('docs/en/getting-started.md')).map(
					({ message }) => message,
				),
				['reorganize'],
			);
			assert.deepEqual(
				(await lunaria.git.getFileCommits('docs/en/intro.md')).map(({ message }) => message),
				['reorganize', 'change the intro', 'add the pages'],
			);
		});
	});

	it('should start the history of a copy kept of a file that was written anew', async () => {
		await withTestRepo(async (repo) => {
			const page = (name: string) =>
				`# ${name}\n\n${Array.from({ length: 40 }, (_, line) => `${name}, line ${line}.`).join('\n')}\n`;

			repo.writeFile('docs/en/guide.md', page('Guide'));
			repo.writeFile('docs/en/other.md', page('Other'));
			repo.commitAllChanges('add the pages', '2024-01-01');

			repo.writeFile('docs/en/guide-v1.md', page('Guide'));
			repo.writeFile('docs/en/guide.md', page('Another guide entirely'));
			repo.writeFile('docs/en/other.md', `${page('Other')}More.\n`);
			repo.commitAllChanges('write the guide anew', '2024-02-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });

			// The rewritten file keeps the history of its path, like any change, and its copy starts anew.
			for (const path of ['docs/en/guide.md', 'docs/en/other.md']) {
				assert.deepEqual(
					(await lunaria.git.getFileCommits(path)).map(({ message }) => message),
					['write the guide anew', 'add the pages'],
					path,
				);
			}
			assert.deepEqual(
				(await lunaria.git.getFileCommits('docs/en/guide-v1.md')).map(({ message }) => message),
				['write the guide anew'],
			);
		});
	});

	it('should read a range of commits the same way', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', '# Guide\n\nOne.\nTwo.\nThree.\nFour.\n');
			const first = repo.commitAllChanges('add the guide', '2024-01-01');

			repo.writeFile('docs/en/guide.md', '# Guide\n\nOne.\nTwo.\nThree.\nFour.\nFive.\n');
			repo.commitAllChanges('extend the guide', '2024-02-01');

			// A localization that starts as a copy of its source is not the source.
			repo.writeFile('docs/es/guide.md', '# Guide\n\nOne.\nTwo.\nThree.\nFour.\nFive.\n');
			repo.commitAllChanges('add the localization', '2024-03-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });

			assert.deepEqual(
				(await lunaria.git.getFileCommits('docs/es/guide.md', first)).map(({ message }) => message),
				['add the localization'],
			);
			assert.deepEqual(
				(await lunaria.git.getFileCommits('docs/en/guide.md', first)).map(({ message }) => message),
				['extend the guide'],
			);
		});
	});

	it('should read the history again once there are new commits', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', '# Guide\n');
			repo.writeFile('docs/es/guide.md', '# Guía\n');
			repo.commitAllChanges('add the guide', '2024-01-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const [before] = await lunaria.getFullStatus();
			assert.equal(before?.localizations[0]?.status, 'up-to-date');

			repo.writeFile('docs/en/guide.md', '# Guide, changed\n');
			repo.commitAllChanges('change the guide', '2024-02-01');

			const [after] = await lunaria.getFullStatus();
			assert.equal(after?.source.git.latestCommit.message, 'change the guide');
			assert.equal(after?.localizations[0]?.status, 'outdated');

			repo.writeFile('docs/es/guide.md', '# Guía, cambiada\n');
			repo.commitAllChanges('change the localization', '2024-03-01');

			const file = await lunaria.getFileStatus('docs/en/guide.md');
			assert.equal(file?.localizations[0]?.status, 'up-to-date');
		});
	});

	it('should keep the order of the commits when one is made during a read', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', '# Guide\n');
			repo.writeFile('docs/es/guide.md', '# Guía\n');
			repo.commitAllChanges('add the guide', '2024-01-01');
			repo.writeFile('docs/en/guide.md', '# Guide, changed\n');
			repo.commitAllChanges('change the guide', '2024-02-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const { run } = lunaria.git;
			const isLogRead = Promise.withResolvers<void>();
			const canFinish = Promise.withResolvers<void>();

			// The first log finishes after the second.
			lunaria.git.run = async (args) => {
				if (!args.includes('log')) return run.call(lunaria.git, args);

				lunaria.git.run = run;
				const log = await lunaria.git.run(args);
				isLogRead.resolve();
				await canFinish.promise;
				return log;
			};

			const first = lunaria.getFileStatus('docs/en/guide.md');
			await isLogRead.promise;

			repo.writeFile('README.md', '# Docs\n');
			repo.commitAllChanges('add a file', '2024-03-01');
			await lunaria.getFileStatus('docs/en/guide.md');

			canFinish.resolve();
			assert.equal((await first)?.localizations[0]?.status, 'outdated');

			const last = await lunaria.getFileStatus('docs/en/guide.md');
			assert.equal(last?.localizations[0]?.status, 'outdated');
		});
	});

	it('should not keep a log that failed', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', '# Guide\n');
			repo.commitAllChanges('add the guide', '2024-01-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const { run } = lunaria.git;

			lunaria.git.run = () => {
				lunaria.git.run = run;
				return Promise.reject(new Error('git failed'));
			};

			await assert.rejects(lunaria.git.getFileCommits('docs/en/guide.md'), /git failed/);
			assert.equal((await lunaria.git.getFileCommits('docs/en/guide.md')).length, 1);
		});
	});

	it('should read the whole history as of one commit', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', '# Guide\n');
			repo.commitAllChanges('add the guide', '2024-01-01');

			repo.writeFile('docs/en/guide.md', '# Guide, changed\n');
			repo.commitAllChanges('change the guide', '2024-02-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const commands: string[][] = [];
			const { run } = lunaria.git;

			lunaria.git.run = async (args) => {
				const output = await run.call(lunaria.git, args);

				commands.push(args);
				// A commit made while the history is being read.
				if (commands.length === 1) {
					repo.writeFile('docs/en/guide.md', '# Guide, changed again\n');
					repo.commitAllChanges('change the guide again', '2024-03-01');
				}

				return output;
			};

			assert.deepEqual(
				(await lunaria.git.getFileCommits('docs/en/guide.md')).map(({ message }) => message),
				['change the guide', 'add the guide'],
			);
			// Only a range given from outside needs `--end-of-options`, which Git has since 2.24.
			assert.ok(commands.every((args) => !args.includes('--end-of-options')));
		});
	});

	it('should read a range once for all its files', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/a.md', '# A\n');
			repo.writeFile('docs/en/b.md', '# B\n');
			const first = repo.commitAllChanges('add the pages', '2024-01-01');

			repo.writeFile('docs/en/a.md', '# A, changed\n');
			repo.writeFile('docs/en/b.md', '# B, changed\n');
			repo.commitAllChanges('change the pages', '2024-02-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			let logs = 0;
			const { run } = lunaria.git;

			lunaria.git.run = (args) => {
				if (args.includes('log')) logs++;
				return run.call(lunaria.git, args);
			};

			for (const path of ['docs/en/a.md', 'docs/en/b.md', 'docs/en/a.md']) {
				assert.deepEqual(
					(await lunaria.git.getFileCommits(path, first)).map(({ message }) => message),
					['change the pages'],
				);
			}

			assert.equal(logs, 1);
		});
	});

	it('should find a file however its path is written, and hand out its own commits', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', '# Guide\n');
			repo.commitAllChanges('add the guide', '2024-01-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });

			for (const path of ['./docs/en/guide.md', 'docs//en/./guide.md', 'docs/en/../en/guide.md']) {
				assert.equal((await lunaria.git.getFileCommits(path)).length, 1, path);
			}

			if (sep === '\\') {
				assert.equal((await lunaria.git.getFileCommits('docs\\en\\guide.md')).length, 1);
			}

			// Every call shares the commits, so they're frozen.
			const commits = await lunaria.git.getFileCommits('docs/en/guide.md');
			const [commit] = commits;
			assert.ok(commit);
			assert.ok(Object.isFrozen(commits) && Object.isFrozen(commit));
			assert.throws(() => {
				(commit as { message: string }).message = 'another message';
			}, TypeError);
			assert.throws(() => {
				(commit.author as { name: string }).name = 'Someone else';
			}, TypeError);
			assert.equal((await lunaria.git.getFileCommits('docs/en/guide.md'))[0], commit);
		});
	});

	it('should never read a range as an option of Git', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('docs/en/guide.md', '# Guide\n');
			repo.commitAllChanges('add the guide', '2024-01-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });

			// As an option, this would have Git write its output to a file.
			await assert.rejects(
				lunaria.git.getFileCommits('docs/en/guide.md', '--output=leaked', 'txt'),
			);
			assert.deepEqual(readdirSync(repo.getRepoPath()).sort(), ['.git', 'docs']);
		});
	});

	it('should read a long history in parts, as one', async () => {
		await withTestRepo(async (repo) => {
			// Too many commits to make one by one. Each one changes one of three pages.
			const imported = spawnSync('git', ['fast-import', '--quiet'], {
				cwd: repo.getRepoPath(),
				input: Array.from({ length: 1200 }, (_, index) => {
					const contents = `# Page ${index % 3}\n\nChange ${index}.\n`;

					return [
						'commit refs/heads/long',
						`mark :${index + 1}`,
						`committer lunaria-test <lunaria-test@example.com> ${1700000000 + index * 60} +0000`,
						`data ${`change ${index}`.length}`,
						`change ${index}`,
						...(index > 0 ? [`from :${index}`] : []),
						`M 100644 inline docs/en/page-${index % 3}.md`,
						`data ${contents.length}`,
						contents,
					].join('\n');
				}).join(''),
			});
			assert.equal(imported.status, 0, String(imported.stderr));

			repo.runInRepo('git', ['checkout', '-f', 'long']);

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			let logs = 0;
			const { run } = lunaria.git;

			lunaria.git.run = (args) => {
				if (args.includes('log')) logs++;
				return run.call(lunaria.git, args);
			};

			for (const path of ['docs/en/page-0.md', 'docs/en/page-1.md', 'docs/en/page-2.md']) {
				const commits = await lunaria.git.getFileCommits(path);

				assert.equal(commits.length, 400, path);
				assert.deepEqual(
					commits.map(({ hash }) => hash),
					followed(repo, path),
					path,
				);
			}

			// One part per 500 commits, up to the processor count.
			assert.equal(logs, Math.min(3, availableParallelism()));
		});
	});
});
