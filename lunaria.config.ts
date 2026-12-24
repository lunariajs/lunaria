import { defineConfig } from '@lunariajs/core/config';

export default defineConfig({
	repository: {
		name: 'lunariajs/lunaria',
	},
	sourceLocale: 'en',
	locales: [
		'ar',
		'de',
		'es',
		'fr',
		'hi',
		'it',
		'ja',
		'ko',
		'pt-BR',
		'ru',
		{ label: '简体中文', lang: 'zh-CN' },
		{ label: '正體中文', lang: 'zh-TW' },
	],
	files: [
		{
			include: ['packages/*/src/i18n/en.json'],
			pattern: 'packages/:package/src/i18n/@lang.json',
			type: 'dictionary',
		},
	],
	dashboard: {
		title: 'Lunaria',
		description: "The localization status of Lunaria's own texts.",
		favicon: './assets/favicon.svg',
		logo: {
			light: './assets/logo-light.svg',
			dark: './assets/logo-dark.svg',
			replacesTitle: true,
		},
		customCss: ['./assets/styles.css'],
		basesToHide: ['packages/', 'src/i18n/'],
	},
});
