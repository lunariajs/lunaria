import { strict as assert } from 'node:assert';
import { rmSync } from 'node:fs';
import { describe, it } from 'node:test';
import { withTestRepo } from '../../../../test-utils/index.ts';
import { createLunaria } from '../../src/index.ts';
import { sampleValidConfig } from '../utils.ts';

describe('Status at a commit', () => {
	it('should return the same status as with the commit checked out', async () => {
		await withTestRepo(async (repo) => {
			const git = (...args: string[]) => repo.runInRepo('git', args);

			repo.writeFileTree({
				src: {
					content: {
						en: {
							'guide.mdx': '# Guide\n\nOne.\n',
							'moved.mdx': '# Moved\n',
							'old.mdx': '# Old\n',
						},
						es: { 'guide.mdx': '# Guía\n\nUno.\n', 'moved.mdx': '# Movido\n' },
					},
					i18n: {
						'en.json': '{ "menu": "Menu", "search": "Search" }\n',
						'es.json': '{ "menu": "Menú", "search": "Busca" }\n',
					},
				},
			});
			repo.commitAllChanges('Add the docs', '2024-01-01');
			git('tag', 'before');

			repo.writeFile('src/content/en/guide.mdx', '# Guide\n\nOne.\nTwo.\n');
			repo.writeFile('src/content/en/start.mdx', '# Moved\n');
			repo.writeFile('src/content/en/new.mdx', '# New\n');
			repo.writeFile('src/i18n/en.json', '{ "menu": "Main menu", "search": "Search", "a": "A" }\n');
			rmSync(repo.getFilePath('src/content/en/moved.mdx'));
			rmSync(repo.getFilePath('src/content/en/old.mdx'));
			repo.commitAllChanges('Update the docs', '2024-02-01');
			git('tag', 'after');

			const lunaria = await createLunaria({
				config: {
					...sampleValidConfig,
					files: [
						...sampleValidConfig.files,
						{ include: ['src/i18n/en.json'], pattern: 'src/i18n/@lang.json', type: 'dictionary' },
					],
				},
				logLevel: 'silent',
			});
			const hash = (await lunaria.git.run(['rev-parse', 'after'])).trim();
			const paths = [
				...['guide', 'moved', 'start', 'new', 'old'].map((name) => `src/content/en/${name}.mdx`),
				'src/i18n/en.json',
			];
			const readAll = (instance = lunaria) =>
				Promise.all(paths.map((path) => instance.getFileStatus(path)));

			const expected = await readAll();
			assert.deepEqual(
				expected.map((status) => status?.localizations[0]?.status),
				['outdated', undefined, 'missing', 'missing', undefined, 'outdated'],
			);

			git('checkout', '--quiet', 'before');
			repo.writeFile('src/content/es/guide.mdx', '# Not committed\n');
			const checkedOut = await readAll();

			assert.deepEqual(await readAll(lunaria.at(hash)), expected);
			assert.deepEqual(await readAll(), checkedOut);
			assert.notDeepEqual(checkedOut, expected);
		});
	});
});
