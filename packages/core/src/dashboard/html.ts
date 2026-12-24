export type HtmlContent =
	| RawHtml
	| string
	| number
	| bigint
	| false
	| null
	| undefined
	| PromiseLike<HtmlContent>
	| readonly HtmlContent[];

// Nested lists aren't checked, since recursive types would never resolve.
type Awaits<Value> = 0 extends 1 & Value
	? false
	: Value extends PromiseLike<unknown>
		? true
		: Value extends readonly (infer Item)[]
			? Item extends PromiseLike<unknown>
				? true
				: false
			: false;

// A project can have two copies of this package.
const mark = Symbol.for('lunaria.html');

export class RawHtml {
	[mark] = true;
	value: string;

	constructor(value: string) {
		this.value = value;
	}

	toString() {
		return this.value;
	}
}

/** Creates HTML from a template and escapes its values. */
export function html<const Values extends unknown[]>(
	strings: readonly string[],
	...values: Values
): true extends Awaits<Values[number]> ? Promise<RawHtml> : RawHtml;
export function html(strings: readonly string[], ...values: unknown[]) {
	let result = strings[0] ?? '';
	let parts: (string | Promise<string>)[] | undefined;

	for (let index = 0; index < values.length; index++) {
		const rendered = render(values[index]);

		if (typeof rendered === 'string') result += rendered;
		else {
			parts ??= [];
			parts.push(result, rendered);
			result = '';
		}

		result += strings[index + 1];
	}

	return parts
		? Promise.all([...parts, result]).then((done) => new RawHtml(done.join('')))
		: new RawHtml(result);
}

/** Avoids extra arrays, since pages have thousands of values. */
export function render(value: unknown): string | Promise<string> {
	if (value === null || value === undefined || value === false) return '';

	if (typeof value === 'object') {
		if (mark in value) return (value as RawHtml).value;

		if (Array.isArray(value)) {
			let result = '';

			for (let index = 0; index < value.length; index++) {
				const rendered = render(value[index]);

				if (typeof rendered !== 'string') {
					return Promise.all([rendered, ...value.slice(index + 1).map(render)]).then(
						(done) => result + done.join(''),
					);
				}

				result += rendered;
			}

			return result;
		}

		if (isPromiseLike(value)) return Promise.resolve(value).then(render);
	}

	const text = String(value);

	return /[&<>"']/.test(text)
		? text
				.replaceAll('&', '&amp;')
				.replaceAll('<', '&lt;')
				.replaceAll('>', '&gt;')
				.replaceAll('"', '&quot;')
				.replaceAll("'", '&#39;')
		: text;
}

export function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
	return (
		typeof value === 'object' &&
		value !== null &&
		'then' in value &&
		typeof value.then === 'function'
	);
}
