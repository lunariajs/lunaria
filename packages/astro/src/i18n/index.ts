import { existsSync, readFileSync } from 'node:fs';
import en from './en.json' with { type: 'json' };

export interface Texts {
	notice: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
}

/** Returns the texts for English and the given languages. */
export function readTexts(langs: string[]) {
	const texts: Record<string, Texts> & { en: Texts } = { en };

	for (const lang of langs) {
		// Missing texts use the base language, e.g. `pt` for `pt-BR`, and then English.
		const files = [lang.split('-')[0], lang]
			.map((name) => new URL(`./${name}.json`, import.meta.url))
			.filter((file) => existsSync(file));

		if (files.length > 0) {
			texts[lang] = Object.assign(
				{},
				en,
				...files.map((file) => JSON.parse(readFileSync(file, 'utf8'))),
			);
		}
	}

	return texts;
}
