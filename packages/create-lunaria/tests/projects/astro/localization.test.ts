import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { astro as astroType } from '../../../src/projects/astro/astro.ts';
import { starlight as starlightType } from '../../../src/projects/astro/starlight.ts';
import { readLocalization } from '../../../src/projects/index.ts';
import { testProject } from '../../utils.ts';

const docs = 'src/content/docs';

describe('readLocalization()', () => {
	it('should read the locales and files of a Starlight site', () => {
		assert.deepEqual(
			starlight(`locales: {
				root: { label: 'English', lang: 'en' },
				ja: { label: '日本語', lang: '' },
				es: { label: 'Castellano' },
			}`),
			{
				sourceLocale: { label: 'English', lang: 'en' },
				locales: [
					{ label: '日本語', lang: 'ja' },
					{ label: 'Castellano', lang: 'es' },
				],
				files: [
					{
						include: [`${docs}/**/*.{md,mdx}`],
						exclude: [`${docs}/{ja,es}/**`],
						pattern: { source: `${docs}/@path`, locales: `${docs}/@lang/@path` },
						type: 'universal',
					},
				],
			},
		);
	});

	it("should add a parameter for folders that aren't named like their language", () => {
		const localization = starlight(`locales: {
			root: { label: 'English', lang: 'en' },
			'pt-br': { label: 'Português do Brasil', lang: 'pt-BR' },
		}`);

		assert.deepEqual(localization?.sourceLocale, {
			label: 'English',
			lang: 'en',
			parameters: { folder: '' },
		});
		assert.deepEqual(localization.locales, [
			{ label: 'Português do Brasil', lang: 'pt-BR', parameters: { folder: 'pt-br' } },
		]);
		assert.deepEqual(localization.files?.[0]?.exclude, [`${docs}/pt-br/**`]);
		assert.deepEqual(localization.files?.[0]?.pattern, {
			source: `${docs}/@path`,
			locales: `${docs}/@folder/@path`,
		});
	});

	it('should read a default locale with its own folder, `srcDir` and the UI strings', () => {
		const project = testProject({
			'astro.config.mjs': starlightConfig(
				"defaultLocale: 'en', locales: { en: { label: 'English' }, ja: { label: '日本語' } }",
			).replace('defineConfig({', "defineConfig({ srcDir: './site/',"),
			'site/content/i18n/en.yml': '',
		});
		const localization = readLocalization(project, starlightType);

		assert.deepEqual(localization?.files, [
			{
				include: ['site/content/docs/en/**/*.{md,mdx}'],
				pattern: 'site/content/docs/@lang/@path',
				type: 'universal',
			},
			{
				include: ['site/content/i18n/en.yml'],
				pattern: 'site/content/i18n/@lang.yml',
				type: 'dictionary',
			},
		]);
	});

	it('should follow constants and relative imports', () => {
		const locales = "{ root: { label: 'English', lang: 'en' }, ja: { label: '日本語' } }";
		const files: Record<string, string> = {
			'config/locales.ts': `import { ja } from '../ja';\nexport const all = { root: { label: 'English', lang: 'en' }, ja } satisfies Locales;\n`,
			'ja.mjs': "export const ja = { label: '日本語' };\n",
			'default.js': `const locales = ${locales};\nexport default locales;\n`,
			'locales.json':
				'{ "root": { "label": "English", "lang": "en" }, "ja": { "label": "日本語" } }',
		};

		for (const line of [
			`export const locales = ${locales} as const;`,
			"import { all as locales } from './config/locales';",
			"import locales from './default.js';",
			"import locales from './locales.json';",
		]) {
			const project = testProject({
				...files,
				'astro.config.mjs': `${line}\n${starlightConfig('locales')}`,
			});
			const localization = readLocalization(project, starlightType);

			assert.deepEqual(localization?.locales, [{ label: '日本語', lang: 'ja' }], line);
		}
	});

	it('should read the locales of an Astro site, with an example of its files', () => {
		assert.deepEqual(astro("defaultLocale: 'en', locales: ['en', 'es']"), {
			sourceLocale: { label: 'English', lang: 'en' },
			locales: [{ label: 'Español', lang: 'es' }],
			exampleFiles: [
				{
					include: ['src/content/blog/en/**/*.md'],
					pattern: 'src/content/blog/@lang/@path',
					type: 'universal',
				},
			],
		});

		assert.deepEqual(
			astro("defaultLocale: 'en', locales: ['en', { path: 'brazil', codes: ['pt-BR', 'pt'] }]"),
			{
				sourceLocale: { label: 'English', lang: 'en', parameters: { folder: 'en' } },
				locales: [{ label: 'Português (Brasil)', lang: 'pt-BR', parameters: { folder: 'brazil' } }],
				exampleFiles: [
					{
						include: ['src/content/blog/en/**/*.md'],
						pattern: 'src/content/blog/@folder/@path',
						type: 'universal',
					},
				],
			},
		);
	});

	it("should read a locale that isn't a valid language tag", () => {
		const project = testProject({
			'astro.config.mjs': starlightConfig(
				"locales: { root: { label: 'English', lang: 'en' }, pt_BR: { label: 'Português' } }",
			),
		});

		assert.deepEqual(readLocalization(project, starlightType)?.locales, [
			{ label: 'Português', lang: 'pt_BR' },
		]);
	});

	it("should return nothing for locales it can't read or track", () => {
		for (const options of [
			"title: 'Docs'",
			'locales: getLocales()',
			"locales: { root: { label: 'English', lang: getLang() }, ja: { label: '日本語' } }",
			"locales: { ...shared, ja: { label: '日本語' } }",
			'locales: missing',
			"locales: { root: { label: 'English', lang: 'en' } }",
			"defaultLocale: 'de', locales: { en: { label: 'English' }, ja: { label: '日本語' } }",
			// The source files would be inside another locale's folder.
			"defaultLocale: 'ja', locales: { root: { label: 'English', lang: 'en' }, ja: { label: '日本語' } }",
		]) {
			assert.equal(starlight(options), undefined, options);
		}

		assert.equal(astro("defaultLocale: 'fr', locales: ['en', 'es']"), undefined);
		assert.equal(astro("defaultLocale: 'en', locales: ['en']"), undefined);
	});
});

function starlight(options: string) {
	const project = testProject({ 'astro.config.mjs': starlightConfig(options) });

	return readLocalization(project, starlightType);
}

function starlightConfig(options: string) {
	return `import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

export default defineConfig({ integrations: [starlight({ ${options} })] });
`;
}

function astro(i18n: string) {
	const project = testProject({
		'astro.config.mjs': `export default { i18n: { ${i18n} } };\n`,
	});

	return readLocalization(project, astroType);
}
