import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { withTestRepo } from '../../../../test-utils/index.ts';
import { createLunaria, type Lunaria } from '../../src/index.ts';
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

			const lunaria = await loadDictionaries();
			const localization = await readDictionaryStatus(lunaria);

			// The dictionaries were committed together, so only the missing key makes it outdated.
			assert.equal(localization.status, 'outdated');
			assert.deepEqual(localization.missingKeys, [['bye']]);
		});
	});

	it('should keep a dictionary with every key up to date', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.json', JSON.stringify({ hello: 'Hello', bye: 'Bye' }));
			repo.writeFile('src/i18n/es.json', JSON.stringify({ hello: 'Hola', bye: 'Adiós' }));
			repo.commitAllChanges('add dictionaries', '2024-01-01');

			const lunaria = await loadDictionaries();
			const localization = await readDictionaryStatus(lunaria);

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

			const lunaria = await loadDictionaries(
				{ merge: { 'es-LAT': ['es'] }, optionalKeys: { optional: true } },
				{
					locales: [
						{ label: 'Spanish', lang: 'es' },
						{ label: 'Latin American Spanish', lang: 'es-LAT' },
					],
				},
			);
			const localization = await readDictionaryStatus(lunaria, 'es-LAT');

			assert.deepEqual(localization.missingKeys, [['missing']]);
		});
	});

	it('should reject with the error when a dictionary cannot be read', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.json', JSON.stringify({ hello: 'Hello' }));
			repo.writeFile('src/i18n/es-LAT.json', '{ "hello": ');
			repo.commitAllChanges('add dictionaries', '2024-01-01');

			const lunaria = await loadDictionaries(
				{ merge: { 'es-LAT': ['es'] } },
				{
					locales: [
						{ label: 'Spanish', lang: 'es' },
						{ label: 'Latin American Spanish', lang: 'es-LAT' },
					],
				},
			);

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

			const lunaria = await loadDictionaries({ optionalKeys: { a11y: true, bye: true } });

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

			const lunaria = await loadDictionaries({
				include: ['src/i18n/en.{ts,json}'],
				pattern: 'src/i18n/@lang.@ext',
			});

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

	it('should read the files a module imports again when they change', async () => {
		await withTestRepo(async (repo) => {
			const source = "import { brand } from './shared.ts';\n\nexport default { title: brand };\n";
			repo.writeFile('src/i18n/shared.ts', "export const brand = 'Lunaria';\n");
			repo.writeFile('src/i18n/en.ts', source);
			repo.commitAllChanges('add dictionaries', '2024-01-01');

			const lunaria = await loadDictionaries({
				include: ['src/i18n/en.ts'],
				pattern: 'src/i18n/@lang.ts',
			});
			const readTitle = async () =>
				(await lunaria.getDictionaryKeys('src/i18n/en.ts', source)).map(({ text }) => text);

			assert.deepEqual(await readTitle(), ['Lunaria']);

			repo.writeFile('src/i18n/shared.ts', "export const brand = 'Luna';\n");
			assert.deepEqual(await readTitle(), ['Luna']);
		});
	});

	it('should take the source locale as a base to merge from', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.json', JSON.stringify({ hello: 'Hello', bye: 'Bye' }));
			repo.writeFile('src/i18n/en-US.json', JSON.stringify({ hello: 'Howdy' }));
			repo.writeFile('src/i18n/es.json', JSON.stringify({ hello: 'Hola' }));
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			const lunaria = await loadDictionaries(
				{ merge: { 'en-US': ['en'] } },
				{
					locales: [
						{ label: 'English (US)', lang: 'en-US' },
						{ label: 'Spanish', lang: 'es' },
					],
				},
			);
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

			const lunaria = await loadDictionaries();
			const localization = await readDictionaryStatus(lunaria);

			// Only a top-level `$schema` is for editors. Nested, it's a key like any other.
			assert.deepEqual(localization.missingKeys, [['nested', '$schema']]);
		});
	});

	it('should read the dictionaries of a format added in the config', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.properties', 'hello=Hello\nbye=Bye\n');
			repo.writeFile('src/i18n/es.properties', 'hello=Hola\n');
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			const lunaria = await loadDictionaries(
				{ include: ['src/i18n/en.properties'], pattern: 'src/i18n/@lang.properties' },
				{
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
				},
			);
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

			const lunaria = await loadDictionaries(
				{},
				{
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
				},
			);
			const localization = await readDictionaryStatus(lunaria);

			assert.deepEqual(localization.missingKeys, [['bye']]);
		});
	});
});

describe('Outdated dictionary keys', () => {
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

	const write = (repo: Parameters<Parameters<typeof withTestRepo>[0]>[0], files: object) => {
		for (const [lang, dictionary] of Object.entries(files)) {
			repo.writeFile(`src/i18n/${lang}.json`, JSON.stringify(dictionary, null, '\t'));
		}
	};

	const readStatus = async (lang?: string) =>
		readDictionaryStatus(await createLunaria({ config, logLevel: 'silent' }), lang);

	it('should report the keys the source changed since the localization was updated', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { hello: 'Hello', bye: 'Bye' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, { en: { hello: 'Hello!', bye: 'Bye' } });
			repo.commitAllChanges('reword the greeting', '2024-02-01');

			const localization = await readStatus();
			assert.equal(localization.status, 'outdated');
			assert.deepEqual(localization.outdatedKeys, [['hello']]);
		});
	});

	it('should order changes by the history rather than by dates, like a rebased update', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { hello: 'Hello', bye: 'Bye' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, { en: { hello: 'Hello!', bye: 'Bye' } });
			repo.commitAllChanges('reword the greeting', '2024-02-01');

			// Written before the source changed, but committed after it.
			write(repo, { es: { hello: '¡Hola!', bye: 'Adiós' } });
			repo.commitAllChanges('update the greeting', '2024-01-15');

			const localization = await readStatus();
			assert.deepEqual(localization.outdatedKeys, []);
		});
	});

	it('should not count a key as changed when the source only added it', async () => {
		await withTestRepo(async (repo) => {
			// Like a feature translated with it, before the source dictionary was extracted again.
			write(repo, {
				en: { hello: 'Hello' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, { en: { hello: 'Hello', bye: 'Bye' } });
			repo.commitAllChanges('extract the dictionary', '2024-02-01');

			const localization = await readStatus();
			assert.equal(localization.status, 'up-to-date');
			assert.deepEqual(localization.outdatedKeys, []);
		});
	});

	it('should count a key removed and added back as changed only if its text is different', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { hello: 'Hello', bye: 'Bye' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, { en: {} });
			repo.commitAllChanges('remove the keys', '2024-02-01');

			write(repo, { en: { hello: 'Hello!', bye: 'Bye' } });
			repo.commitAllChanges('add the keys back', '2024-03-01');

			const localization = await readStatus();
			assert.deepEqual(localization.outdatedKeys, [['hello']]);
		});
	});

	it('should keep a key outdated when a later update of the localization left it as it was', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { hello: 'Hello', bye: 'Bye' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, { en: { hello: 'Hello!', bye: 'Goodbye' } });
			repo.commitAllChanges('reword both', '2024-02-01');

			write(repo, { es: { hello: '¡Hola!', bye: 'Adiós' } });
			repo.commitAllChanges('update the greeting', '2024-03-01');

			const localization = await readStatus();
			assert.equal(localization.status, 'outdated');
			assert.deepEqual(localization.outdatedKeys, [['bye']]);
		});
	});

	it('should count a key updated in the same commit as the source as up to date', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { hello: 'Hello', bye: 'Bye' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, {
				en: { hello: 'Hello!', bye: 'Goodbye' },
				es: { hello: '¡Hola!', bye: 'Adiós' },
			});
			repo.commitAllChanges('reword both', '2024-02-01');

			assert.deepEqual((await readStatus()).outdatedKeys, [['bye']]);
		});
	});

	it('should keep a dictionary up to date when the source changed no text', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { hello: 'Hello', bye: 'Bye' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			repo.writeFile('src/i18n/en.json', JSON.stringify({ bye: 'Bye', hello: 'Hello' }));
			repo.commitAllChanges('sort the keys', '2024-02-01');

			const localization = await readStatus();
			assert.equal(localization.status, 'up-to-date');
			assert.deepEqual(localization.outdatedKeys, []);
		});
	});

	it('should not read the history of a dictionary whose keys are its texts', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { Hello: 'Hello', menu: { File: 'File' } },
				es: { Hello: 'Hola', menu: { File: 'Archivo' } },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, { en: { 'Hello!': 'Hello!', menu: { File: 'File' } } });
			repo.commitAllChanges('reword the greeting', '2024-02-01');

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			lunaria.git.getFileContentsAt = () => {
				throw new Error('An earlier version was read.');
			};

			const status = await lunaria.getFileStatus('src/i18n/en.json');
			assert.ok(status);

			const localization = getLocalization(status, 'es');
			assert.ok(localization.status !== 'missing' && localization.type === 'dictionary');
			assert.deepEqual(localization.missingKeys, [['Hello!']]);
			assert.deepEqual(localization.outdatedKeys, []);
		});
	});

	it('should report a key changed to be its own text when other keys are not', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { GitHub: 'Github', bye: 'Bye' },
				es: { GitHub: 'Github', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, { en: { GitHub: 'GitHub', bye: 'Bye' } });
			repo.commitAllChanges('correct the name', '2024-02-01');

			assert.deepEqual((await readStatus()).outdatedKeys, [['GitHub']]);
		});
	});

	it('should not count the changes of ignored commits', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { hello: 'Hello', bye: 'Bye' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, { en: { hello: 'Helo', bye: 'Goodbye' } });
			repo.commitAllChanges('reword the farewell', '2024-02-01');

			write(repo, { es: { hello: 'Hola', bye: 'Hasta luego' } });
			repo.commitAllChanges('update the farewell', '2024-03-01');

			// Fixes the greeting, which the translation already had right.
			write(repo, { en: { hello: 'Hello', bye: 'Goodbye' } });
			repo.commitAllChanges('fix typo', '2024-04-01');

			const localization = await readStatus();
			assert.equal(localization.status, 'outdated');
			// The greeting last changed in a tracked commit before the update, which left it as it was.
			assert.deepEqual(localization.outdatedKeys, [['hello']]);
		});
	});

	it('should check the keys a merged locale leaves out in the locale it comes from', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { hello: 'Hello', bye: 'Bye' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': { hello: 'Hola regional' },
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, { en: { hello: 'Hello!', bye: 'Goodbye' } });
			repo.commitAllChanges('reword both', '2024-02-01');

			write(repo, { 'es-LAT': { hello: '¡Hola regional!' } });
			repo.commitAllChanges('update the regional greeting', '2024-03-01');

			assert.deepEqual((await readStatus('es')).outdatedKeys, [['hello'], ['bye']]);
			assert.deepEqual((await readStatus('es-LAT')).outdatedKeys, [['bye']]);
		});
	});

	it('should not count an update until it is committed', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { hello: 'Hello', bye: 'Bye' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			write(repo, { en: { hello: 'Hello', bye: 'Goodbye' } });
			repo.commitAllChanges('reword the farewell', '2024-02-01');

			write(repo, { es: { hello: 'Hola', bye: 'Hasta luego' } });

			assert.deepEqual((await readStatus()).outdatedKeys, [['bye']]);
		});
	});

	it('should pass over a version of the source that can not be read', async () => {
		await withTestRepo(async (repo) => {
			write(repo, {
				en: { hello: 'Hello', bye: 'Bye' },
				es: { hello: 'Hola', bye: 'Adiós' },
				'es-LAT': {},
			});
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			repo.writeFile('src/i18n/en.json', '{ "hello": "Hello!", ');
			repo.commitAllChanges('reword the greeting', '2024-02-01');

			write(repo, { en: { hello: 'Hello!', bye: 'Bye' } });
			repo.commitAllChanges('fix the dictionary', '2024-03-01');

			assert.deepEqual((await readStatus()).outdatedKeys, [['hello']]);
		});
	});

	it('should read dictionaries that start with a byte order mark', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/i18n/en.json', '\ufeff{ "hello": "Hello", "bye": "Bye" }');
			repo.writeFile('src/i18n/es.json', '\ufeff{ "hello": "Hola", "bye": "Adiós" }');
			repo.writeFile('src/i18n/es-LAT.json', '\ufeff{}');
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			repo.writeFile('src/i18n/en.json', '\ufeff{ "hello": "Hello!", "bye": "Bye" }');
			repo.commitAllChanges('reword the greeting', '2024-02-01');

			// The older versions are read too, and so is the locale another one is merged with.
			assert.deepEqual((await readStatus()).outdatedKeys, [['hello']]);
			assert.deepEqual((await readStatus('es-LAT')).missingKeys, []);

			const lunaria = await createLunaria({ config, logLevel: 'silent' });
			const status = await lunaria.getFileStatus('src/i18n/en.json');
			assert.ok(status);
			const keys = await lunaria.getDictionaryKeys('src/i18n/en.json', status.source.contents);
			assert.equal(keys.length, 2);
		});
	});

	it('should read the versions of a dictionary from before it was moved', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('src/strings/en.json', JSON.stringify({ hello: 'Hello', bye: 'Bye' }));
			repo.writeFile('src/strings/es.json', JSON.stringify({ hello: 'Hola', bye: 'Adiós' }));
			repo.commitAllChanges('add the dictionaries', '2024-01-01');

			repo.writeFile('src/strings/en.json', JSON.stringify({ hello: 'Hello!', bye: 'Bye' }));
			repo.commitAllChanges('reword the greeting', '2024-02-01');

			repo.runInRepo('git', ['mv', 'src/strings', 'src/i18n']);
			repo.commitAllChanges('move the dictionaries', '2024-03-01');

			assert.deepEqual((await readStatus()).outdatedKeys, [['hello']]);
		});
	});
});

function loadDictionaries(file = {}, config: Partial<CompleteLunariaUserConfig> = {}) {
	return createLunaria({
		config: {
			...sampleValidConfig,
			files: [
				{
					include: ['src/i18n/en.json'],
					pattern: 'src/i18n/@lang.json',
					type: 'dictionary',
					...file,
				},
			],
			...config,
		},
		logLevel: 'silent',
	});
}

async function readDictionaryStatus(lunaria: Lunaria, lang = 'es') {
	const status = await lunaria.getFileStatus('src/i18n/en.json');
	assert.ok(status);

	const localization = getLocalization(status, lang);
	assert.ok(localization.status !== 'missing' && localization.type === 'dictionary');

	return localization;
}
