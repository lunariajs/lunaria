import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { stripVTControlCharacters } from 'node:util';
import { validateFinalConfig, validateInitialConfig } from '../../src/config/config.ts';
import type { LunariaUserConfig } from '../../src/config/types.ts';
import { runSetupHook } from '../../src/integrations/integrations.ts';
import type {
	CompleteLunariaUserConfig,
	LunariaIntegration,
} from '../../src/integrations/types.ts';
import { createLogger } from '../../src/logger/logger.ts';
import { sampleValidConfig } from '../utils.ts';

describe('Integration setup hook', async () => {
	it("should throw if it tries to update the config's `integrations` field", async () => {
		const sampleIntegration: LunariaIntegration = {
			name: '@lunariajs/test',
			hooks: { setup: ({ updateConfig }) => updateConfig({ integrations: [] }) },
		};

		await assert.rejects(
			async () =>
				await runSetupHook(
					{
						...sampleValidConfig,
						integrations: [sampleIntegration],
					},
					createLogger({ level: 'silent', label: 'test' }),
				),
			{
				name: 'Error',
				message:
					'The integration `@lunariajs/test` attempted to update the `integrations` field, which is not supported.',
			},
		);
	});

	it('should successfully update the configuration', async () => {
		const addedConfigFields: Partial<LunariaUserConfig> = {
			sourceLocale: {
				label: 'English',
				lang: 'en',
			},
			locales: [
				{ label: 'Spanish', lang: 'es' },
				{ label: 'French', lang: 'fr' },
				{ label: 'Japanese', lang: 'ja' },
			],
			files: [
				{
					include: ['src/content/**/*.mdx'],
					pattern: 'src/content/@lang/@path',
					type: 'universal',
				},
			],
		};

		const sampleIntegration: LunariaIntegration = {
			name: '@lunariajs/test',
			hooks: { setup: ({ updateConfig }) => updateConfig(addedConfigFields) },
		};

		// `integrations` is left out since it causes a non-reference equality error.
		const { integrations, ...resultingConfig } = await runSetupHook(
			{
				repository: {
					name: 'yanthomasdev/lunaria',
				},
				integrations: [sampleIntegration],
			},
			createLogger({ level: 'silent', label: 'test' }),
		);

		const { integrations: _, ...expectedConfig } = validateFinalConfig({
			repository: {
				name: 'yanthomasdev/lunaria',
			},
			...addedConfigFields,
		} as CompleteLunariaUserConfig);

		assert.deepEqual(resultingConfig, expectedConfig);
	});

	it('should successfully resolve an async hook', async () => {
		const sampleIntegration: LunariaIntegration = {
			name: '@lunariajs/test',
			hooks: {
				setup: async ({ updateConfig }) =>
					new Promise<void>((resolve) => {
						setTimeout(() => {
							resolve(
								updateConfig({
									locales: [
										{ label: 'Spanish', lang: 'es' },
										{ label: 'Português', lang: 'pt' },
									],
								}),
							);
						}, 50);
					}),
			},
		};

		const { integrations, ...expectedConfig } = validateFinalConfig({
			...sampleValidConfig,
			locales: [
				{ label: 'Spanish', lang: 'es' },
				{ label: 'Português', lang: 'pt' },
			],
		});

		const { integrations: _, ...resultingConfig } = await runSetupHook(
			{
				...sampleValidConfig,
				integrations: [sampleIntegration],
			},
			createLogger({ level: 'silent', label: 'test' }),
		);

		assert.deepEqual(resultingConfig, expectedConfig);
	});

	it('should give and take locales written as only their language', async () => {
		const labels: string[] = [];
		const sampleIntegration: LunariaIntegration = {
			name: '@lunariajs/test',
			hooks: {
				setup: ({ config, updateConfig }) => {
					// Always objects here, whichever way they're written in the configuration.
					labels.push(...(config.locales ?? []).map((locale) => locale.label));
					updateConfig({ locales: [...(config.locales ?? []), 'ja'] });
				},
			},
		};

		const { locales } = await runSetupHook(
			validateInitialConfig({
				...sampleValidConfig,
				locales: ['es'],
				integrations: [sampleIntegration],
			}),
			createLogger({ level: 'silent', label: 'test' }),
		);

		assert.deepEqual(labels, ['Español']);
		assert.deepEqual(locales, [
			{ label: 'Español', lang: 'es' },
			{ label: '日本語', lang: 'ja' },
		]);
	});

	it('should give each integration a logger labeled with its name', async (t) => {
		let stdout = '';
		t.mock.method(process.stdout, 'write', (chunk: string) => {
			stdout += chunk;
			return true;
		});

		await runSetupHook(
			{
				...sampleValidConfig,
				integrations: [
					{ name: '@lunariajs/test', hooks: { setup: ({ logger }) => logger.info('hi') } },
				],
			},
			createLogger({ label: 'lunaria' }),
		);

		assert.equal(stripVTControlCharacters(stdout), '[@lunariajs/test] hi\n');
	});
});
