import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { validateFinalConfig, validateInitialConfig } from '../../src/config/config.ts';
import { sampleValidConfig } from '../utils.ts';

describe('Configuration validation', () => {
	it('should throw when invalid', () => {
		// @ts-expect-error - Testing invalid config
		assert.throws(() => validateFinalConfig({ foo: 'bar' }));
	});

	it('should throw when there are repeated locales', () => {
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
					formats: [format, { ...format, serialize: () => ({ whole: false, text: '' }) }],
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
