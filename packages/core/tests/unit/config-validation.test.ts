import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { validateFinalConfig, validateInitialConfig } from '../../src/config/config.ts';
import { sampleValidConfig } from '../utils.ts';

describe('Configuration validation', () => {
	it('should throw when invalid', () => {
		// @ts-expect-error - Testing invalid config
		assert.throws(() => validateFinalConfig({ foo: 'bar' }));
	});

	it('should build a dashboard unless it is turned off', () => {
		assert.deepEqual(validateFinalConfig(sampleValidConfig).dashboard, {
			basesToHide: [],
			favicon: [],
			customCss: [],
			badge: true,
			layout: 'multi-page',
			placeholders: /\{\{[^{}]+\}\}|\{[^{}]+\}/,
			ui: { lang: 'en', dir: 'ltr' },
			slots: {},
			overrides: {},
		});
		assert.equal(validateFinalConfig({ ...sampleValidConfig, dashboard: false }).dashboard, false);

		const banner = () => 'Content';
		const validated = validateFinalConfig(
			validateInitialConfig({ ...sampleValidConfig, dashboard: { slots: { banner } } }) as never,
		);
		assert.equal(validated.dashboard ? validated.dashboard.slots.banner : undefined, banner);

		assert.doesNotThrow(() =>
			validateFinalConfig({
				...sampleValidConfig,
				dashboard: {
					title: 'Docs',
					description: 'The status of the docs',
					site: 'https://example.com/',
					basesToHide: ['src/content/'],
					customCss: ['./custom.css'],
					favicon: './favicon.svg',
					ui: { lang: 'en', dir: 'ltr', 'overview.title': 'By locale' },
				},
			}),
		);

		for (const validate of [validateInitialConfig, validateFinalConfig]) {
			for (const [dashboard, message] of [
				[true, /- dashboard: /],
				[{ badge: 'yes' }, /- dashboard\.badge: /],
				[{ layout: 'two-pages' }, /- dashboard\.layout: /],
				[{ ui: { dir: 'up' } }, /- dashboard\.ui\.dir: /],
				[
					{ favicon: { inline: './favicon.svg' } },
					/- dashboard\.favicon: .*\n> Expected type `"string" \| "array"`/,
				],
				[{ customCSS: [] }, /- dashboard: .*customCSS/],
				[{ logo: { src: './logo.svg', altt: 'Logo' } }, /- dashboard\.logo: .*altt/],
				[{ ui: { 'overview.titel': 'x' } }, /- dashboard\.ui: .*overview\.titel/],
				[{ slots: { afterTitel: () => '' } }, /- dashboard\.slots: .*afterTitel/],
				[
					{ overrides: { footer: '<footer>' } },
					/- The `footer` override of the dashboard should be a function/,
				],
			] as const) {
				assert.throws(
					() => validate({ ...sampleValidConfig, dashboard } as never),
					{ message },
					JSON.stringify(dashboard),
				);
			}
		}
	});

	it('should throw when an option is not one it knows', () => {
		const [file] = sampleValidConfig.files;

		for (const [config, message] of [
			// An option of v0.3, which would otherwise silently stop working.
			[{ renderer: {} }, /- .*renderer/],
			[{ repository: { name: 'a/b', brnach: 'main' } }, /- repository: .*brnach/],
			[
				{ sourceLocale: { label: 'English', lang: 'en', direction: 'x' } },
				/- sourceLocale: .*direction/,
			],
			[{ files: [{ ...file, ignore: [] }] }, /- files\.0: .*ignore/],
			[
				{ files: [{ ...file, pattern: { source: '@path', locale: '@path', locales: '@path' } }] },
				/- files\.0\.pattern/,
			],
			[{ files: [{ ...file, type: 'universal', merge: {} }] }, /- files\.0: .*merge/],
			[{ tracking: { ignoreKeywords: ['typo'] } }, /- tracking: .*ignoreKeywords/],
			[{ dictionary: { format: [] } }, /- dictionary: .*format/],
		] as const) {
			for (const validate of [validateInitialConfig, validateFinalConfig]) {
				assert.throws(
					() => validate({ ...sampleValidConfig, ...config } as never),
					{ message },
					JSON.stringify(config),
				);
			}
		}
	});

	it('should take a locale as only its language, labeled with the name of the language', () => {
		const config = {
			...sampleValidConfig,
			sourceLocale: 'en',
			locales: [
				'pt-BR',
				{ lang: 'ja' },
				{ label: '简体中文', lang: 'zh-CN' },
				// Node has no Aragonese names, and would use the language of the computer.
				'an',
				'pseudo',
				'pt_BR',
			],
		};
		const locales = [
			{ label: 'Português (Brasil)', lang: 'pt-BR' },
			{ label: '日本語', lang: 'ja' },
			{ label: '简体中文', lang: 'zh-CN' },
			{ label: 'Aragonese', lang: 'an' },
			{ label: 'pseudo', lang: 'pseudo' },
			{ label: 'pt_BR', lang: 'pt_BR' },
		];

		for (const validated of [
			validateInitialConfig(config),
			// Both run on every configuration, one before and one after the setup hooks.
			validateFinalConfig(validateInitialConfig(config) as never),
		]) {
			assert.deepEqual(validated.sourceLocale, { label: 'English', lang: 'en' });
			assert.deepEqual(validated.locales, locales);
		}

		assert.deepEqual(
			validateInitialConfig({
				...config,
				locales: [{ lang: 'es', parameters: { tag: 'es-ES' } }],
			}).locales,
			[{ label: 'Español', lang: 'es', parameters: { tag: 'es-ES' } }],
		);
	});

	it('should explain a locale of the wrong type', () => {
		const expected = 'Expected a language, like `"es"`, or an object with its `lang`';

		for (const [config, message] of [
			[{ locales: ['es', 3] }, `- locales.1: ${expected}`],
			[{ sourceLocale: ['en'] }, `- sourceLocale: ${expected}`],
			[{ locales: 'es' }, '- locales: Expected type `"array"`, received `"string"`'],
			[{ locales: [{ label: 'Spanish' }] }, '- locales.0.lang: Required'],
		] as const) {
			for (const validate of [validateInitialConfig, validateFinalConfig]) {
				assert.throws(
					() => validate({ ...sampleValidConfig, ...config } as never),
					(error: Error) => error.message.split('\n').includes(message),
					message,
				);
			}
		}

		assert.throws(
			() => validateFinalConfig({ ...sampleValidConfig, sourceLocale: undefined } as never),
			/^- sourceLocale: Required$/m,
		);
	});

	it('should throw when there are repeated locales', () => {
		const repeated = validateInitialConfig({ ...sampleValidConfig, locales: ['es', 'es'] });
		assert.throws(() => validateFinalConfig(repeated as never), /Repeated `locales` value/);

		assert.throws(() =>
			validateFinalConfig({
				...sampleValidConfig,
				locales: [
					{
						label: 'English',
						lang: 'en',
					},
				],
			}),
		);
	});

	it('should accept unset `sourceLocale`, `locales`, and `files` before setup hook', () => {
		assert.doesNotThrow(() =>
			validateInitialConfig({
				...sampleValidConfig,
				files: undefined,
				locales: undefined,
				sourceLocale: undefined,
			}),
		);
	});

	it("should throw when `sourceLocale`, `locales`, and `files` aren't set after setup hook", () => {
		const incompleteConfig = {
			...sampleValidConfig,
			files: undefined,
			locales: undefined,
			sourceLocale: undefined,
		};

		// @ts-expect-error - Testing an incomplete config
		assert.throws(() => validateFinalConfig(incompleteConfig));
	});

	it('should not accept relative paths in rootDir property', () => {
		assert.throws(() =>
			validateFinalConfig({
				...sampleValidConfig,
				repository: { name: 'yanthomasdev/lunaria', rootDir: './examples/starlight/' },
			}),
		);
		assert.throws(() =>
			validateFinalConfig({
				...sampleValidConfig,
				repository: { name: 'yanthomasdev/lunaria', rootDir: '../examples/starlight/' },
			}),
		);
	});

	it('should remove trailing slashes from repository properties', () => {
		const resultingConfig = validateFinalConfig({
			...sampleValidConfig,
			repository: {
				name: 'yanthomasdev/lunaria/',
				rootDir: 'examples/starlight/',
			},
		});

		assert.equal(resultingConfig.repository.name, 'yanthomasdev/lunaria');
		assert.equal(resultingConfig.repository.rootDir, 'examples/starlight');
	});

	it('should throw when not all locales share the same parameters keys', () => {
		assert.throws(() =>
			validateFinalConfig({
				...sampleValidConfig,
				sourceLocale: {
					lang: 'en',
					label: 'English',
					parameters: {
						tag: 'en',
					},
				},
				locales: [
					{
						label: 'Simplified Chinese',
						lang: 'zh-cn',
						parameters: {
							tag: 'zh-CN',
							some: 'value',
						},
					},
				],
			}),
		);
		assert.throws(() =>
			validateFinalConfig({
				...sampleValidConfig,
				sourceLocale: {
					lang: 'en',
					label: 'English',
				},
				locales: [
					{
						label: 'Simplified Chinese',
						lang: 'zh-cn',
						parameters: {
							tag: 'zh-CN',
							some: 'value',
						},
					},
				],
			}),
		);
	});

	it('should accept locale parameters with matching keys in different order', () => {
		assert.doesNotThrow(() =>
			validateFinalConfig({
				...sampleValidConfig,
				sourceLocale: {
					lang: 'en',
					label: 'English',
					parameters: {
						language: 'en',
						region: 'US',
					},
				},
				locales: [
					{
						label: 'Spanish',
						lang: 'es',
						parameters: {
							region: 'ES',
							language: 'es',
						},
					},
				],
			}),
		);
	});

	it('should only accept parameter names usable in a pattern', () => {
		const withParameters = (parameters: Record<string, string>) => ({
			...sampleValidConfig,
			sourceLocale: { lang: 'en', label: 'English', parameters },
			locales: [{ label: 'Spanish', lang: 'es', parameters }],
		});

		// `@my-tag` would be read as `@my` followed by `-tag`.
		assert.throws(
			() => validateFinalConfig(withParameters({ 'my-tag': 'x' })),
			/Parameter names can only contain letters, numbers, and underscores/,
		);
		assert.throws(() => validateFinalConfig(withParameters({ 'my tag': 'x' })));
		assert.doesNotThrow(() => validateFinalConfig(withParameters({ my_tag2: 'x' })));
	});

	it('should throw when a locale omits configured parameters', () => {
		assert.throws(() =>
			validateFinalConfig({
				...sampleValidConfig,
				sourceLocale: {
					lang: 'en',
					label: 'English',
					parameters: {
						tag: 'en',
					},
				},
				locales: [
					{
						label: 'Spanish',
						lang: 'es',
					},
				],
			}),
		);
	});

	it('should throw when the external repository would be cloned into the output directory', () => {
		// The output directory is emptied before each build, which would delete the clone.
		for (const cloneDir of ['./lunaria/history', './lunaria', 'lunaria/nested/../history/']) {
			assert.throws(
				() =>
					validateFinalConfig({
						...sampleValidConfig,
						external: true,
						outDir: './lunaria',
						cloneDir,
					}),
				{ message: /`cloneDir`.*`outDir`/ },
				cloneDir,
			);
		}

		for (const config of [
			{ external: true, outDir: './lunaria', cloneDir: './lunaria-history' },
			{ external: true, outDir: './lunaria/dashboard', cloneDir: './lunaria' },
			// Nothing is cloned for a repository that is not external.
			{ external: false, outDir: './lunaria', cloneDir: './lunaria/history' },
		]) {
			assert.doesNotThrow(() => validateFinalConfig({ ...sampleValidConfig, ...config }));
		}
	});

	it('should only accept dictionary formats that say what they read, and how', () => {
		const format = { name: 'properties', extensions: ['.properties'], parse: () => ({}) };

		assert.deepEqual(validateFinalConfig(sampleValidConfig).dictionary, { formats: [] });
		assert.doesNotThrow(() =>
			validateFinalConfig({
				...sampleValidConfig,
				dictionary: {
					formats: [format, { ...format, serialize: () => '' }],
				},
			}),
		);

		for (const invalid of [
			{ ...format, name: '' },
			{ ...format, extensions: [] },
			// An extension starts with its dot, like in a file name.
			{ ...format, extensions: ['properties'] },
			{ ...format, parse: undefined },
			{ ...format, serialize: 'not a function' },
		]) {
			assert.throws(
				() =>
					validateFinalConfig({
						...sampleValidConfig,
						dictionary: { formats: [invalid] },
					} as never),
				JSON.stringify(invalid),
			);
		}
	});

	it('should throw when a merge target lang is not a configured locale', () => {
		assert.throws(() =>
			validateFinalConfig({
				...sampleValidConfig,
				files: [
					{
						include: ['src/content/**/*.mdx'],
						pattern: 'src/content/@lang/@path',
						type: 'dictionary',
						merge: { fr: ['es'] },
					},
				],
			}),
		);
	});

	it('should throw when a merge base lang is not a configured locale', () => {
		assert.throws(() =>
			validateFinalConfig({
				...sampleValidConfig,
				files: [
					{
						include: ['src/content/**/*.mdx'],
						pattern: 'src/content/@lang/@path',
						type: 'dictionary',
						merge: { es: ['fr'] },
					},
				],
			}),
		);
	});

	it('should throw when a merge base lang equals its target lang', () => {
		assert.throws(() =>
			validateFinalConfig({
				...sampleValidConfig,
				files: [
					{
						include: ['src/content/**/*.mdx'],
						pattern: 'src/content/@lang/@path',
						type: 'dictionary',
						merge: { es: ['es'] },
					},
				],
			}),
		);
	});

	it('should accept valid merge lang identifiers', () => {
		assert.doesNotThrow(() =>
			validateFinalConfig({
				...sampleValidConfig,
				locales: [
					{ label: 'Spanish', lang: 'es' },
					{ label: 'Latin Spanish', lang: 'es-LAT' },
				],
				files: [
					{
						include: ['src/content/**/*.mdx'],
						pattern: 'src/content/@lang/@path',
						type: 'dictionary',
						merge: { 'es-LAT': ['es'] },
					},
				],
			}),
		);
	});
});
