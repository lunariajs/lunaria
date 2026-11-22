# `@lunariajs/gettext`

Gettext PO and POT dictionaries for [Lunaria](https://lunaria.dev).

## Installation

```sh
npm install @lunariajs/gettext
```

## Usage

Add the format to `dictionary.formats` in your Lunaria configuration, and track your PO files as a `dictionary`:

```js
// lunaria.config.mjs
import { defineConfig } from '@lunariajs/core/config';
import gettext from '@lunariajs/gettext';

export default defineConfig({
	// your other options go here...
	files: [
		{
			include: ['locales/en/messages.po'],
			pattern: 'locales/@lang/messages.po',
			type: 'dictionary',
		},
	],
	dictionary: {
		formats: [gettext()],
	},
});
```
