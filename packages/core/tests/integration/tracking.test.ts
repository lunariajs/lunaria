import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { withTestRepo } from '../../../../test-utils/index.ts';
import { createLunaria } from '../../src/index.ts';
import { type CompleteLunariaUserConfig, getLocalization, sampleValidConfig } from '../utils.ts';

describe('Tracking', () => {
	it('should track source files matching include, exclude, and files entries', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: {
							'page.mdx': '# Page\n',
							'draft.mdx': '# Draft\n',
						},
						es: {
							'locale-only.mdx': '# Locale only\n',
						},
					},
				},
				docs: {
					'guide.md': '# Guide\n',
				},
				i18n: {
					es: {
						'guide.md': '# Guia\n',
					},
				},
			});

			const config = {
				...sampleValidConfig,
				files: [
					{
						include: ['src/content/**/*.mdx'],
						exclude: ['src/content/**/draft.mdx'],
						pattern: 'src/content/@lang/@path',
						type: 'universal',
					},
					{
						include: ['docs/**/*.md'],
						pattern: {
							source: 'docs/@path',
							locales: 'i18n/@lang/@path',
						},
						type: 'universal',
					},
				],
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({
				config,
				logLevel: 'silent',
			});
			const sourcePaths = await lunaria.getSourcePaths();

			assert.deepEqual(sourcePaths, ['src/content/en/page.mdx', 'docs/guide.md']);
		});
	});

	it('should always leave out the files in any `node_modules` folder', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				node_modules: { dependency: { 'en.md': '# Dependency\n' } },
				packages: {
					site: {
						'en.md': '# Site\n',
						node_modules: { dependency: { 'en.md': '# Dependency\n' } },
					},
				},
			});

			for (const exclude of [undefined, ['drafts/**']]) {
				const lunaria = await createLunaria({
					config: {
						...sampleValidConfig,
						files: [
							{ include: ['**/en.md'], exclude, pattern: '@path/@lang.md', type: 'universal' },
						],
					},
					logLevel: 'silent',
				});

				assert.deepEqual(await lunaria.getSourcePaths(), ['packages/site/en.md']);
				assert.ok(lunaria.findFilesEntry('packages/site/en.md'));
				assert.equal(
					lunaria.findFilesEntry('packages/site/node_modules/dependency/en.md'),
					undefined,
				);
			}
		});
	});

	it('should track a file once when more than one `files` entry matches it', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({ docs: { en: { 'a.md': '# A\n', 'b.md': '# B\n' } } });

			const lunaria = await createLunaria({
				config: {
					...sampleValidConfig,
					files: [
						{ include: ['docs/en/b.md'], pattern: 'docs/@lang/@path', type: 'universal' },
						{ include: ['docs/en/*.md'], pattern: 'docs/@lang/@path', type: 'universal' },
					],
				},
				logLevel: 'silent',
			});

			assert.deepEqual(await lunaria.getSourcePaths(), ['docs/en/b.md', 'docs/en/a.md']);
		});
	});

	it('should leave the same files out of an entry as when it lists them', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				docs: { en: { 'a.md': '# A\n', drafts: { 'b.md': '# B\n' } } },
			});

			for (const patterns of [
				{ include: ['docs/en/**/*.md'], exclude: ['docs/en/drafts'] },
				{ include: ['docs/en/**/*.md'], exclude: ['docs/en/drafts/'] },
				{ include: ['docs/en/**/*.md', '!docs/en/drafts/b.md'] },
				{ include: ['docs/en/**/*.md', '!**/drafts'] },
			]) {
				const lunaria = await createLunaria({
					config: {
						...sampleValidConfig,
						files: [{ ...patterns, pattern: 'docs/@lang/@path', type: 'universal' }],
					},
					logLevel: 'silent',
				});

				assert.deepEqual(await lunaria.getSourcePaths(), ['docs/en/a.md']);
				assert.ok(lunaria.findFilesEntry('docs/es/a.md'));
				assert.equal(lunaria.findFilesEntry('docs/es/drafts/b.md'), undefined);
			}
		});
	});

	it('should ignore commits with @lunaria-ignore directives', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: { 'guide.mdx': '# Guide\n' },
						es: { 'guide.mdx': '# Guia\n' },
					},
				},
			});
			const trackedHash = repo.commitAllChanges('add guide', '2024-01-01');

			repo.writeFile('src/content/en/guide.mdx', '# Guide\n\nFormatting-only change.\n');
			const ignoredHash = repo.commitAllChanges(
				'update guide formatting',
				'2024-02-01',
				'@lunaria-ignore:src/content/en/guide.mdx',
			);

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});

			const status = await lunaria.getFileStatus('src/content/en/guide.mdx');
			assert.ok(status);

			assert.equal(status.source.git.latestCommit.hash, ignoredHash);
			assert.equal(status.source.git.latestTrackedCommit.hash, trackedHash);
			assert.equal(getLocalization(status, 'es').status, 'up-to-date');
		});
	});

	it('should ignore commits with configured ignored keywords', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: { 'keywords.mdx': '# Keywords\n' },
						es: { 'keywords.mdx': '# Palabras clave\n' },
					},
				},
			});
			const trackedHash = repo.commitAllChanges('add keywords doc', '2024-01-01');

			repo.writeFile('src/content/en/keywords.mdx', '# Keywords\n\nTypo fixed.\n');
			const ignoredHash = repo.commitAllChanges('fix typo in keywords doc', '2024-02-01');

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});

			const status = await lunaria.getFileStatus('src/content/en/keywords.mdx');
			assert.ok(status);

			assert.equal(status.source.git.latestCommit.hash, ignoredHash);
			assert.equal(status.source.git.latestTrackedCommit.hash, trackedHash);
			assert.equal(getLocalization(status, 'es').status, 'up-to-date');
		});
	});

	it('should track only commits with matching @lunaria-track directives', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: {
							'current.mdx': '# Current\n',
							'other.mdx': '# Other\n',
						},
						es: {
							'current.mdx': '# Actual\n',
							'other.mdx': '# Otro\n',
						},
					},
				},
			});
			const initialHash = repo.commitAllChanges('add tracked docs', '2024-01-01');

			repo.writeFile('src/content/en/current.mdx', '# Current\n\nUpdated.\n');
			repo.writeFile('src/content/en/other.mdx', '# Other\n\nUpdated.\n');
			const directiveHash = repo.commitAllChanges(
				'update tracked docs',
				'2024-02-01',
				'@lunaria-track:src/content/en/other.mdx',
			);

			const lunaria = await createLunaria({
				config: sampleValidConfig,
				logLevel: 'silent',
			});

			const currentStatus = await lunaria.getFileStatus('src/content/en/current.mdx');
			const otherStatus = await lunaria.getFileStatus('src/content/en/other.mdx');
			assert.ok(currentStatus);
			assert.ok(otherStatus);

			assert.equal(currentStatus.source.git.latestCommit.hash, directiveHash);
			assert.equal(currentStatus.source.git.latestTrackedCommit.hash, initialHash);
			assert.equal(otherStatus.source.git.latestCommit.hash, directiveHash);
			assert.equal(otherStatus.source.git.latestTrackedCommit.hash, directiveHash);
		});
	});
});
