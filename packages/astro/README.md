# `@lunariajs/astro`

Astro integration for [Lunaria](https://lunaria.dev), adding the localization dashboard to your site and a notice to place on your pages, warning readers of outdated pages.

## Installation

```sh
npm install @lunariajs/core @lunariajs/astro
```

## Usage

Add the integration to Astro:

```js
// astro.config.mjs
import lunaria from '@lunariajs/astro';
import { defineConfig } from 'astro/config';

export default defineConfig({
	i18n: {
		defaultLocale: 'en',
		locales: ['en', 'ja'],
	},
	integrations: [lunaria()],
});
```

And add your locales and the files to track to your Lunaria configuration:

```js
// lunaria.config.mjs
import { defineConfig } from '@lunariajs/core/config';

export default defineConfig({
	repository: { name: 'me/my-site' },
	sourceLocale: { label: 'English', lang: 'en' },
	locales: [{ label: '日本語', lang: 'ja' }],
	files: [
		{
			include: ['src/content/blog/en/**/*.md'],
			pattern: 'src/content/blog/@lang/@path',
			type: 'universal',
		},
	],
});
```
