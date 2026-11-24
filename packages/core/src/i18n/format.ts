import { html, RawHtml } from '../dashboard/html.ts';
import type { DashboardOptions } from '../dashboard/types.ts';
import { readTexts, type Texts } from './index.ts';

// Formatters are slow to build for each of thousands of pages.
const translators = new WeakMap<DashboardOptions['ui'], ReturnType<typeof makeTranslator>>();

export function createTranslator(ui: DashboardOptions['ui']) {
	const translator = translators.get(ui) ?? makeTranslator(ui);

	translators.set(ui, translator);
	return translator;
}

function makeTranslator(ui: DashboardOptions['ui']) {
	const texts = readTexts(ui.lang);
	const pluralRules = new Intl.PluralRules(ui.lang);
	const numberFormat = new Intl.NumberFormat(ui.lang);
	// In UTC, so that every machine prints the same day.
	const dateFormat = new Intl.DateTimeFormat(ui.lang, {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC',
	});

	const textParts = new Map<string, string[]>();

	return {
		t(key: keyof Texts, values: Record<string, unknown> = {}) {
			const forms: string | Record<string, string> = ui[key] ?? texts[key];
			const text =
				typeof forms === 'string'
					? forms
					: (forms[pluralRules.select(Number(values.count))] ?? forms.other ?? '');

			// Every second part is the name of a value.
			const parts =
				textParts.get(text) ??
				text
					.split(/\{(\w+)\}/)
					.map((part, index) => (index % 2 === 1 ? part : String(html`${part}`)));
			textParts.set(text, parts);

			return new RawHtml(
				parts
					.map((part, index) => {
						if (index % 2 === 0) return part;

						const value = values[part];
						return html`${typeof value === 'number' ? numberFormat.format(value) : value}`;
					})
					.join(''),
			);
		},
		date: (value: Date) => dateFormat.format(value),
		number: (value: number) => numberFormat.format(value),
		/** For a script to fill in. */
		forms: (key: keyof Texts) => JSON.stringify(ui[key] ?? texts[key]),
	};
}
