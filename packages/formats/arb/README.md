# `@lunariajs/arb`

Flutter ARB dictionaries for [Lunaria](https://lunaria.dev).

## Installation

```sh
npm install @lunariajs/arb
```

## Usage

Add the format to `dictionary.formats` in your Lunaria configuration, and track your ARB files as a `dictionary`:

```js
// lunaria.config.mjs
import { defineConfig } from '@lunariajs/core/config';
import arb from '@lunariajs/arb';

export default defineConfig({
	// your other options go here...
	files: [
		{
			include: ['lib/l10n/app_en.arb'],
			pattern: 'lib/l10n/app_@lang.arb',
			type: 'dictionary',
		},
	],
	dictionary: {
		formats: [arb()],
	},
});
```

Keys that start with `@`, like `@@locale` and `@title`, are metadata, not texts.

The dashboard keeps the metadata of a file when it writes its texts. A new file gets `@@locale` from its locale, written like `pt_BR`, and no other metadata, which stays in the template.
