import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { createLunaria } from '@lunariajs/core';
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

	it('should write edited texts back as entries of a PO file', () => {
		assert.deepEqual(
			gettext().serialize?.({
				path: 'es.po',
				contents: translation,
				edits: [
					{ key: ['Hello'], text: 'Hola "amigo"' },
					{ key: ['menu', 'File'], text: 'Archivo' },
				],
			}),
			{
				whole: false,
				text: 'msgid "Hello"\nmsgstr "Hola \\"amigo\\""\n\nmsgctxt "menu"\nmsgid "File"\nmsgstr "Archivo"\n',
			},
		);
	});

	it('should write a plural message back with its plural, and its other forms as they are', () => {
		const contents = `${translation}\n\nmsgctxt "menu"\nmsgid "One tab"\nmsgid_plural ""\n"%d tabs"\nmsgstr[0] ""\nmsgstr[1] "%d pestañas"\nmsgstr[2] ""\n"%d pestañas, muchas"\n`;

		assert.equal(
			gettext().serialize?.({
				path: 'es.po',
				contents,
				edits: [
					{ key: ['One item'], text: 'Un elemento' },
					{ key: ['menu', 'One tab'], text: 'Una pestaña' },
				],
			}).text,
			[
				'msgid "One item"',
				'msgid_plural "%d items"',
				'msgstr[0] "Un elemento"',
				'msgstr[1] ""',
				'',
				'msgctxt "menu"',
				'msgid "One tab"',
				'msgid_plural ""',
				'"%d tabs"',
				'msgstr[0] "Una pestaña"',
				'msgstr[1] "%d pestañas"',
				'msgstr[2] ""',
				'"%d pestañas, muchas"',
				'',
			].join('\n'),
		);
	});

	it('should find a message written over several lines', () => {
		// Long strings are wrapped, starting with an empty `""`.
		const contents = [
			'msgctxt ""',
			'"long "',
			'"menu"',
			'msgid ""',
			'"One very long "',
			'"file"',
			'msgid_plural "%d very long files"',
			'msgstr[0] ""',
			'msgstr[1] "%d archivos muy largos"',
		].join('\n');

		assert.equal(
			gettext().serialize?.({
				path: 'es.po',
				contents,
				edits: [{ key: ['long menu', 'One very long file'], text: 'Un archivo muy largo' }],
			}).text,
			[
				'msgctxt "long menu"',
				'msgid "One very long file"',
				'msgid_plural "%d very long files"',
				'msgstr[0] "Un archivo muy largo"',
				'msgstr[1] "%d archivos muy largos"',
				'',
			].join('\n'),
		);
	});

	it('should find a message the way it is read, with escapes and no blank lines', () => {
		const contents = [
			'msgid "Hello"',
			'msgstr "Hola"',
			'msgid "One caf\\303\\251"',
			'msgid_plural "%d caf\\303\\251s"',
			'msgstr[0] ""',
			'msgstr[1] "%d cafés"',
		].join('\n');

		assert.equal(
			gettext().serialize?.({
				path: 'es.po',
				contents,
				edits: [{ key: ['One café'], text: 'Un café' }],
			}).text,
			[
				'msgid "One café"',
				'msgid_plural "%d caf\\303\\251s"',
				'msgstr[0] "Un café"',
				'msgstr[1] "%d cafés"',
				'',
			].join('\n'),
		);
	});

	it('should write texts back with nothing but what is in the function', () => {
		// The dashboard passes the function to the browser as source text only.
		const serialize = new Function(`return ${gettext().serialize}`)();

		assert.equal(
			serialize({ path: 'es.po', contents: undefined, edits: [{ key: ['Hello'], text: 'Hola' }] })
				.text,
			'msgid "Hello"\nmsgstr "Hola"\n',
		);
	});

	it('should tell Lunaria which keys a PO dictionary misses', async () => {
		const repo = realpathSync(mkdtempSync(join(tmpdir(), 'lunaria-gettext-')));
		const git = (...args: string[]) => {
			const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
			assert.equal(result.status, 0, result.stderr);
		};
		const root = process.cwd();

		try {
			for (const [lang, contents] of [
				// The source has a text for every message, and none of them is fuzzy.
				['en', template.replace('#, fuzzy\n', '').replaceAll('msgstr ""', 'msgstr "English"')],
				['es', translation],
			] as const) {
				mkdirSync(join(repo, 'locales', lang), { recursive: true });
				writeFileSync(join(repo, 'locales', lang, 'messages.po'), contents);
			}
			git('init');
			git('add', '-A');
			git(
				'-c',
				'user.name=lunaria-test',
				'-c',
				'user.email=test@example.com',
				'commit',
				'-m',
				'add',
			);
			process.chdir(repo);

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
		} finally {
			process.chdir(root);
			// A Git process that just ended can hold its folder for a moment on Windows.
			rmSync(repo, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
		}
	});
});
