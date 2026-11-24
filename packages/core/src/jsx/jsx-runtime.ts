import { type HtmlContent, html, RawHtml, render } from '../dashboard/html.ts';
import type { IntrinsicElements as Elements } from './elements.ts';

export declare namespace JSX {
	/**
	 * With an async component inside, it's a promise of this, which TypeScript can't express.
	 * Everything that takes content awaits it.
	 */
	type Element = RawHtml;
	type ElementType = string | ((props: never) => HtmlContent);
	interface ElementChildrenAttribute {
		children: unknown;
	}
	/** `key` is accepted and ignored. */
	interface IntrinsicAttributes {
		key?: string | number | bigint | null | undefined;
	}
	type IntrinsicElements = Elements;
}

export function jsx(
	type: string | ((props: Record<string, unknown>) => unknown),
	props: Record<string, unknown>,
): JSX.Element {
	if (typeof type === 'function') return html`${type(props)}`;

	let result = `<${type}`;
	let parts: (string | Promise<string>)[] | undefined;

	for (const name in props) {
		if (name === 'children') continue;

		// These treat a missing value differently from "false", so booleans are written as text.
		const value =
			typeof props[name] === 'boolean' &&
			/^(?:aria-|contenteditable$|draggable$|spellcheck$)/.test(name)
				? String(props[name])
				: props[name];
		if (value === true) result += ` ${name}`;
		else if (value !== false && value !== null && value !== undefined) {
			const rendered = render(
				Array.isArray(value)
					? value
							.filter((item) => item !== false && item !== null && item !== undefined)
							.flatMap((item, index) => (index === 0 ? [item] : [' ', item]))
					: value,
			);

			result += ` ${name}="`;
			if (typeof rendered === 'string') result += rendered;
			else {
				parts ??= [];
				parts.push(result, rendered);
				result = '';
			}

			result += '"';
		}
	}

	result += '>';

	// Void elements have no content or closing tag.
	if (!/^(?:area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/.test(type)) {
		const rendered =
			type === 'style' || type === 'script' ? rawText(props.children) : render(props.children);

		if (typeof rendered === 'string') result += rendered;
		else {
			parts ??= [];
			parts.push(result, rendered);
			result = '';
		}

		result += `</${type}>`;
	}

	return parts
		? (Promise.all([...parts, result]).then(
				(done) => new RawHtml(done.join('')),
			) as unknown as JSX.Element)
		: new RawHtml(result);
}

export { jsx as jsxs };

export function Fragment({ children }: { children?: unknown }): JSX.Element {
	return html`${children}`;
}

/**
 * Style and script text isn't escaped, but `</script` becomes `<\/script`, which means the same in
 * CSS and JS.
 */
function rawText(value: unknown): string | Promise<string> {
	if (value === null || value === undefined || value === false) return '';

	if (Array.isArray(value)) {
		const texts = value.map(rawText);

		return texts.every((text) => typeof text === 'string')
			? texts.join('')
			: Promise.all(texts).then((done) => done.join(''));
	}

	if (typeof (value as Partial<PromiseLike<unknown>> | undefined)?.then === 'function') {
		return Promise.resolve(value).then(rawText);
	}

	return String(value).replace(/<\/(?=script|style)/gi, '<\\/');
}
