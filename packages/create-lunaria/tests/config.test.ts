import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { createConfigFile } from '../src/config.ts';

const answers = {
	hosting: 'github',
	name: 'lunariajs/lunaria',
	branch: 'main',
	rootDir: '',
	formats: [],
	localization: undefined,
} satisfies Parameters<typeof createConfigFile>[0];

describe('createConfigFile()', () => {
	it('should write a configuration to complete without locales', () => {
		assert.equal(
			createConfigFile(answers),
			[
				'import { defineConfig } from "@lunariajs/core/config";',
				'',
				'export default defineConfig({',
				'\trepository: {',
				'\t\tname: "lunariajs/lunaria",',
				'\t},',
				'\t// Complete your configuration with your source locale, localized locales, and tracked files.',
				'\t// Read the configuration reference: https://lunaria.dev/reference/configuration/',
				'\t//',
				'\t// sourceLocale: { label: "English", lang: "en" },',
				'\t// locales: [{ label: "Português", lang: "pt" }],',
				'\t// files: [',
				'\t// \t{',
				'\t// \t\tinclude: ["src/content/docs/**/*.mdx"],',
				'\t// \t\tpattern: "src/content/docs/@lang/@path",',
				'\t// \t\ttype: "universal",',
				'\t// \t},',
				'\t// ],',
				'});',
				'',
			].join('\n'),
		);
	});

	it("should set only the repository options that aren't the defaults", () => {
		const config = createConfigFile({
			...answers,
			branch: 'trunk',
			rootDir: 'docs',
			hosting: 'gitlab',
		});

		assert.ok(
			config.includes(
				'\t\tname: "lunariajs/lunaria",\n\t\tbranch: "trunk",\n\t\trootDir: "docs",\n\t\thosting: "gitlab",\n\t},',
			),
			config,
		);
	});

	it('should add the dictionary formats', () => {
		const config = createConfigFile({
			...answers,
			formats: [
				{ name: 'gettext', package: '@lunariajs/gettext' },
				{ name: 'arb', package: '@lunariajs/arb' },
			],
		});

		assert.ok(
			config.startsWith(
				'import { defineConfig } from "@lunariajs/core/config";\nimport gettext from "@lunariajs/gettext";\nimport arb from "@lunariajs/arb";\n\n',
			),
			config,
		);
		assert.ok(
			config.includes('\t},\n\tdictionary: {\n\t\tformats: [gettext(), arb()],\n\t},\n'),
			config,
		);
	});

	it('should write the locales and files it read', () => {
		const config = createConfigFile({
			...answers,
			localization: {
				sourceLocale: { label: 'English', lang: 'en', parameters: { folder: '' } },
				locales: [{ label: 'Português do Brasil', lang: 'pt-BR', parameters: { folder: 'pt-br' } }],
				files: [
					{
						include: ['src/content/docs/**/*.{md,mdx}'],
						exclude: ['src/content/docs/pt-br/**'],
						pattern: {
							source: 'src/content/docs/@path',
							locales: 'src/content/docs/@folder/@path',
						},
						type: 'universal',
					},
				],
			},
		});

		assert.ok(
			config.endsWith(
				[
					'\t},',
					'\tsourceLocale: { label: "English", lang: "en", parameters: { folder: "" } },',
					'\tlocales: [',
					'\t\t{ label: "Português do Brasil", lang: "pt-BR", parameters: { folder: "pt-br" } },',
					'\t],',
					'\tfiles: [',
					'\t\t{',
					'\t\t\tinclude: ["src/content/docs/**/*.{md,mdx}"],',
					'\t\t\texclude: ["src/content/docs/pt-br/**"],',
					'\t\t\tpattern: { source: "src/content/docs/@path", locales: "src/content/docs/@folder/@path" },',
					'\t\t\ttype: "universal",',
					'\t\t},',
					'\t],',
					'});',
					'',
				].join('\n'),
			),
			config,
		);
	});

	it('should write an example of the files if it only read the locales', () => {
		const config = createConfigFile({
			...answers,
			localization: {
				sourceLocale: { label: 'English', lang: 'en' },
				locales: [{ label: 'Español', lang: 'es' }],
				exampleFiles: [
					{
						include: ['src/content/blog/en/**/*.md'],
						pattern: 'src/content/blog/@lang/@path',
						type: 'universal',
					},
				],
			},
		});

		assert.ok(
			config.includes(
				'\t},\n\tsourceLocale: { label: "English", lang: "en" },\n\tlocales: [{ label: "Español", lang: "es" }],\n\t// ',
			),
			config,
		);
		assert.ok(config.includes('\t// \t\tinclude: ["src/content/blog/en/**/*.md"],\n'), config);
		assert.ok(config.includes('\t// \t\tpattern: "src/content/blog/@lang/@path",\n'), config);
	});
});
