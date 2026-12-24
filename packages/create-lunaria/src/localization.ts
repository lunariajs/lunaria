import type { Locale } from './types.ts';

/** Adds a parameter if any folder isn't named like its language. */
export function describeLocales(
	all: Array<{ folder: string; lang: string; label?: string }>,
	sourceFolder: string,
) {
	const source = all.find(({ folder }) => folder === sourceFolder);
	const locales = all.filter((locale) => locale !== source);
	if (!source || locales.length === 0) return undefined;

	const isNamedByLang = all.every(({ folder, lang }) => !folder || folder === lang);
	const toLocale = ({ folder, lang, label }: (typeof all)[number]): Locale => {
		// Lunaria already uses this name.
		const ownLabel = label && label !== getLanguageName(lang) ? { label } : undefined;
		if (isNamedByLang) return ownLabel ? { ...ownLabel, lang } : lang;

		return { ...ownLabel, lang, parameters: { folder } };
	};

	return {
		sourceLocale: toLocale(source),
		locales: locales.map(toLocale),
		placeholder: isNamedByLang ? '@lang' : '@folder',
	};
}

// The same names as `@lunariajs/core`.
function getLanguageName(lang: string) {
	try {
		const names = new Intl.DisplayNames([lang, 'en'], { type: 'language', fallback: 'none' });
		const name = names.of(lang);

		return name && `${name.charAt(0).toLocaleUpperCase(lang)}${name.slice(1)}`;
	} catch {
		// Invalid language tag.
		return undefined;
	}
}
