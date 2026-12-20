import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import type { Dictionary } from '@lunariajs/core';
import { createLunaria } from '@lunariajs/core';
import { withTestRepo } from '../../../../test-utils/index.ts';
import toml from '../src/index.ts';

describe('TOML', () => {
	const source = [
		'# The navigation',
		"home = 'Home'",
		"about = 'About'",
		'',
		'[readingTime]',
		"one = 'One minute'",
		"other = '{{ .Count }} minutes'",
		'',
		'[nav.footer]',
		"copyright = 'All rights reserved'",
	].join('\n');

	const translation = [
		"home = 'Inicio'",
		'',
		'[readingTime]',
		"one = 'Un minuto'",
		"few = 'Unos {{ .Count }} minutos'",
		"other = '{{ .Count }} minutos'",
		'',
		'[nav.footer]',
		"copyright = 'Todos los derechos reservados'",
	].join('\n');

	it('should read the strings as texts and the tables as groups', async () => {
		assert.deepEqual(await toml().parse(source, 'i18n/en.toml'), {
			home: 'Home',
			about: 'About',
			readingTime: { one: 'One minute', other: '{{ .Count }} minutes' },
			nav: { footer: { copyright: 'All rights reserved' } },
		});
	});

	it('should read inline tables, dotted and quoted keys, and every kind of string', async () => {
		const contents = [
			'day = { one = "day", other = "days" }',
			'nav.home = "Home"',
			'"two words" = "It\'s"',
			'basic = "Tab\\there \\"quoted\\" \\u00e9"',
			"literal = 'C:\\path'",
			'multiline = """',
			'One',
			'Two"""',
			"raw = '''",
			"Three\\n'''",
			'joined = """One \\',
			'    Two"""',
		].join('\n');

		assert.deepEqual(await toml().parse(contents, 'en.toml'), {
			day: { one: 'day', other: 'days' },
			nav: { home: 'Home' },
			'two words': "It's",
			basic: 'Tab\there "quoted" é',
			literal: 'C:\\path',
			multiline: 'One\nTwo',
			raw: 'Three\\n',
			joined: 'One Two',
		});
	});

	it('should fail on values that are not texts', async () => {
		for (const [contents, error] of [
			['count = 3', /value at `count`/],
			['[a]\non = true', /value at `a.on`/],
			['date = 1979-05-27', /value at `date`/],
			['days = ["Mon", "Tue"]', /list at `days`/],
			['[[i18n]]\nid = "home"\ntranslation = "Home"', /list at `i18n`/],
		] as const) {
			assert.throws(() => toml().parse(contents, 'en.toml'), error);
		}
	});

	// Like the dashboard, which gives the file's texts with its edits in the order of the source,
	// then the texts only the file has.
	const write = async (contents: string | undefined, edits: Record<string, string>) => {
		const flatten = (group: Dictionary, parents: string[] = []): [string[], string][] =>
			Object.entries(group).flatMap(([name, value]) =>
				typeof value === 'string'
					? [[[...parents, name], value]]
					: flatten(value, [...parents, name]),
			);

		const sourceIds = flatten(await toml().parse(source, 'en.toml')).map(([key]) => key.join('/'));
		const own = new Map(
			flatten(contents === undefined ? {} : await toml().parse(contents, 'es.toml')).map(
				([key, text]) => [key.join('/'), text],
			),
		);
		const texts = [
			...sourceIds.map((id) => [id, edits[id] ?? own.get(id) ?? ''] as const),
			...[...own].filter(([id]) => !sourceIds.includes(id)),
		];

		const dictionary: Dictionary = {};
		for (const [id, text] of texts) {
			if (text === '') continue;

			const key = id.split('/');
			let group = dictionary;
			for (const name of key.slice(0, -1)) {
				group[name] ??= {};
				group = group[name] as Dictionary;
			}
			group[key.at(-1) ?? ''] = text;
		}

		return toml().serialize?.({ lang: 'es', path: 'es.toml', dictionary, contents, source }) ?? '';
	};

	it('should write the texts again, then the ones only the file has', async () => {
		const result = await write(translation, { about: 'Acerca de' });

		assert.equal(
			result,
			[
				"home = 'Inicio'",
				"about = 'Acerca de'",
				'',
				'[readingTime]',
				"one = 'Un minuto'",
				"other = '{{ .Count }} minutos'",
				"few = 'Unos {{ .Count }} minutos'",
				'',
				'[nav.footer]',
				"copyright = 'Todos los derechos reservados'",
				'',
			].join('\n'),
		);
	});

	it('should leave out a text emptied on the dashboard', async () => {
		const result = await write(translation, { home: '' });

		assert.equal((await toml().parse(result, 'es.toml')).home, undefined);
	});

	it('should start a new file from its source, with only the edited texts', async () => {
		const result = await write(undefined, { home: 'Inicio', 'readingTime/other': 'Minutos' });

		assert.equal(
			result,
			["home = 'Inicio'", '', '[readingTime]', "other = 'Minutos'", ''].join('\n'),
		);
	});

	it('should quote and escape texts and keys so they read back the same', async () => {
		const dictionary: Dictionary = {
			plain: 'Hello',
			'two words': 'It\'s "quoted" \\ here',
			'': 'Empty key',
			'dotted.key': { other: 'Tab\tand \u0001 control' },
			multiline: 'One\nTwo "" """ \\\n',
			ending: 'Quote at the end"',
			lines: { other: '\nStarts with a line break' },
		};

		for (const contents of ['a = "b"', "a = 'b'"]) {
			const result = toml().serialize?.({
				lang: 'es',
				path: 'es.toml',
				dictionary,
				contents,
				source: contents,
			});

			assert.deepEqual(await toml().parse(result ?? '', 'es.toml'), dictionary);
		}
	});

	it('should keep the line breaks of the file', async () => {
		const contents = translation.replaceAll('\n', '\r\n');
		const result = await write(contents, { about: 'Uno\nDos' });

		assert.ok(result.includes('\r\nabout = "Uno\\nDos"\r\n'));
		assert.ok(!result.replaceAll('\r\n', '').includes('\n'));
		assert.equal((await toml().parse(result, 'es.toml')).about, 'Uno\nDos');
	});

	it('should write texts back with nothing but what is in the function', async () => {
		// The dashboard passes the function to the browser as source text only.
		const serialize = new Function(`return ${toml().serialize}`)();
		const dictionary: Dictionary = {
			...(await toml().parse(translation, 'es.toml')),
			about: 'Acerca de',
		};

		const result = serialize({
			lang: 'es',
			path: 'es.toml',
			dictionary,
			contents: translation,
			source,
		});

		assert.deepEqual(await toml().parse(result, 'es.toml'), dictionary);
	});

	it('should tell Lunaria which keys a TOML dictionary misses', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFile('i18n/en.toml', source);
			repo.writeFile('i18n/es.toml', translation);
			repo.commitAllChanges('add', '2024-01-01');

			const lunaria = await createLunaria({
				logLevel: 'silent',
				config: {
					repository: { name: 'yanthomasdev/lunaria' },
					sourceLocale: { label: 'English', lang: 'en' },
					locales: [{ label: 'Spanish', lang: 'es' }],
					files: [
						{
							include: ['i18n/en.toml'],
							pattern: 'i18n/@lang.toml',
							type: 'dictionary',
						},
					],
					dictionary: { formats: [toml()] },
				},
			});
			const [entry] = await lunaria.getFullStatus();
			const [localization] = entry?.localizations ?? [];

			assert.ok(localization?.status !== 'missing' && localization?.type === 'dictionary');
			assert.deepEqual(localization.missingKeys, [['about']]);
		});
	});
});
