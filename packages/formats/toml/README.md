# `@lunariajs/toml`

TOML dictionaries for [Lunaria](https://lunaria.dev), with their strings as texts and tables as groups of them.

## Installation

```sh
npm install @lunariajs/toml
```

## Usage

Add the format to `dictionary.formats` in your Lunaria configuration, and track your TOML files as a `dictionary`:

```js
// lunaria.config.mjs
import { defineConfig } from '@lunariajs/core/config';
import toml from '@lunariajs/toml';

export default defineConfig({
	// your other options go here...
	files: [
		{
			include: ['locales/en.toml'],
			pattern: 'locales/@lang.toml',
			type: 'dictionary',
		},
	],
	dictionary: {
		formats: [toml()],
	},
});
```
