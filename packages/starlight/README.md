# `@lunariajs/starlight`

Starlight plugin for [Lunaria](https://lunaria.dev), adding the localization dashboard to your site and a notice below the title of your pages, warning readers of outdated pages.

## Installation

```sh
npm install @lunariajs/core @lunariajs/starlight
```

## Usage

Add the plugin to Starlight:

```js
// astro.config.mjs
import starlight from '@astrojs/starlight';
import lunaria from '@lunariajs/starlight';
import { defineConfig } from 'astro/config';

export default defineConfig({
	integrations: [
		starlight({
			title: 'My Docs',
			locales: {
				root: { label: 'English', lang: 'en' },
				ja: { label: '日本語' },
			},
			plugins: [lunaria()],
		}),
	],
});
```

And add your locales and the files to track to your Lunaria configuration:

```js
// lunaria.config.mjs
import { defineConfig } from '@lunariajs/core/config';

export default defineConfig({
	repository: { name: 'me/my-docs' },
	sourceLocale: { label: 'English', lang: 'en' },
	locales: [{ label: '日本語', lang: 'ja' }],
	files: [
		{
			include: ['src/content/docs/**/*.{md,mdx}'],
			exclude: ['src/content/docs/ja/**'],
			pattern: {
				source: 'src/content/docs/@path',
				locales: 'src/content/docs/@lang/@path',
			},
			type: 'universal',
		},
	],
});
```
