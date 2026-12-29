import { readOption } from '../../ast.ts';
import { describeLocales } from '../../localization.ts';
import type { ProjectType } from '../../types.ts';
import { addLunaria, readAstroConfig } from './config.ts';

type AstroI18n = {
	defaultLocale: string;
	locales: Array<string | { path: string; codes: [string, ...string[]] }>;
};

export const astro: ProjectType = {
	name: 'Astro',
	detect: ({ dependencies }) => 'astro' in dependencies,
	readLocalization(project) {
		const config = readAstroConfig(project);
		if (!config) return undefined;

		const i18n = readOption(project, config, config.options, 'i18n') as AstroI18n | undefined;
		if (!i18n) return undefined;

		const described = describeLocales(
			i18n.locales.map((locale) =>
				typeof locale === 'string'
					? { folder: locale, lang: locale }
					: { folder: locale.path, lang: locale.codes[0] },
			),
			i18n.defaultLocale,
		);
		if (!described) return undefined;

		const { placeholder, ...locales } = described;

		// Astro doesn't say where the localized files are.
		return {
			...locales,
			exampleFiles: [
				{
					include: [`src/content/blog/${i18n.defaultLocale}/**/*.md`],
					pattern: `src/content/blog/${placeholder}/@path`,
					type: 'universal',
				},
			],
		};
	},
	integration: {
		package: '@lunariajs/astro',
		requires: { package: 'astro', version: '7' },
		addTo(project) {
			const config = readAstroConfig(project);

			return config && addLunaria(config, '@lunariajs/astro', config.options, 'integrations');
		},
		instructions: `import lunaria from '@lunariajs/astro';

export default defineConfig({
  integrations: [lunaria()],
});`,
	},
};
