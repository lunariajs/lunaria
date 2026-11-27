import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { withTestRepo } from '../../../../test-utils/index.ts';
import { findConfigPath, isDefaultConfigPath, loadConfig } from '../../src/config/config.ts';
import { createLunaria } from '../../src/index.ts';
import { createConfigFile, getLocalization, sampleValidConfig } from '../utils.ts';

describe('Configuration', () => {
	it('should load config from a lunaria.config file', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				src: {
					content: {
						en: { 'config.mdx': '# Config\n' },
						es: { 'config.mdx': '# Configuracion\n' },
					},
				},
			});
			repo.writeFile('lunaria.config.mjs', createConfigFile(sampleValidConfig));
			repo.commitAllChanges('add config and docs', '2024-01-01');

			const lunaria = await createLunaria({ logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/content/en/config.mdx');
			assert.ok(status);

			assert.equal(status.source.path, 'src/content/en/config.mdx');
			assert.equal(getLocalization(status, 'es').status, 'up-to-date');
		});
	});

	it('should reject with the error of a configuration that is not valid', async () => {
		await withTestRepo(async () => {
			// The process doesn't exit, so other programs can handle the error.
			await assert.rejects(
				createLunaria({
					config: { ...sampleValidConfig, locales: [] } as never,
					logLevel: 'silent',
				}),
				/locales/,
			);
		});
	});

	it('should read the config and what it imports again on each load', async () => {
		await withTestRepo(async (repo) => {
			// Like a dev server reloading a changed config in the same process.
			const writeLocales = (label: string) =>
				repo.writeFile(
					'locales.ts',
					`export const locales = [{ label: ${JSON.stringify(label)}, lang: 'es' }];\n`,
				);

			writeLocales('Spanish');
			repo.writeFile(
				'lunaria.config.ts',
				`import { locales } from './locales.ts';\nexport default { ...${JSON.stringify(sampleValidConfig)}, locales };\n`,
			);

			assert.equal((await loadConfig()).locales?.[0]?.label, 'Spanish');
			writeLocales('Español');
			assert.equal((await loadConfig()).locales?.[0]?.label, 'Español');
		});
	});

	it('should find the config file that is loaded automatically', async () => {
		await withTestRepo(async (repo) => {
			assert.equal(await findConfigPath(), undefined);

			repo.writeFile('lunaria.config.ts', createConfigFile(sampleValidConfig));
			repo.writeFile('lunaria.config.mjs', createConfigFile(sampleValidConfig));

			// The most likely extensions take precedence, in the same order used by `loadConfig()`.
			assert.equal(await findConfigPath(), repo.getFilePath('lunaria.config.mjs'));
			assert.equal(
				await findConfigPath('./lunaria.config.ts'),
				repo.getFilePath('lunaria.config.ts'),
			);
			assert.equal(await findConfigPath('./nope.config.mjs'), undefined);

			assert.equal(isDefaultConfigPath('./lunaria.config.cts'), true);
			assert.equal(isDefaultConfigPath('./config/lunaria.config.mjs'), false);
		});
	});
});
