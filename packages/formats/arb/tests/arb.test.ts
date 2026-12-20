import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import type { Dictionary } from '@lunariajs/core';
import { createLunaria } from '@lunariajs/core';
import { withTestRepo } from '../../../../test-utils/index.ts';
import arb from '../src/index.ts';

describe('ARB', () => {
	const source = `${JSON.stringify(
		{
			'@@locale': 'en',
			'@@last_modified': '2024-01-01T00:00:00Z',
			title: 'Welcome',
			'@title': { description: 'The title of the home page.' },
			greeting: 'Hello, {name}!',
			'@greeting': { placeholders: { name: { type: 'String' } } },
			items: '{count, plural, =0{No items} =1{One item} other{{count} items}}',
			bye: 'Goodbye',
		},
		null,
		2,
	)}\n`;

	const translation = `${JSON.stringify(
		{
			'@@locale': 'es',
			title: 'Bienvenido',
			greeting: '¡Hola, {name}!',
			'@greeting': { placeholders: { name: { type: 'String' } } },
		},
		null,
		2,
	)}\n`;

	it('should read the texts and leave out the metadata', async () => {
		assert.deepEqual(await arb().parse(source, 'lib/l10n/app_en.arb'), {
			title: 'Welcome',
			greeting: 'Hello, {name}!',
			items: '{count, plural, =0{No items} =1{One item} other{{count} items}}',
			bye: 'Goodbye',
		});
	});

	it('should read a file that starts with a byte order mark', async () => {
		assert.deepEqual(await arb().parse('\uFEFF{"title": "Welcome"}', 'app_en.arb'), {
			title: 'Welcome',
		});
	});

	it('should write texts that read back as the same dictionary, with the metadata of the file', async () => {
		const dictionary = { title: 'Hola', greeting: '¡Hola, {name}!', bye: 'Adiós\n"ya"' };
		const result = write(dictionary, translation);

		assert.equal(
			result,
			`${JSON.stringify(
				{
					'@@locale': 'es',
					title: 'Hola',
					greeting: '¡Hola, {name}!',
					'@greeting': { placeholders: { name: { type: 'String' } } },
					bye: 'Adiós\n"ya"',
				},
				null,
				2,
			)}\n`,
		);
		assert.deepEqual(await arb().parse(result, 'lib/l10n/app_es.arb'), dictionary);
	});

	it('should keep the sections of a file, and drop the metadata of the texts it no longer has', () => {
		const file = (texts: Record<string, unknown>) => `${JSON.stringify(texts, null, 2)}\n`;

		assert.equal(
			write(
				{ title: 'Hola', bye: 'Adiós', items: 'Elementos' },
				file({
					'@@locale': 'es',
					'@_HOME': {},
					title: 'Bienvenido',
					old: 'Viejo',
					'@old': { description: 'An old text.' },
					'@_FOOTER': { description: 'The footer.' },
					bye: 'Chao',
				}),
			),
			file({
				'@@locale': 'es',
				'@_HOME': {},
				title: 'Hola',
				'@_FOOTER': { description: 'The footer.' },
				bye: 'Adiós',
				items: 'Elementos',
			}),
		);
	});

	it('should keep the locale of the file, even when its name says otherwise', () => {
		assert.equal(
			write({ title: 'Hola' }, '{\n\t"@@locale": "es_419",\n\t"title": "Bienvenido"\n}\n'),
			'{\n\t"@@locale": "es_419",\n\t"title": "Hola"\n}\n',
		);
	});

	it('should write a new file with its locale like Flutter and the indentation of its source', () => {
		assert.equal(
			write({ title: 'Bem-vindo' }, undefined, source, 'lib/l10n/app_pt_BR.arb', 'pt-BR'),
			'{\n  "@@locale": "pt_BR",\n  "title": "Bem-vindo"\n}\n',
		);
		assert.equal(
			write({ title: '歡迎' }, undefined, source, 'lib/l10n/my_app_zh_Hant_TW.arb', 'zh-Hant-TW'),
			'{\n  "@@locale": "zh_Hant_TW",\n  "title": "歡迎"\n}\n',
		);
	});

	it('should write the locale of a new file whose name has none, with its line breaks', () => {
		assert.equal(
			write({ title: 'Bienvenido' }, undefined, source.replaceAll('\n', '\r\n'), 'l10n/es/app.arb'),
			'{\r\n  "@@locale": "es",\r\n  "title": "Bienvenido"\r\n}\r\n',
		);
	});

	it('should write texts back with nothing but what is in the function', () => {
		// The dashboard passes the function to the browser as source text only.
		const serialize = new Function(`return (${arb().serialize})`)();

		assert.equal(
			serialize({
				lang: 'es',
				path: 'lib/l10n/app_es.arb',
				dictionary: { title: 'Hola' },
				contents: undefined,
				source,
			}),
			'{\n  "@@locale": "es",\n  "title": "Hola"\n}\n',
		);
	});

	it('should tell Lunaria which keys an ARB dictionary misses', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('lib/l10n/app_en.arb', source);
			repo.writeFile('lib/l10n/app_es.arb', translation);
			repo.commitAllChanges('add', '2024-01-01');

			const lunaria = await createLunaria({
				logLevel: 'silent',
				config: {
					repository: { name: 'yanthomasdev/lunaria' },
					sourceLocale: { label: 'English', lang: 'en' },
					locales: [{ label: 'Spanish', lang: 'es' }],
					files: [
						{
							include: ['lib/l10n/app_en.arb'],
							pattern: 'lib/l10n/app_@lang.arb',
							type: 'dictionary',
						},
					],
					dictionary: { formats: [arb()] },
				},
			});
			const [entry] = await lunaria.getFullStatus();
			const [localization] = entry?.localizations ?? [];

			assert.ok(localization?.status !== 'missing' && localization?.type === 'dictionary');
			assert.deepEqual(localization.missingKeys, [['items'], ['bye']]);
		});
	});
});

function write(
	dictionary: Dictionary,
	contents?: string,
	source = '',
	path = 'lib/l10n/app_es.arb',
	lang = 'es',
) {
	return arb().serialize?.({ lang, path, dictionary, contents, source }) ?? '';
}
