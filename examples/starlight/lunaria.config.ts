import { defineConfig } from '@lunariajs/core/config';

export default defineConfig({
	repository: {
		name: 'lunariajs/lunaria',
		rootDir: 'examples/starlight',
	},
	sourceLocale: { label: 'English', lang: 'en', parameters: { folder: '' } },
	locales: [{ label: 'Português', lang: 'pt-BR', parameters: { folder: 'pt' } }],
	files: [
		{
			include: ['src/content/docs/**/*.{md,mdx}'],
			exclude: ['src/content/docs/pt/**'],
			pattern: {
				source: 'src/content/docs/@path',
				locales: 'src/content/docs/@folder/@path',
			},
			type: 'universal',
		},
		{
			include: ['src/content/i18n/en.yml'],
			pattern: 'src/content/i18n/@lang.yml',
			type: 'dictionary',
		},
	],
	dashboard: {
		title: 'Starlight Example Localization Status',
		basesToHide: ['src/content/docs/', 'src/content/i18n/'],
	},
	tracking: {
		localizableProperty: 'i18nReady',
		ignoredKeywords: [
			'lunaria-ignore',
			'typo',
			'en-only',
			'broken link',
			'i18nReady',
			'i18nIgnore',
		],
	},
});
