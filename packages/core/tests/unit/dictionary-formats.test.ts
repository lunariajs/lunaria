import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { json } from '../../src/dictionaries/formats/json.ts';
import { module } from '../../src/dictionaries/formats/module.ts';
import { yaml } from '../../src/dictionaries/formats/yaml.ts';
import type { Dictionary, DictionaryFormat } from '../../src/dictionaries/types.ts';

const dictionary = {
	hello: 'Hello',
	nav: { home: 'Início', 'guides.welcome': 'It\'s "here"' },
	multiline: 'One\nTwo',
};

describe('Dictionary formats', () => {
	for (const [format, path, source] of [
		[json, 'es.json', '{}'],
		[yaml, 'es.yml', ''],
		[module, 'es.ts', 'export default {};'],
	] as const) {
		it(`should write ${format.name} dictionaries that read back as the same texts`, async () => {
			const text = write(format, path, dictionary, undefined, source);

			assert.deepEqual(await format.parse(text, path), dictionary);
		});

		it(`should write ${format.name} dictionaries with nothing but what is in the function`, async () => {
			// The dashboard passes the function to the browser as source text only.
			const serialize = new Function(`return (${format.serialize})`)();
			const text = serialize({ lang: 'es', path, dictionary, contents: undefined, source });

			assert.deepEqual(await format.parse(text, path), dictionary);
		});
	}

	it('should write JSON with the indentation of the file and its $schema', () => {
		const contents = '{\n\t"$schema": "./schema.json",\n\t"hello": "Hola"\n}\n';

		assert.equal(
			write(json, 'es.json', { hello: 'Olá', nav: { home: 'Início' } }, contents),
			'{\n\t"$schema": "./schema.json",\n\t"hello": "Olá",\n\t"nav": {\n\t\t"home": "Início"\n\t}\n}\n',
		);
	});

	it('should write YAML with quotes only where they are needed', () => {
		assert.equal(
			write(yaml, 'es.yml', {
				'site.title': "Documentation d'Astro",
				plain: 'Bienvenue le monde !',
				colon: 'Note: this',
				word: 'yes',
				nav: { home: 'Início' },
			}),
			[
				"site.title: Documentation d'Astro",
				'plain: Bienvenue le monde !',
				"colon: 'Note: this'",
				"word: 'yes'",
				'nav:',
				'  home: Início',
				'',
			].join('\n'),
		);
	});

	it('should quote YAML texts that would read back as numbers', async () => {
		const texts = { hex: '0x1F', octal: '0o17', '0x10': 'Sixteen' };

		assert.deepEqual(await yaml.parse(write(yaml, 'es.yml', texts), 'es.yml'), texts);
	});

	it('should write YAML with the indentation of the file', () => {
		assert.equal(
			write(yaml, 'es.yml', { nav: { home: 'Início' } }, 'nav:\n    home: Home\n'),
			'nav:\n    home: Início\n',
		);
	});

	it('should read a module with a top-level await', async () => {
		const contents = "const title = await Promise.resolve('Lunaria');\nexport default { title };\n";

		assert.deepEqual(await module.parse(contents, 'en.ts'), { title: 'Lunaria' });
	});

	it('should keep the code around the object a module exports', () => {
		const contents = [
			"import { navDictionary } from '../../util/navDictionary';",
			'',
			'// The links of the sidebar.',
			'export default navDictionary({',
			"\ttutorial: 'Tutoriel', // A comment",
			"\t'guides.welcome': 'Bienvenue { le } monde',",
			'});',
			'',
		].join('\n');

		assert.equal(
			write(module, 'fr.ts', { tutorial: 'Tutoriel', 'guides.welcome': "C'est ici" }, contents),
			[
				"import { navDictionary } from '../../util/navDictionary';",
				'',
				'// The links of the sidebar.',
				'export default navDictionary({',
				"\ttutorial: 'Tutoriel',",
				`\t'guides.welcome': "C'est ici",`,
				'});',
				'',
			].join('\n'),
		);
	});

	it('should keep what comes after the object a module exports', () => {
		const contents = "export default {\n  hello: 'Hola',\n} satisfies Texts;\n";

		assert.equal(
			write(module, 'es.ts', { hello: 'Olá' }, contents),
			"export default {\n  hello: 'Olá',\n} satisfies Texts;\n",
		);
		assert.equal(
			write(module, 'es.cjs', { hello: 'Olá' }, "module.exports = {\n  hello: 'Hola',\n};\n"),
			"module.exports = {\n  hello: 'Olá',\n};\n",
		);
	});

	it('should write a module with the indentation of its texts, not of its comments', () => {
		const comment = '/**\n * The texts of the site.\n */\n';

		for (const [contents, expected] of [
			["export default {\n\thello: 'Hola',\n};\n", "export default {\n\thello: 'Olá',\n};\n"],
			["export const hello = 'Hola';\n", "export const hello = 'Olá';\n"],
			['const texts = {};\nexport default texts;\n', undefined],
		] as const) {
			assert.equal(
				write(module, 'es.ts', { hello: 'Olá' }, comment + contents),
				expected ? comment + expected : "export default {\n\thello: 'Olá',\n};\n",
			);
		}
	});

	it('should not take code in a comment or a text for what a module exports', () => {
		for (const before of [
			"// export default { hello: 'Hi' }\n",
			"/**\n * Don't use `export default { hello: 'Hi' }`.\n */\n",
			"/*\nexport const hello = 'Hi';\n*/\n",
			"const example = 'module.exports = {}';\n",
			'const example = `\nexport default {}\n`;\n',
		]) {
			assert.equal(
				write(
					module,
					'es.ts',
					{ hello: 'Olá' },
					`${before}export default {\n\thello: 'Hola',\n};\n`,
				),
				`${before}export default {\n\thello: 'Olá',\n};\n`,
			);
		}
	});

	it('should write a module of named exports as named exports', async () => {
		const contents =
			"// Texts\nexport const hello = 'Hola';\nexport const nav = { home: 'Casa' };\n";
		const text = write(module, 'es.ts', { hello: 'Olá', nav: { home: 'Início' } }, contents);

		assert.equal(
			text,
			"// Texts\nexport const hello = 'Olá';\nexport const nav = {\n\thome: 'Início',\n};\n",
		);
		assert.deepEqual(await module.parse(text, 'es.ts'), {
			hello: 'Olá',
			nav: { home: 'Início' },
		});
	});

	it('should start a new module from the code around its source', () => {
		const source = "import { ui } from './ui';\n\nexport default ui({\n\thello: 'Hello',\n});\n";

		assert.equal(
			write(module, 'es.ts', { hello: 'Hola' }, undefined, source),
			"import { ui } from './ui';\n\nexport default ui({\n\thello: 'Hola',\n});\n",
		);
	});

	it('should write a plain default export when it finds no object to replace', () => {
		assert.equal(
			write(module, 'es.ts', { hello: 'Hola' }, 'const texts = {};\nexport default texts;\n'),
			"export default {\n\thello: 'Hola',\n};\n",
		);
	});

	it('should write a CommonJS module as CommonJS when it finds no object to replace', async () => {
		for (const [path, contents] of [
			['es.cjs', 'const texts = {};\nmodule.exports = texts;\n'],
			['es.js', "exports.hello = 'Hello';\n"],
			['es.cjs', undefined],
		] as const) {
			const text = write(module, path, { hello: 'Hola' }, contents);

			assert.equal(text, "module.exports = {\n\thello: 'Hola',\n};\n");
		}
	});
});

function write(
	format: DictionaryFormat,
	path: string,
	dictionary: Dictionary,
	contents?: string,
	source = '',
) {
	return format.serialize?.({ lang: 'es', path, dictionary, contents, source }) ?? '';
}
