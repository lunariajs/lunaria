import type { readTexts } from './i18n/index.ts';
import type { LunariaAstroOptions } from './index.ts';

export type Pages = Record<
	string,
	| { status: 'outdated'; since: string; commits: number; href: string | undefined }
	| { status: 'uncommitted' }
>;

/** Returns `undefined` if the page is up to date. */
export function createNotice(
	{
		pages,
		notice,
		sourceLang,
		texts,
	}: {
		pages: Pages;
		notice?: LunariaAstroOptions['notice'];
		sourceLang: string;
		texts: ReturnType<typeof readTexts>;
	},
	filePath: string,
	lang: string,
) {
	const page = pages[filePath];
	if (!page) return undefined;

	if (page.status === 'uncommitted') {
		// Only shown in the dev server.
		return {
			lang: 'en',
			parts: [
				{
					text: 'This file is not committed yet, so Lunaria leaves it out of the status until it is.',
					href: undefined,
				},
			],
		};
	}

	const { text, textLang } = findText(texts, lang, sourceLang, notice);
	const languageTag = toLanguageTag(textLang);
	const form =
		typeof text === 'string'
			? text
			: (text[new Intl.PluralRules(languageTag).select(page.commits)] ?? text.other);

	// UTC gives the same date on every machine.
	const date = new Date(page.since).toLocaleDateString(languageTag, {
		dateStyle: 'long',
		timeZone: 'UTC',
	});

	// The text in square brackets is the link.
	const parts = form
		.replaceAll('{date}', date)
		.replaceAll('{commits}', page.commits.toLocaleString(languageTag))
		.split(/\[(.+?)\]/)
		.map((part, index) => ({ text: part, href: index === 1 ? page.href : undefined }));

	return { lang: languageTag, parts };
}

function findText(
	texts: ReturnType<typeof readTexts>,
	lang: string,
	sourceLang: string,
	notice: LunariaAstroOptions['notice'],
) {
	if (typeof notice === 'string') return { text: notice, textLang: sourceLang };
	if (notice?.[lang]) return { text: notice[lang], textLang: lang };
	if (texts[lang]) return { text: texts[lang].notice, textLang: lang };
	if (notice?.[sourceLang]) return { text: notice[sourceLang], textLang: sourceLang };

	return { text: texts.en.notice, textLang: 'en' };
}

/** Locales aren't always valid language tags, e.g. `pt_BR`. */
function toLanguageTag(lang: string) {
	try {
		return new Intl.Locale(lang.replaceAll('_', '-')).toString();
	} catch {
		return 'en';
	}
}
