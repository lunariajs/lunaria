import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { parse } from '@babel/parser';
import { astro } from '../../../src/projects/astro/astro.ts';
import { starlight } from '../../../src/projects/astro/starlight.ts';
import { testProject } from '../../utils.ts';

const astroConfig = lines(
	"import { defineConfig } from 'astro/config';",
	'',
	'export default defineConfig({',
	'\ti18n: {',
	"\t\tdefaultLocale: 'en',",
	"\t\tlocales: ['en', 'pt-br'],",
	'\t},',
	'});',
);

const starlightConfig = lines(
	"import starlight from '@astrojs/starlight';",
	"import { defineConfig } from 'astro/config';",
	'',
	'export default defineConfig({',
	'\tintegrations: [',
	'\t\tstarlight({',
	"\t\t\ttitle: 'Docs',",
	"\t\t\tdefaultLocale: 'root',",
	'\t\t\tlocales: {',
	"\t\t\t\troot: { label: 'English', lang: 'en' },",
	"\t\t\t\tja: { label: '日本語' },",
	'\t\t\t},',
	'\t\t}),',
	'\t],',
	'});',
);

const editedStarlightConfig = lines(
	"import starlight from '@astrojs/starlight';",
	"import { defineConfig } from 'astro/config';",
	"import lunaria from '@lunariajs/starlight';",
	'',
	'export default defineConfig({',
	'\tintegrations: [',
	'\t\tstarlight({',
	"\t\t\ttitle: 'Docs',",
	"\t\t\tdefaultLocale: 'root',",
	'\t\t\tlocales: {',
	"\t\t\t\troot: { label: 'English', lang: 'en' },",
	"\t\t\t\tja: { label: '日本語' },",
	'\t\t\t},',
	'\t\t\tplugins: [lunaria()],',
	'\t\t}),',
	'\t],',
	'});',
);

describe('integration.addTo()', () => {
	it('should add the Astro integration', () => {
		const edited = addTo(astroConfig, 'astro') ?? '';

		assert.equal(
			edited,
			lines(
				"import { defineConfig } from 'astro/config';",
				"import lunaria from '@lunariajs/astro';",
				'',
				'export default defineConfig({',
				'\ti18n: {',
				"\t\tdefaultLocale: 'en',",
				"\t\tlocales: ['en', 'pt-br'],",
				'\t},',
				'\tintegrations: [lunaria()],',
				'});',
			),
		);
		assert.doesNotThrow(() => parse(edited, { sourceType: 'module' }));
	});

	it('should add the Starlight plugin', () => {
		assert.equal(addTo(starlightConfig, 'starlight'), editedStarlightConfig);
	});

	it('should add to existing plugins', () => {
		const edited = addTo(
			lines(
				"import starlight from '@astrojs/starlight';",
				"import { defineConfig } from 'astro/config';",
				"import other from 'other';",
				'',
				'export default defineConfig({',
				"\tintegrations: [starlight({ title: 'Docs', plugins: [other()], defaultLocale: 'en' })],",
				'});',
			),
			'starlight',
		);

		assert.ok(
			edited?.includes("import other from 'other';\nimport lunaria from '@lunariajs/starlight';\n"),
			edited ?? '',
		);
		assert.ok(
			edited?.includes("plugins: [other(), lunaria()], defaultLocale: 'en' })"),
			edited ?? '',
		);
	});

	it('should add to a list of integrations on several lines', () => {
		const edited = addTo(
			lines(
				"import mdx from '@astrojs/mdx';",
				"import { defineConfig } from 'astro/config';",
				'',
				'export default defineConfig({',
				'\tintegrations: [',
				'\t\tmdx(),',
				'\t],',
				'});',
			),
			'astro',
		);

		assert.ok(
			edited?.includes('\tintegrations: [\n\t\tmdx(),\n\t\tlunaria(),\n\t],\n'),
			edited ?? '',
		);
	});

	it('should keep the comments of an empty list', () => {
		assert.equal(
			addTo('export default { integrations: [\n\t// mdx(),\n] };\n', 'astro'),
			"import lunaria from '@lunariajs/astro';\n\nexport default { integrations: [lunaria()\n\t// mdx(),\n] };\n",
		);
	});

	it('should not add a name that is already used', () => {
		for (const line of [
			'const { lunaria } = settings;',
			'const [lunaria] = settings;',
			"import { lunaria } from './settings';",
			'function lunaria() {}',
			'export class lunaria {}',
			'export const lunaria = 1;',
		]) {
			assert.equal(
				addTo(`${line}\nexport default { integrations: [] };\n`, 'astro'),
				undefined,
				line,
			);
		}
	});

	it('should add to a configuration in a constant', () => {
		const inConstant = (config: string) =>
			config
				.replace('export default defineConfig(', 'const config = defineConfig(')
				.concat('\nexport default config satisfies Config;\n');

		assert.equal(
			addTo(inConstant(starlightConfig), 'starlight'),
			inConstant(editedStarlightConfig),
		);
	});

	it('should change nothing in a site it already set up', () => {
		assert.equal(addTo(editedStarlightConfig, 'starlight'), editedStarlightConfig);
	});

	it('should keep CRLF line endings', () => {
		assert.equal(
			addTo(starlightConfig.replaceAll('\n', '\r\n'), 'starlight'),
			editedStarlightConfig.replaceAll('\n', '\r\n'),
		);
	});

	it('should keep a byte order mark', () => {
		assert.equal(addTo(`\uFEFF${starlightConfig}`, 'starlight'), `\uFEFF${editedStarlightConfig}`);
	});

	it("should give up on what it can't change safely", () => {
		for (const [config, integration] of [
			['module.exports = {};\n', 'astro'],
			[
				"import { defineConfig } from 'astro/config';\n\nexport default defineConfig({ integrations: getIntegrations() });\n",
				'astro',
			],
			[astroConfig, 'starlight'],
			['export default defineConfig({\n', 'astro'],
			[`import lunaria from 'other';\n${astroConfig}`, 'astro'],
			// The list would replace the one from the spread.
			[astroConfig.replace('defineConfig({\n', 'defineConfig({\n\t...base,\n'), 'astro'],
			[starlightConfig.replace('starlight({\n', 'starlight({\n\t\t\t...shared,\n'), 'starlight'],
			// The items before it would be lost.
			[
				"import mdx from '@astrojs/mdx';\n\nexport default defineConfig({ integrations: [mdx(), ,] });\n",
				'astro',
			],
			[
				"import mdx from '@astrojs/mdx';\n\nexport default defineConfig({ integrations: [(mdx())] });\n",
				'astro',
			],
		] as const) {
			assert.equal(addTo(config, integration), undefined, config);
		}
	});

	it('should add to an empty configuration', () => {
		assert.equal(
			addTo(
				"import { defineConfig } from 'astro/config';\n\nexport default defineConfig({});\n",
				'astro',
			),
			"import { defineConfig } from 'astro/config';\nimport lunaria from '@lunariajs/astro';\n\nexport default defineConfig({ integrations: [lunaria()] });\n",
		);
	});
});

function addTo(source: string, type: 'astro' | 'starlight') {
	const project = testProject({ 'astro.config.mjs': source });

	return { astro, starlight }[type].integration?.addTo(project)?.contents;
}

function lines(...text: string[]) {
	return `${text.join('\n')}\n`;
}
