import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { withTestRepo } from '../../../../test-utils/index.ts';
import { createLunaria } from '../../src/index.ts';
import type { CompleteLunariaUserConfig } from '../../src/integrations/types.ts';
import { getLocalization, sampleValidConfig } from '../utils.ts';

describe('Dictionaries', () => {
	it('should report missing dictionary keys', async () => {
		await withTestRepo(async (repo) => {
			const sourceDictionary = { hello: 'Hello', bye: 'Bye' };
			const localeDictionary = { hello: 'Hola' };

			repo.writeFile('src/i18n/en.json', JSON.stringify(sourceDictionary));
			repo.writeFile('src/i18n/es.json', JSON.stringify(localeDictionary));
			repo.commitAllChanges('add dictionaries', '2024-01-01');

			const config = {
				...sampleValidConfig,
				files: [
					{
						include: ['src/i18n/en.json'],
						pattern: 'src/i18n/@lang.json',
						type: 'dictionary',
					},
				],
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/i18n/en.json');
			assert.ok(status);

			const localization = getLocalization(status, 'es');
			if (localization.status === 'missing') {
				assert.fail('Expected Spanish dictionary localization to exist.');
			}

			// The dictionaries were committed together, so only the missing key makes it outdated.
			assert.equal(localization.status, 'outdated');
			assert.equal(localization.type, 'dictionary');
			assert.deepEqual(localization.missingKeys, [['bye']]);
		});
	});

	it('should keep a dictionary with every key up to date', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.json', JSON.stringify({ hello: 'Hello', bye: 'Bye' }));
			repo.writeFile('src/i18n/es.json', JSON.stringify({ hello: 'Hola', bye: 'Adiós' }));
			repo.commitAllChanges('add dictionaries', '2024-01-01');

			const config = {
				...sampleValidConfig,
				files: [
					{
						include: ['src/i18n/en.json'],
						pattern: 'src/i18n/@lang.json',
						type: 'dictionary',
					},
				],
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/i18n/en.json');
			assert.ok(status);

			const localization = getLocalization(status, 'es');
			if (localization.status === 'missing' || localization.type !== 'dictionary') {
				assert.fail('Expected Spanish dictionary localization to exist.');
			}

			assert.equal(localization.status, 'up-to-date');
			assert.deepEqual(localization.missingKeys, []);
		});
	});

	it('should apply dictionary merge and optional keys', async () => {
		await withTestRepo(async (repo) => {
			const sourceDictionary = {
				hello: 'Hello',
				inherited: 'Inherited',
				optional: 'Optional',
				missing: 'Missing',
			};
			const baseDictionary = { hello: 'Hola', inherited: 'Heredado' };
			const localeDictionary = { hello: 'Hola regional' };

			repo.writeFile('src/i18n/en.json', JSON.stringify(sourceDictionary));
			repo.writeFile('src/i18n/es.json', JSON.stringify(baseDictionary));
			repo.writeFile('src/i18n/es-LAT.json', JSON.stringify(localeDictionary));
			repo.commitAllChanges('add merged dictionaries', '2024-01-01');

			const config = {
				...sampleValidConfig,
				locales: [
					{ label: 'Spanish', lang: 'es' },
					{ label: 'Latin American Spanish', lang: 'es-LAT' },
				],
				files: [
					{
						include: ['src/i18n/en.json'],
						pattern: 'src/i18n/@lang.json',
						type: 'dictionary',
						merge: { 'es-LAT': ['es'] },
						optionalKeys: { optional: true },
					},
				],
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/i18n/en.json');
			assert.ok(status);

			const localization = getLocalization(status, 'es-LAT');
			if (localization.status === 'missing') {
				assert.fail('Expected regional Spanish dictionary localization to exist.');
			}

			assert.equal(localization.type, 'dictionary');
			assert.deepEqual(localization.missingKeys, [['missing']]);
		});
	});

	it('should reject with the error when a dictionary cannot be read', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.json', JSON.stringify({ hello: 'Hello' }));
			repo.writeFile('src/i18n/es-LAT.json', '{ "hello": ');
			repo.commitAllChanges('add dictionaries', '2024-01-01');

			const lunaria = await createLunaria({
				config: {
					...sampleValidConfig,
					locales: [
						{ label: 'Spanish', lang: 'es' },
						{ label: 'Latin American Spanish', lang: 'es-LAT' },
					],
					files: [
						{
							include: ['src/i18n/en.json'],
							pattern: 'src/i18n/@lang.json',
							type: 'dictionary',
							merge: { 'es-LAT': ['es'] },
						},
					],
				},
				logLevel: 'silent',
			});

			// The process doesn't exit, so other programs can handle the error.
			await assert.rejects(lunaria.getFileStatus('src/i18n/en.json'), /src\/i18n\/es\.json/);

			repo.writeFile('src/i18n/es.json', JSON.stringify({ hello: 'Hola' }));
			repo.commitAllChanges('add the base dictionary', '2024-01-02');

			await assert.rejects(
				lunaria.getFileStatus('src/i18n/en.json'),
				/Could not read the dictionary `src\/i18n\/es-LAT\.json` as `json`: .*JSON/,
			);
		});
	});

	it('should list the keys of a dictionary with the optional ones marked', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile(
				'src/i18n/en.json',
				JSON.stringify({ hello: 'Hello', a11y: { skip: 'Skip', label: 'Label' }, bye: 'Bye' }),
			);
			repo.writeFile('src/i18n/es.json', JSON.stringify({ a11y: { skip: 'Saltar' } }));
			repo.commitAllChanges('add dictionaries', '2024-01-01');

			const config = {
				...sampleValidConfig,
				files: [
					{
						include: ['src/i18n/en.json'],
						pattern: 'src/i18n/@lang.json',
						type: 'dictionary',
						optionalKeys: { a11y: true, bye: true },
					},
				],
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({ config, logLevel: 'silent' });

			assert.deepEqual(await lunaria.getDictionaryKeys('src/i18n/en.json'), [
				{ key: ['hello'], text: 'Hello', optional: false },
				{ key: ['a11y', 'skip'], text: 'Skip', optional: true },
				{ key: ['a11y', 'label'], text: 'Label', optional: true },
				{ key: ['bye'], text: 'Bye', optional: true },
			]);
			// The path of a localization finds the same `files` entry.
			assert.deepEqual(await lunaria.getDictionaryKeys('src/i18n/es.json'), [
				{ key: ['a11y', 'skip'], text: 'Saltar', optional: true },
			]);
		});
	});

	it('should load the keys of a dictionary from other contents than the ones in the file', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/shared.ts', "export const brand = 'Lunaria';\n");
			repo.writeFile(
				'src/i18n/en.ts',
				"import { brand } from './shared.ts';\n\nexport default { title: brand, hello: 'Hello there' };\n",
			);
			repo.writeFile('src/i18n/en.json', JSON.stringify({ hello: 'Hello there' }));
			repo.commitAllChanges('add dictionaries', '2024-01-01');

			const config = {
				...sampleValidConfig,
				files: [
					{
						include: ['src/i18n/en.{ts,json}'],
						pattern: 'src/i18n/@lang.@ext',
						type: 'dictionary',
					},
				],
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({ config, logLevel: 'silent' });

			// A module's contents from an earlier commit still resolve imports from the file's folder.
			assert.deepEqual(
				await lunaria.getDictionaryKeys(
					'src/i18n/en.ts',
					"import { brand } from './shared.ts';\n\nexport default { title: brand, hello: 'Hello' };\n",
				),
				[
					{ key: ['title'], text: 'Lunaria', optional: false },
					{ key: ['hello'], text: 'Hello', optional: false },
				],
			);
			assert.deepEqual(await lunaria.getDictionaryKeys('src/i18n/en.ts'), [
				{ key: ['title'], text: 'Lunaria', optional: false },
				{ key: ['hello'], text: 'Hello there', optional: false },
			]);
			assert.deepEqual(
				await lunaria.getDictionaryKeys('src/i18n/en.json', JSON.stringify({ hello: 'Hello' })),
				[{ key: ['hello'], text: 'Hello', optional: false }],
			);
			await assert.rejects(
				lunaria.getDictionaryKeys('src/i18n/en.json', JSON.stringify({ hello: 1 })),
				/invalid structure/,
			);
		});
	});

	it('should take the source locale as a base to merge from', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.json', JSON.stringify({ hello: 'Hello', bye: 'Bye' }));
			repo.writeFile('src/i18n/en-US.json', JSON.stringify({ hello: 'Howdy' }));
			repo.writeFile('src/i18n/es.json', JSON.stringify({ hello: 'Hola' }));
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			const config = {
				...sampleValidConfig,
				locales: [
					{ label: 'English (US)', lang: 'en-US' },
					{ label: 'Spanish', lang: 'es' },
				],
				files: [
					{
						include: ['src/i18n/en.json'],
						pattern: 'src/i18n/@lang.json',
						type: 'dictionary',
						merge: { 'en-US': ['en'] },
					},
				],
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/i18n/en.json');
			assert.ok(status);

			// The regional file only holds what differs from the source, which covers the rest.
			for (const [lang, missingKeys] of [
				['en-US', []],
				['es', [['bye']]],
			] as const) {
				const localization = getLocalization(status, lang);

				assert.ok(localization.status !== 'missing' && localization.type === 'dictionary');
				assert.deepEqual(localization.missingKeys, missingKeys);
			}
		});
	});

	it('should leave the `$schema` of a JSON dictionary out of its keys', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile(
				'src/i18n/en.json',
				JSON.stringify({ $schema: './schema.json', hello: 'Hello', nested: { $schema: 'A text' } }),
			);
			repo.writeFile('src/i18n/es.json', JSON.stringify({ hello: 'Hola', nested: {} }));
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			const config = {
				...sampleValidConfig,
				files: [
					{ include: ['src/i18n/en.json'], pattern: 'src/i18n/@lang.json', type: 'dictionary' },
				],
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/i18n/en.json');
			assert.ok(status);

			const localization = getLocalization(status, 'es');
			assert.ok(localization.status !== 'missing' && localization.type === 'dictionary');
			// Only a top-level `$schema` is for editors. Nested, it's a key like any other.
			assert.deepEqual(localization.missingKeys, [['nested', '$schema']]);
		});
	});

	it('should read dictionaries that start with a byte order mark', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.json', '\ufeff{ "hello": "Hello", "bye": "Bye" }');
			repo.writeFile('src/i18n/es.json', '\ufeff{ "hello": "Hola", "bye": "Adiós" }');
			repo.writeFile('src/i18n/es-LAT.json', '\ufeff{}');
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			const config = {
				...sampleValidConfig,
				locales: [
					{ label: 'Spanish', lang: 'es' },
					{ label: 'Latin American Spanish', lang: 'es-LAT' },
				],
				files: [
					{
						include: ['src/i18n/en.json'],
						pattern: 'src/i18n/@lang.json',
						type: 'dictionary',
						merge: { 'es-LAT': ['es'] },
					},
				],
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/i18n/en.json');
			assert.ok(status);

			// The second one has no keys of its own, so the locale it is merged with is read too.
			for (const lang of ['es', 'es-LAT']) {
				const localization = getLocalization(status, lang);

				assert.ok(localization.status !== 'missing' && localization.type === 'dictionary');
				assert.deepEqual(localization.missingKeys, []);
			}

			assert.equal((await lunaria.getDictionaryKeys('src/i18n/en.json')).length, 2);
		});
	});

	it('should read the dictionaries of a format added in the config', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.properties', 'hello=Hello\nbye=Bye\n');
			repo.writeFile('src/i18n/es.properties', 'hello=Hola\n');
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			const config = {
				...sampleValidConfig,
				files: [
					{
						include: ['src/i18n/en.properties'],
						pattern: 'src/i18n/@lang.properties',
						type: 'dictionary',
					},
				],
				dictionary: {
					formats: [
						{
							name: 'properties',
							extensions: ['.properties'],
							// A format can take its time to read a file.
							parse: async (contents: string) =>
								Object.fromEntries(
									contents
										.split('\n')
										.filter(Boolean)
										.map((line) => line.split('=')),
								),
						},
					],
				},
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/i18n/en.properties');
			assert.ok(status);

			const localization = getLocalization(status, 'es');
			assert.ok(localization.status !== 'missing' && localization.type === 'dictionary');
			assert.deepEqual(localization.missingKeys, [['bye']]);
			// The keys of a dictionary are read by the same formats.
			assert.deepEqual(await lunaria.getDictionaryKeys('src/i18n/es.properties'), [
				{ key: ['hello'], text: 'Hola', optional: false },
			]);
		});
	});

	it('should read a file with the last format of the config that takes its extension', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.json', JSON.stringify({ hello: 'Hello', bye: 'Bye' }));
			repo.writeFile('src/i18n/es.json', JSON.stringify({ hello: 'Hola' }));
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			const config = {
				...sampleValidConfig,
				files: [
					{ include: ['src/i18n/en.json'], pattern: 'src/i18n/@lang.json', type: 'dictionary' },
				],
				// Both replace core's JSON format. The first one finds no keys.
				dictionary: {
					formats: [
						{ name: 'first', extensions: ['.json'], parse: () => ({}) },
						{
							name: 'second',
							extensions: ['.json'],
							parse: (contents: string) => JSON.parse(contents),
						},
					],
				},
			} satisfies CompleteLunariaUserConfig;

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/i18n/en.json');
			assert.ok(status);

			const localization = getLocalization(status, 'es');
			assert.ok(localization.status !== 'missing' && localization.type === 'dictionary');
			assert.deepEqual(localization.missingKeys, [['bye']]);
		});
	});
});
