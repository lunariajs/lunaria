import { existsSync, readFileSync } from 'node:fs';
import en from './en.json' with { type: 'json' };

export type Texts = typeof en;

/** A text a language lacks comes from its base language, like `pt` for `pt-BR`, then English. */
export function readTexts(lang: string): Texts {
	const files = [lang.split('-')[0], lang]
		.map((name) => new URL(`./${name}.json`, import.meta.url))
		.filter((file) => existsSync(file));

	return Object.assign({}, en, ...files.map((file) => JSON.parse(readFileSync(file, 'utf8'))));
}
