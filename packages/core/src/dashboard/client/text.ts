// Created on first use, since tests import this without a page.
let formats: { plural: Intl.PluralRules; number: Intl.NumberFormat } | undefined;

export function formatText(forms: string | undefined, values: Record<string, number>) {
	formats ??= {
		plural: new Intl.PluralRules(document.documentElement.lang),
		number: new Intl.NumberFormat(document.documentElement.lang),
	};

	const { plural, number } = formats;
	const text: string | Record<string, string> = JSON.parse(forms ?? '""');
	const form =
		typeof text === 'string'
			? text
			: (text[plural.select(Number(values.count))] ?? text.other ?? '');

	return form.replace(/\{(\w+)\}/g, (_, name: string) => {
		const value = values[name];
		return value === undefined ? '' : number.format(value);
	});
}
