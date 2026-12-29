import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { after, describe, it } from 'node:test';
import starlight from '@astrojs/starlight';
import { build } from 'astro';
import { makeTestSite } from '../../../test-utils/index.ts';
import lunaria from '../src/index.ts';

describe('Starlight plugin', () => {
	const repo = makeTestSite(join(import.meta.dirname, '..'));
	const site = repo.getRepoPath();
	const locales = {
		root: { label: 'English', lang: 'en' },
		pt: { label: 'Português', lang: 'pt-BR' },
	};

	const component = join(import.meta.dirname, '../src/components/LunariaNotice.ts')
		.split(sep)
		.join('/');

	const buildSite = async () => {
		const cwd = process.cwd();
		process.chdir(site);
		try {
			await build({
				root: site,
				configFile: false,
				logLevel: 'silent',
				integrations: [starlight({ title: 'Docs', locales, plugins: [lunaria()] })],
			});
		} finally {
			process.chdir(cwd);
		}
	};

	after(() => repo.cleanup());

	it("should show the notice below the title, styled like Starlight's", async () => {
		repo.writeFileTree({
			'lunaria.config.mjs': `export default ${JSON.stringify({
				repository: { name: 'lunariajs/lunaria' },
				sourceLocale: { lang: 'en', parameters: { folder: '' } },
				locales: [{ lang: 'pt-BR', parameters: { folder: 'pt' } }],
				files: [
					{
						include: ['src/content/docs/**/*.md'],
						exclude: ['src/content/docs/pt/**'],
						pattern: {
							source: 'src/content/docs/@path',
							locales: 'src/content/docs/@folder/@path',
						},
						type: 'universal',
					},
				],
			})};\n`,
			'src/content.config.ts': `import { defineCollection } from 'astro:content';
import { docsLoader, i18nLoader } from '@astrojs/starlight/loaders';
import { docsSchema, i18nSchema } from '@astrojs/starlight/schema';

export const collections = {
	docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),
	i18n: defineCollection({ loader: i18nLoader(), schema: i18nSchema() }),
};
`,
			'src/pages/pt/custom.astro': `---
import LunariaNotice from '${component}';
---
<html lang="pt-BR"><body><LunariaNotice filePath="src/content/docs/pt/guide.md" lang="pt-BR" /></body></html>
`,
			'src/content/docs/guide.md': '---\ntitle: Guide\n---\n\nOne.\n',
			'src/content/docs/pt/guide.md': '---\ntitle: Guia\n---\n\nUm.\n',
			'src/content/docs/only-english.md': '---\ntitle: Only English\n---\n\nOne.\n',
		});
		repo.commitAllChanges('Add the docs', '2024-01-01T00:00:00Z');
		repo.writeFileTree({
			'src/content/docs/guide.md': '---\ntitle: Guide\n---\n\nOne.\nTwo.\n',
			'src/content/docs/only-english.md': '---\ntitle: Only English\n---\n\nOne.\nTwo.\n',
		});
		repo.commitAllChanges('Add to the docs', '2024-02-01T00:00:00Z');

		await buildSite();

		const html = (path: string) => readFileSync(join(site, 'dist', path), 'utf8');
		const guide = html('pt/guide/index.html');

		assert.match(
			guide,
			/<h1 id="_top"[^>]*>Guia<\/h1>\s*<div class="lunaria-notice[^"]*" data-pagefind-ignore[^>]*>\s*<p class="sl-flex[^"]*"[^>]*>\s*<svg[^>]*>.*?<\/svg>\s*<span[^>]*><bdi lang="en"[^>]*>This page is <a href="\/lunaria\/pt-BR\/src\/content\/docs\/guide\.md\/"[^>]*>missing 1 commit from the source content<\/a> since February 1, 2024\.<\/bdi><\/span>\s*<\/p>\s*<\/div>/s,
		);

		// This page only has the plain notice.
		assert.match(
			html('pt/custom/index.html'),
			/<p class="lunaria-notice"[^>]*><bdi lang="en"[^>]*>This page is <a [^>]*>missing 1 commit/,
		);

		assert.doesNotMatch(html('guide/index.html'), /class="lunaria-notice/);
		assert.doesNotMatch(html('pt/only-english/index.html'), /class="lunaria-notice/);
		assert.match(html('lunaria/pt-BR/src/content/docs/guide.md/index.html'), /<html/);
	});

	it("should write the notice with the site's own UI strings", async () => {
		repo.writeFileTree({
			'src/content/i18n/pt-BR.json': JSON.stringify({
				'lunaria.notice': 'Desatualizada desde {date}. [Ver o que mudou].',
			}),
		});

		await buildSite();

		assert.match(
			readFileSync(join(site, 'dist', 'pt', 'guide', 'index.html'), 'utf8'),
			/<bdi lang="pt-BR"[^>]*>Desatualizada desde 1 de fevereiro de 2024\. <a [^>]*>Ver o que mudou<\/a>\./,
		);
	});

	it('should write the date of a UI string of the default locale in its language', async () => {
		repo.writeFileTree({
			'src/content/i18n/pt-BR.json': '{}',
			'src/content/i18n/en.json': JSON.stringify({
				'lunaria.notice': 'Behind since {date}.',
			}),
		});

		await buildSite();

		assert.match(
			readFileSync(join(site, 'dist', 'pt', 'guide', 'index.html'), 'utf8'),
			/>Behind since February 1, 2024\./,
		);
	});
});
