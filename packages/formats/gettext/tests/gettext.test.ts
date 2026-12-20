import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import type { Dictionary } from '@lunariajs/core';
import { createLunaria } from '@lunariajs/core';
import { withTestRepo } from '../../../../test-utils/index.ts';
import { fieldText, readEntries } from '../src/entries.ts';
import gettext from '../src/index.ts';

describe('Gettext', () => {
	const template = [
		'msgid ""',
		'msgstr ""',
		'',
		'msgid "Hello"',
		'msgstr ""',
		'',
		'msgid "Untranslated"',
		'msgstr ""',
		'',
		'#, fuzzy',
		'msgid "Maybe"',
		'msgstr ""',
		'',
		'msgctxt "menu"',
		'msgid "File"',
		'msgstr ""',
		'',
		'msgctxt "menu"',
		'msgid "Edit"',
		'msgstr ""',
		'',
		'msgid "One file"',
		'msgid_plural "%d files"',
		'msgstr[0] ""',
		'msgstr[1] ""',
	].join('\n');

	const translation = [
		'msgid ""',
		'msgstr "Content-Type: text/plain; charset=UTF-8\\n"',
		'',
		'msgid "Hello"',
		'msgstr "Hola"',
		'',
		'msgid "Untranslated"',
		'msgstr ""',
		'',
		'#, fuzzy',
		'msgid "Maybe"',
		'msgstr "Quiza"',
		'',
		'msgctxt "menu"',
		'msgid "File"',
		'msgstr "Archivo"',
		'',
		'msgctxt "menu"',
		'msgid "Edit"',
		'msgstr "Editar"',
		'',
		'msgid "One file"',
		'msgid_plural "%d files"',
		'msgstr[0] "Un archivo"',
		'msgstr[1] "%d archivos"',
		'',
		'msgid "One item"',
		'msgid_plural "%d items"',
		'msgstr[0] "Un elemento"',
		'msgstr[1] ""',
	].join('\n');

	it('should read the messages of a template as their own texts', async () => {
		assert.deepEqual(await gettext().parse(template, 'messages.pot'), {
			Hello: 'Hello',
			Untranslated: 'Untranslated',
			Maybe: 'Maybe',
			menu: { File: 'File', Edit: 'Edit' },
			'One file': 'One file',
		});
	});

	it('should leave out the messages that are yet to be translated', async () => {
		// One has no text, one is fuzzy, and one lacks a plural form.
		assert.deepEqual(await gettext().parse(translation, 'es.po'), {
			Hello: 'Hola',
			menu: { File: 'Archivo', Edit: 'Editar' },
			'One file': 'Un archivo',
		});
	});

	it('should read wrapped strings, escapes and Windows line breaks', async () => {
		const contents = [
			'msgid ""',
			'msgstr ""',
			'"Content-Type: text/plain; charset=UTF-8\\n"',
			'',
			'#: src/app.js:12',
			'#, c-format, fuzzy',
			'msgid "Maybe"',
			'msgstr "Quizá"',
			'',
			'msgid ""',
			'"A long "',
			'"message"',
			'msgstr ""',
			'"Un mensaje "',
			'"largo"',
			'',
			'msgid "Tab\\tand \\"quotes\\""',
			'msgstr "Tab\\ty \\"comillas\\"\\n\\101"',
			'',
			'#~ msgid "Old"',
			'#~ msgstr "Viejo"',
		].join('\r\n');

		assert.deepEqual(await gettext().parse(contents, 'es.po'), {
			'A long message': 'Un mensaje largo',
			'Tab\tand "quotes"': 'Tab\ty "comillas"\nA',
		});
	});

	it('should read escaped bytes as UTF-8', async () => {
		assert.deepEqual(
			await gettext().parse('msgid "Caf\\303\\251"\nmsgstr "\\x43af\\xc3\\xa9!"\n', 'es.po'),
			{ Café: 'Café!' },
		);
	});

	it('should read entries that no blank line separates', async () => {
		const contents = [
			'msgid "Hello"',
			'msgstr "Hola"',
			'#, fuzzy',
			'msgid "Maybe"',
			'msgstr "Quizá"',
			'msgctxt "menu"',
			'msgid "File"',
			'msgstr "Archivo"',
			'msgid "Bye"',
			'msgstr "Adiós"',
		].join('\n');

		assert.deepEqual(await gettext().parse(contents, 'es.po'), {
			Hello: 'Hola',
			menu: { File: 'Archivo' },
			Bye: 'Adiós',
		});
	});

	it('should fail when a message without a context has the name of a context', async () => {
		const contents = [
			'msgid "menu"',
			'msgstr "Menú"',
			'',
			'msgctxt "menu"',
			'msgid "File"',
			'msgstr "Archivo"',
		].join('\n');

		await assert.rejects(async () => gettext().parse(contents, 'es.po'), {
			message: /`es\.po` has a message `menu` without a context and a context with the same name/,
		});
	});

	it('should read names that every object has, like `constructor`', async () => {
		const contents = [
			'msgid "toString"',
			'msgstr "aTexto"',
			'',
			'msgctxt "constructor"',
			'msgid "New"',
			'msgstr "Nuevo"',
			'',
			// Left out, like Lunaria does with this name in every format.
			'msgid "__proto__"',
			'msgstr "proto"',
		].join('\n');

		assert.deepEqual(await gettext().parse(contents, 'es.po'), {
			toString: 'aTexto',
			constructor: { New: 'Nuevo' },
		});
	});

	it('should not add messages to every object', async () => {
		const contents = ['msgctxt "__proto__"', 'msgid "polluted"', 'msgstr "yes"'].join('\n');

		try {
			await gettext().parse(contents, 'es.po');
			assert.equal('polluted' in {}, false);
		} finally {
			// Every other test would have it too.
			Reflect.deleteProperty(Object.prototype, 'polluted');
		}
	});

	const source = [
		'msgid ""',
		'msgstr ""',
		'"Language: en\\n"',
		'',
		'#. The greeting on the home page',
		'#: src/home.js:4',
		'msgid "Hello"',
		'msgstr "Hello"',
		'',
		'#: src/home.js:9',
		'#, c-format',
		'msgid "Welcome, %s"',
		'msgstr "Welcome, %s"',
		'',
		'msgid "Untranslated"',
		'msgstr "Untranslated"',
		'',
		'msgid "Maybe"',
		'msgstr "Maybe"',
		'',
		'msgctxt "menu"',
		'msgid "File"',
		'msgstr "File"',
		'',
		'msgctxt "menu"',
		'msgid "Edit"',
		'msgstr "Edit"',
		'',
		'msgid "One file"',
		'msgid_plural "%d files"',
		'msgstr[0] "One file"',
		'msgstr[1] "%d files"',
		'',
		'msgid "One item"',
		'msgid_plural "%d items"',
		'msgstr[0] "One item"',
		'msgstr[1] "%d items"',
		'',
	].join('\n');

	// Like the dashboard, which gives the file's texts with the edits made to them.
	const write = async (contents: string | undefined, edits: Record<string, string>) => {
		const dictionary = contents === undefined ? {} : await gettext().parse(contents, 'es.po');

		for (const [id, text] of Object.entries(edits)) {
			const key = id.split('/');
			const name = key.at(-1) ?? '';
			const group = key.slice(0, -1).reduce((group, name) => {
				const nested = group[name] ?? {};
				group[name] = nested;
				return nested as Dictionary;
			}, dictionary);

			if (text) group[name] = text;
			else delete group[name];
		}

		return gettext().serialize?.({ lang: 'es', path: 'es.po', dictionary, contents, source }) ?? '';
	};

	it('should write edited texts in their place and keep the rest of the file', async () => {
		const result = await write(translation, { Hello: 'Hola "amigo"\\', 'menu/File': 'Archivo' });

		assert.equal(result, translation.replace('msgstr "Hola"', 'msgstr "Hola \\"amigo\\"\\\\"'));
		assert.equal((await gettext().parse(result, 'es.po')).Hello, 'Hola "amigo"\\');
	});

	it('should write the first form of a plural message and keep the others', async () => {
		const contents = `${translation}\n\nmsgctxt "menu"\nmsgid "One tab"\nmsgid_plural ""\n"%d tabs"\nmsgstr[0] ""\n"Una "\n"vieja"\nmsgstr[1] "%d pestañas"\n`;

		assert.equal(
			await write(contents, { 'One item': 'Un ítem', 'menu/One tab': 'Una pestaña' }),
			contents
				.replace(
					'msgstr[0] "Un elemento"\nmsgstr[1] ""',
					'msgstr[0] "Un ítem"\nmsgstr[1] "Un ítem"',
				)
				.replace('msgstr[0] ""\n"Una "\n"vieja"', 'msgstr[0] "Una pestaña"'),
		);
	});

	it('should fill the empty forms of a plural message, so it reads as localized', async () => {
		const contents = [
			'msgid "One file"',
			'msgid_plural "%d files"',
			'msgstr[0] ""',
			'msgstr[1] ""',
			'',
			'msgid "One item"',
			'msgid_plural "%d items"',
			'msgstr[0] ""',
			'msgstr[1] "%d elementos"',
			'',
		].join('\n');
		const edits = { 'One file': 'Un archivo', 'One item': 'Un elemento' };
		const result = await write(contents, edits);

		assert.ok(result.includes('msgstr[0] "Un archivo"\nmsgstr[1] "Un archivo"\n'), result);
		assert.ok(result.includes('msgstr[0] "Un elemento"\nmsgstr[1] "%d elementos"\n'), result);
		assert.deepEqual(await gettext().parse(result, 'es.po'), edits);

		assert.deepEqual(await gettext().parse(await write(undefined, edits), 'es.po'), edits);
	});

	it('should find a message the way it is read, wrapped, escaped or with no blank lines', async () => {
		const contents = [
			'msgctxt ""',
			'"long "',
			'"menu"',
			'msgid ""',
			'"One very long "',
			'"file"',
			'msgstr ""',
			'msgid "One caf\\303\\251"',
			'msgstr ""',
		].join('\n');

		assert.equal(
			await write(contents, { 'long menu/One very long file': 'Uno', 'One café': 'Un café' }),
			contents
				.replace('msgstr ""\nmsgid', 'msgstr "Uno"\nmsgid')
				.replace(/msgstr ""$/, 'msgstr "Un café"'),
		);
	});

	it('should write a text with line breaks over several lines, like gettext does', async () => {
		const result = await write(translation, { Hello: 'Hola\nmundo\n' });

		assert.ok(
			result.includes('msgid "Hello"\nmsgstr ""\n"Hola\\n"\n"mundo\\n"\n\nmsgid "Untranslated"'),
		);
		assert.equal((await gettext().parse(result, 'es.po')).Hello, 'Hola\nmundo\n');
	});

	it('should no longer mark an edited message as fuzzy', async () => {
		const contents = translation.replace(
			'#, fuzzy\nmsgid "Maybe"',
			'# Checked by Ana\n#, fuzzy, c-format\n#| msgid "Mayb"\nmsgid "Maybe"',
		);
		const result = await write(contents, { Maybe: 'Quizá' });

		assert.ok(
			result.includes('# Checked by Ana\n#, c-format\nmsgid "Maybe"\nmsgstr "Quizá"'),
			result,
		);
		assert.equal((await write(translation, { Maybe: 'Quizá' })).includes('fuzzy'), false);
		assert.equal((await gettext().parse(result, 'es.po')).Maybe, 'Quizá');
	});

	it('should empty the text of a message instead of removing it', async () => {
		assert.equal(
			await write(translation, { Hello: '' }),
			translation.replace('msgstr "Hola"', 'msgstr ""'),
		);
	});

	it('should add a message after the one before it in the source, with its comments', async () => {
		const result = await write(translation.replace(/\n\nmsgid "One item"[\s\S]*/, '\n'), {
			'Welcome, %s': 'Bienvenido, %s',
			'One item': 'Un elemento',
		});

		assert.ok(
			result.includes(
				'msgstr "Hola"\n\n#: src/home.js:9\n#, c-format\nmsgid "Welcome, %s"\nmsgstr "Bienvenido, %s"\n\nmsgid "Untranslated"',
			),
			result,
		);
		assert.ok(
			result.endsWith(
				'msgstr[1] "%d archivos"\n\nmsgid "One item"\nmsgid_plural "%d items"\nmsgstr[0] "Un elemento"\nmsgstr[1] "Un elemento"\n',
			),
			result,
		);
		assert.equal((await gettext().parse(result, 'es.po'))['Welcome, %s'], 'Bienvenido, %s');
	});

	it('should add a message before an edited fuzzy one that no blank line separates', async () => {
		const contents =
			'msgid ""\nmsgstr ""\n\nmsgid "Hello"\nmsgstr "Hola"\n#, fuzzy\nmsgid "Untranslated"\nmsgstr "Sin"\n';
		const result = await write(contents, {
			Untranslated: 'Sin traducir',
			'Welcome, %s': 'Bienvenido, %s',
		});

		assert.ok(
			result.includes(
				'msgstr "Hola"\n\n#: src/home.js:9\n#, c-format\nmsgid "Welcome, %s"\nmsgstr "Bienvenido, %s"\nmsgid "Untranslated"\nmsgstr "Sin traducir"\n',
			),
			result,
		);
		assert.equal((await gettext().parse(result, 'es.po')).Untranslated, 'Sin traducir');
	});

	it('should add the first message of the source after the header', async () => {
		const header = 'msgid ""\nmsgstr ""\n';
		const rest =
			'\nmsgid "Untranslated"\nmsgstr "Sin traducir"\n\n#~ msgid "Old"\n#~ msgstr "Viejo"\n';

		assert.equal(
			await write(header + rest, { Hello: 'Hola' }),
			`${header}\n#. The greeting on the home page\n#: src/home.js:4\nmsgid "Hello"\nmsgstr "Hola"\n${rest}`,
		);
	});

	it('should add messages to a big file right away', async () => {
		const messages = Array.from(
			{ length: 1000 },
			(_, index) => `msgid "Message ${index}"\nmsgstr "Mensaje ${index}"\n`,
		);
		const complete = messages.join('\n');
		const dictionary = await gettext().parse(complete, 'es.po');

		// The browser can't do anything else while the dashboard writes the file.
		const start = performance.now();
		const result = gettext().serialize?.({
			lang: 'es',
			path: 'es.po',
			dictionary,
			contents: messages.slice(0, -20).join('\n'),
			source: complete,
		});

		assert.ok(performance.now() - start < 1000);
		assert.equal(result, complete);
	});

	it('should start a new file from its source, with only the edited texts', async () => {
		const result = await write(undefined, { Hello: 'Hola', 'menu/Edit': 'Editar' });

		assert.ok(result.startsWith('msgid ""\nmsgstr ""\n"Language: en\\n"\n\n#. The greeting'));
		assert.deepEqual(await gettext().parse(result, 'es.po'), {
			Hello: 'Hola',
			menu: { Edit: 'Editar' },
		});
		assert.ok(
			result.includes('msgid "One file"\nmsgid_plural "%d files"\nmsgstr[0] ""\nmsgstr[1] ""'),
		);
	});

	it('should keep the line breaks of the file', async () => {
		const contents = translation.replaceAll('\n', '\r\n');

		assert.equal(
			await write(contents, { Hello: 'Hey' }),
			contents.replace('msgstr "Hola"', 'msgstr "Hey"'),
		);
	});

	it('should write texts back with nothing but what is in the function', async () => {
		// The dashboard passes the function to the browser as source text only.
		const serialize = new Function(`return ${gettext().serialize}`)();

		assert.equal(
			serialize({
				lang: 'es',
				path: 'es.po',
				dictionary: { ...(await gettext().parse(translation, 'es.po')), Hello: 'Hey' },
				contents: translation,
				source,
			}),
			translation.replace('msgstr "Hola"', 'msgstr "Hey"'),
		);
	});

	it('should write with the same code it reads with', () => {
		// The writer can't import what reads the entries, so it has a copy of its own.
		const code = (source: unknown) =>
			String(source)
				.replace(/\s+/g, '')
				.replace(/,(?=[}\])])/g, '');

		for (const reader of [readEntries, fieldText]) {
			assert.ok(code(gettext().serialize).includes(code(reader)), `${reader.name}() is different`);
		}
	});

	it('should tell Lunaria which keys a PO dictionary misses', async () => {
		await withTestRepo(async (repo) => {
			// The source has a text for every message, and none of them is fuzzy.
			repo.writeFile(
				'locales/en/messages.po',
				template.replace('#, fuzzy\n', '').replaceAll('msgstr ""', 'msgstr "English"'),
			);
			repo.writeFile('locales/es/messages.po', translation);
			repo.commitAllChanges('add', '2024-01-01');

			const lunaria = await createLunaria({
				logLevel: 'silent',
				config: {
					repository: { name: 'yanthomasdev/lunaria' },
					sourceLocale: { label: 'English', lang: 'en' },
					locales: [{ label: 'Spanish', lang: 'es' }],
					files: [
						{
							include: ['locales/en/messages.po'],
							pattern: 'locales/@lang/messages.po',
							type: 'dictionary',
						},
					],
					dictionary: { formats: [gettext()] },
				},
			});
			const [entry] = await lunaria.getFullStatus();
			const [localization] = entry?.localizations ?? [];

			assert.ok(localization?.status !== 'missing' && localization?.type === 'dictionary');
			assert.deepEqual(localization.missingKeys, [['Untranslated'], ['Maybe']]);
		});
	});
});
