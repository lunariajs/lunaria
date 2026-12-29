import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { withTestRepo } from '../../../../test-utils/index.ts';
import { serializeStatus } from '../../src/cli/build/serialize.ts';
import { createLunaria } from '../../src/index.ts';
import { getLocalization, sampleValidConfig } from '../utils.ts';

describe('Status', () => {
	it('should return public git metadata from real commits', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: { 'history.mdx': '# History\n' },
						es: { 'history.mdx': '# Historia\n' },
					},
				},
			});
			repo.commitAllChanges('add history file', '2024-01-01');

			repo.writeFile('src/content/en/history.mdx', '# History\n\nUpdated.\n');
			const latestHash = repo.commitAllChanges('update history file', '2024-02-01T12:30:00Z');

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});
			const status = await lunaria.getFileStatus('src/content/en/history.mdx');
			assert.ok(status);

			assert.equal(status.source.path, 'src/content/en/history.mdx');
			assert.equal(status.source.git.latestCommit.hash, latestHash);
			assert.equal(status.source.git.latestTrackedCommit.hash, latestHash);
			assert.equal(status.source.git.latestCommit.message, 'update history file');
			assert.equal(status.source.git.latestCommit.author.name, 'lunaria-test');
			assert.equal(status.source.git.latestCommit.author.email, 'lunaria-test@example.com');
			assert.equal(status.source.git.latestCommit.date.toISOString(), '2024-02-01T12:30:00.000Z');
			assert.equal(getLocalization(status, 'es').status, 'outdated');
		});
	});

	it('should leave out the files that are not committed yet', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: { 'guide.mdx': '# Guide\n', 'other.mdx': '# Other\n' },
						es: { 'guide.mdx': '# Guía\n' },
					},
				},
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			repo.writeFile('src/content/en/new.mdx', '# New\n');
			repo.writeFile('src/content/es/other.mdx', '# Otro\n');
			repo.writeFile('src/content/en/staged.mdx', '# Staged\n');
			repo.runInRepo('git', ['add', 'src/content/en/staged.mdx']);

			const lunaria = await createLunaria({ config: sampleValidConfig, logLevel: 'silent' });
			const status = await lunaria.getFullStatus();

			assert.deepEqual(
				status.map(({ source }) => source.path),
				['src/content/en/guide.mdx', 'src/content/en/other.mdx'],
			);

			const [guide, other] = status;
			assert.ok(guide && other);
			assert.equal(getLocalization(guide, 'es').status, 'up-to-date');
			assert.equal(getLocalization(other, 'es').status, 'missing');
			assert.equal(await lunaria.getFileStatus('src/content/en/new.mdx'), undefined);
		});
	});

	it('should tell what the source did since each localization was last updated', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: { 'guide.mdx': '# Guide\n\nOne.\nTwo.\n' },
						es: { 'guide.mdx': '# Guía\n' },
						fr: { 'guide.mdx': '# Guide\n' },
					},
				},
			});
			repo.commitAllChanges('add the guide', '2024-01-01');

			repo.writeFile('src/content/fr/guide.mdx', '# Guide, à jour\n');
			repo.commitAllChanges('update the french guide', '2024-02-01');

			repo.writeFile('src/content/en/guide.mdx', '# Guide\n\nOne.\nTwo, rewritten.\nThree.\n');
			repo.commitAllChanges('rewrite the guide', '2024-03-01');

			repo.writeFile('src/content/en/guide.mdx', '# Guide\n\nOne.\nTwo, rewritten.\nThree!\n');
			repo.commitAllChanges('fix typo', '2024-04-01');

			const lunaria = await createLunaria({
				config: {
					...sampleValidConfig,
					locales: [
						{ label: 'Spanish', lang: 'es' },
						{ label: 'French', lang: 'fr' },
						{ label: 'Japanese', lang: 'ja' },
					],
				},
				logLevel: 'silent',
			});
			const status = await lunaria.getFileStatus('src/content/en/guide.mdx');
			assert.ok(status);
			const changes = await lunaria.getSourceChanges(status);

			for (const lang of ['es', 'fr']) {
				assert.deepEqual(
					changes[lang]?.commits.map(({ commit, tracked }) => [commit.message, tracked]),
					[
						['fix typo', false],
						['rewrite the guide', true],
					],
					lang,
				);
			}

			// Both are compared with the same version.
			assert.equal(changes.es?.diff?.added, 2);
			assert.equal(changes.es?.diff?.removed, 1);
			assert.equal(changes.fr?.diff, changes.es?.diff);
			assert.equal(changes.ja, undefined);

			// `status.json` doesn't have the file contents.
			await assert.rejects(
				lunaria.getSourceChanges(JSON.parse(JSON.stringify(serializeStatus([status])))[0]),
				/`src\/content\/en\/guide\.mdx` has no contents, as one read from `status\.json`/,
			);
		});
	});

	it('should order commits by the history rather than by dates, like a rebased change', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: { content: { en: { 'guide.mdx': '# Guide\n' }, es: { 'guide.mdx': '# Guía\n' } } },
			});
			repo.commitAllChanges('add the guide', '2024-01-01');

			repo.writeFile('src/content/es/guide.mdx', '# La guía\n');
			repo.commitAllChanges('reword the title', '2024-02-01');

			// Written before the localization was updated, but committed after it.
			repo.writeFile('src/content/en/guide.mdx', '# Guide\n\nMore.\n');
			repo.commitAllChanges('add to the guide', '2024-01-15');

			const lunaria = await createLunaria({ config: sampleValidConfig, logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/content/en/guide.mdx');
			assert.ok(status);
			assert.equal(getLocalization(status, 'es').status, 'outdated');

			const { es } = await lunaria.getSourceChanges(status);
			assert.deepEqual(
				es?.commits.map(({ commit }) => commit.message),
				['add to the guide'],
			);
			assert.equal(es?.diff?.added, 2);
		});
	});

	it('should return the head commit', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({ src: { content: { en: { 'guide.mdx': '# Guide\n' } } } });
			const hash = repo.commitAllChanges('add guide', '2024-03-01T08:15:00Z');

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});
			const head = await lunaria.git.getHeadCommit();

			assert.ok(head);
			assert.ok(head.shortHash.length >= 7 && hash.startsWith(head.shortHash), head.shortHash);
			assert.equal(head.branch, 'main');
		});
	});

	it('should return the head commit when Git is set to show signatures', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({ src: { content: { en: { 'guide.mdx': '# Guide\n' } } } });
			repo.commitAllChanges('add guide', '2024-03-01T08:15:00Z');

			const signature = 'gpgsig -----BEGIN SSH SIGNATURE-----\n -----END SSH SIGNATURE-----';
			const commit = repo.runInRepo('git', ['cat-file', 'commit', 'HEAD']);
			repo.writeFile('.git/signed', commit.replace('\n\n', `\n${signature}\n\n`));
			const hash = repo
				.runInRepo('git', ['hash-object', '-t', 'commit', '-w', '--no-filters', '.git/signed'])
				.trim();
			repo.runInRepo('git', ['update-ref', 'HEAD', hash]);
			repo.runInRepo('git', ['config', 'log.showSignature', 'true']);

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});
			const head = await lunaria.git.getHeadCommit();

			assert.ok(head);
			assert.ok(head.shortHash.length >= 7 && hash.startsWith(head.shortHash), head.shortHash);
		});
	});

	it('should use the configured branch when the head is detached', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({ src: { content: { en: { 'guide.mdx': '# Guide\n' } } } });
			const hash = repo.commitAllChanges('add guide', '2024-03-01T08:15:00Z');
			// CI often uses a detached head.
			repo.runInRepo('git', ['checkout', '--detach']);

			const lunaria = await createLunaria({
				config: {
					...sampleValidConfig,
					repository: { name: 'yanthomasdev/lunaria', branch: 'docs' },
				},
				logLevel: 'silent',
			});
			const head = await lunaria.git.getHeadCommit();

			assert.ok(head);
			assert.ok(head.shortHash.length >= 7 && hash.startsWith(head.shortHash), head.shortHash);
			assert.equal(head.branch, 'docs');
		});
	});

	it('should return the contents of a file at a commit', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({ src: { content: { en: { 'guide.mdx': '# Guide\n' } } } });
			const firstHash = repo.commitAllChanges('add guide', '2024-03-01');

			repo.writeFile('src/content/en/guide.mdx', '# Guide\n\nUpdated.\n');
			const secondHash = repo.commitAllChanges('update guide', '2024-04-01');

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});

			assert.equal(
				await lunaria.git.getFileContentsAt('src/content/en/guide.mdx', firstHash),
				'# Guide\n',
			);
			assert.equal(
				await lunaria.git.getFileContentsAt('src/content/en/guide.mdx', secondHash),
				'# Guide\n\nUpdated.\n',
			);
		});
	});

	it('should leave the byte order mark of a file out of its contents', async () => {
		await withTestRepo(async (repo) => {
			const contents = '---\nlocalizable: true\n---\n# Guide\n';

			repo.writeFile('src/content/en/guide.mdx', `\ufeff${contents}`);
			const hash = repo.commitAllChanges('add guide', '2024-03-01');

			const lunaria = await createLunaria({
				config: { ...sampleValidConfig, tracking: { localizableProperty: 'localizable' } },
				logLevel: 'silent',
			});
			const status = await lunaria.getFileStatus('src/content/en/guide.mdx');

			assert.equal(status?.source.contents, contents);
			assert.equal(await lunaria.git.getFileContentsAt('src/content/en/guide.mdx', hash), contents);
		});
	});

	it('should run Git where the project is, and fail with what Git says', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({ site: { src: { content: { en: { 'guide.mdx': '# Guide\n' } } } } });
			repo.commitAllChanges('add guide', '2024-03-01');

			const root = process.cwd();
			process.chdir(repo.getFilePath('site'));

			try {
				const lunaria = await createLunaria({ config: sampleValidConfig, logLevel: 'silent' });

				assert.equal(await lunaria.git.run(['rev-parse', '--show-prefix']), 'site/\n');
				assert.equal(await lunaria.git.run(['log', '--format=%s']), 'add guide\n');
				await assert.rejects(lunaria.git.run(['log', 'no-such-branch']), /no-such-branch/);
			} finally {
				process.chdir(root);
			}
		});
	});

	it('should read the files asked for together without a process for each', async () => {
		await withTestRepo(async (repo) => {
			repo.runInRepo('git', ['config', 'core.autocrlf', 'false']);
			repo.writeFileTree({
				src: {
					content: {
						en: {
							'guide.mdx': '# Guide\r\n\r\nWindows line endings.\r\n',
							'sp ace': { '日本語.mdx': '# 日本語, ünïcödé\n' },
							'empty.mdx': '',
						},
					},
				},
			});
			const firstHash = repo.commitAllChanges('add the pages', '2024-03-01');

			repo.writeFile('src/content/en/guide.mdx', '# Guide\n');
			repo.writeFile('src/content/en/later.mdx', '# Later\n');
			const secondHash = repo.commitAllChanges('change the pages', '2024-04-01');

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});

			lunaria.git.run = () => {
				throw new Error('A process was started for one file.');
			};

			const contents = await Promise.allSettled(
				[
					['src/content/en/guide.mdx', firstHash],
					['src/content/en/sp ace/日本語.mdx', firstHash],
					['src/content/en/empty.mdx', secondHash],
					['src/content/en/later.mdx', firstHash],
					['src/content/en/guide.mdx', '0000000000000000000000000000000000000000'],
					// This isn't a Git option.
					['src/content/en/guide.mdx', '--batch-all-objects'],
					['src/content/en/guide.mdx', secondHash],
				].map(([path = '', hash = '']) => lunaria.git.getFileContentsAt(path, hash)),
			);

			assert.deepEqual(
				contents.map((result) => (result.status === 'fulfilled' ? result.value : result.status)),
				[
					'# Guide\r\n\r\nWindows line endings.\r\n',
					'# 日本語, ünïcödé\n',
					'',
					'rejected',
					'rejected',
					'rejected',
					'# Guide\n',
				],
			);
		});
	});

	it('should tell the tracked commits of a file from the ignored ones', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({ src: { content: { en: { 'guide.mdx': '# Guide\n' } } } });
			repo.commitAllChanges('add guide', '2024-03-01');

			repo.writeFile('src/content/en/guide.mdx', '# Guides\n');
			repo.commitAllChanges('fix typo in the guide', '2024-04-01');

			repo.writeFile('src/content/en/guide.mdx', '# Guides\n\nMore.\n');
			repo.commitAllChanges('expand guide', '2024-05-01', '@lunaria-ignore:src/content/en/*.mdx');

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});
			const commits = await lunaria.git.getFileCommits('src/content/en/guide.mdx');

			assert.deepEqual(
				commits.map((commit) => [
					commit.message,
					lunaria.git.isTrackedCommit('src/content/en/guide.mdx', commit),
				]),
				[
					['expand guide', false],
					['fix typo in the guide', false],
					['add guide', true],
				],
			);
		});
	});

	it('should report missing, outdated, and up-to-date localizations', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: {
							'current.mdx': '# Current\n',
							'missing.mdx': '# Missing\n',
							'outdated.mdx': '# Outdated\n',
						},
						es: {
							'current.mdx': '# Actual\n',
							'outdated.mdx': '# Desactualizado\n',
						},
					},
				},
			});
			repo.commitAllChanges('add docs', '2024-01-01');

			repo.writeFile('src/content/en/outdated.mdx', '# Outdated\n\nNew source content.\n');
			repo.commitAllChanges('update outdated source', '2024-02-01');

			repo.writeFile('src/content/es/current.mdx', '# Actual\n\nUpdated translation.\n');
			repo.commitAllChanges('update current translation', '2024-03-01');

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});

			const status = await lunaria.getFullStatus();
			const localizationStatuses = Object.fromEntries(
				status.map((entry) => [entry.source.path, getLocalization(entry, 'es').status]),
			);

			assert.equal(status.length, 3);
			assert.deepEqual(localizationStatuses, {
				'src/content/en/current.mdx': 'up-to-date',
				'src/content/en/missing.mdx': 'missing',
				'src/content/en/outdated.mdx': 'outdated',
			});
		});
	});

	it('should return status when called with a locale path', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: { 'locale-path.mdx': '# Locale path\n' },
						es: { 'locale-path.mdx': '# Ruta de locale\n' },
					},
				},
			});
			repo.commitAllChanges('add locale path doc', '2024-01-01');

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});

			const status = await lunaria.getFileStatus('src/content/es/locale-path.mdx');
			assert.ok(status);
			const localization = getLocalization(status, 'es');

			assert.equal(status.source.path, 'src/content/en/locale-path.mdx');
			assert.equal(localization.path, 'src/content/es/locale-path.mdx');
			assert.equal(localization.status, 'up-to-date');
		});
	});

	it('should only include localizable source files', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: {
							'localizable.mdx': '---\nlocalizable: true\n---\n# Localizable\n',
							'disabled.mdx': '---\nlocalizable: false\n---\n# Disabled\n',
							'missing-property.mdx': '---\ntitle: Missing\n---\n# Missing property\n',
							'invalid-property.mdx': '---\nlocalizable: 1\n---\n# Invalid property\n',
							'windows.mdx': '---\r\nlocalizable: true\r\n---\r\n# Windows line endings\r\n',
							'comment.mdx': '---\ntags:\n  - a\nlocalizable: true # ready\n---\n# Comment\n',
							'quoted.mdx': '---\nlocalizable: "true"\n---\n# Text, not a boolean\n',
							'nested.mdx': '---\nmeta:\n  localizable: true\n---\n# Nested\n',
							// Invalid frontmatter is checked line by line.
							'broken.mdx': '---\nlocalizable: true\n  bad: [unclosed\n---\n# Broken\n',
							'colon.mdx': '---\ntitle: Astro: the basics\nlocalizable: true\n---\n# Colon\n',
							'duplicate.mdx': '---\ntitle: A\ntitle: B\nlocalizable: true # ready\n---\n# Twice\n',
							'tabs.mdx': '---\nmeta:\n\tdraft: no\nlocalizable: true\n---\n# Tabs\n',
							'colon-disabled.mdx': '---\ntitle: A: b\nlocalizable: false\n---\n# Disabled\n',
							'colon-nested.mdx': '---\ntitle: A: b\nmeta:\n  localizable: true\n---\n# Nested\n',
							'unclosed.mdx': '---\nlocalizable: true\n# Never closed\n',
							'no-frontmatter.mdx': '# Nothing\n\n---\nlocalizable: true\n---\n',
						},
						es: {
							'localizable.mdx': '# Localizable ES\n',
						},
					},
				},
			});
			repo.commitAllChanges('add localizable docs', '2024-01-01');

			const lunaria = await createLunaria({
				config: {
					...sampleValidConfig,
					tracking: { localizableProperty: 'localizable' },
				},
				logLevel: 'silent',
			});

			const status = await lunaria.getFullStatus();

			assert.deepEqual(
				status.map((entry) => entry.source.path),
				[
					'src/content/en/broken.mdx',
					'src/content/en/colon.mdx',
					'src/content/en/comment.mdx',
					'src/content/en/duplicate.mdx',
					'src/content/en/localizable.mdx',
					'src/content/en/tabs.mdx',
					'src/content/en/windows.mdx',
				],
			);
		});
	});

	it('should list the localizations in the order of the locales', async () => {
		await withTestRepo(async (repo) => {
			const langs = ['zh-cn', 'ar', 'pt-br', 'de', 'ja', 'es', 'fr', 'ko'];

			repo.writeFileTree({
				src: {
					content: {
						en: { 'guide.mdx': '# Guide\n', 'other.mdx': '# Other\n' },
						// Half of the locales take longer to read.
						...Object.fromEntries(
							langs
								.filter((_, index) => index % 2 === 0)
								.map((lang) => [lang, { 'guide.mdx': `# ${lang}\n`, 'other.mdx': `# ${lang}\n` }]),
						),
					},
				},
			});
			repo.commitAllChanges('add the guides', '2024-01-01');

			const lunaria = await createLunaria({
				config: {
					...sampleValidConfig,
					locales: langs.map((lang) => ({ label: lang, lang })),
				},
				logLevel: 'silent',
			});

			for (const entry of await lunaria.getFullStatus()) {
				assert.deepEqual(
					entry.localizations.map(({ lang }) => lang),
					langs,
				);
			}
		});
	});
});
