import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { type HtmlContent, html } from '../../src/index.ts';

describe('JSX', () => {
	it('should write elements, escaping their text and attributes', () => {
		assert.equal(
			String(
				<a href={'/?a=1&b="2"'} title="it's">
					{'<script>'} & more
				</a>,
			),
			'<a href="/?a=1&amp;b=&quot;2&quot;" title="it&#39;s">&lt;script&gt; &amp; more</a>',
		);
	});

	it('should write the result of `html` as it is, in text and in attributes', () => {
		const label = html`<b>${'<x>'}</b>`;

		assert.equal(
			String(
				<button type="button" aria-label={label}>
					{label}
				</button>,
			),
			'<button type="button" aria-label="<b>&lt;x&gt;</b>"><b>&lt;x&gt;</b></button>',
		);
	});

	it('should leave out attributes that are not there, and write booleans like HTML does', () => {
		assert.equal(
			String(
				<input
					type="checkbox"
					checked
					disabled={false}
					name={undefined}
					value={null}
					aria-hidden={false}
					aria-checked
					draggable={false}
				/>,
			),
			'<input type="checkbox" checked aria-hidden="false" aria-checked="true" draggable="false">',
		);
	});

	it('should take attributes and elements that are not listed', () => {
		assert.equal(
			String(
				<lunaria-tabs popovertarget="menu" data-count={2} hx-get="/more">
					<span />
				</lunaria-tabs>,
			),
			'<lunaria-tabs popovertarget="menu" data-count="2" hx-get="/more"><span></span></lunaria-tabs>',
		);
	});

	it('should not close void elements, and close every other one', () => {
		assert.equal(String(<br />), '<br>');
		assert.equal(String(<div />), '<div></div>');
		assert.equal(
			String(
				<svg viewBox="0 0 16 16" aria-hidden="true">
					<path d="M0 0" />
				</svg>,
			),
			'<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M0 0"></path></svg>',
		);
	});

	it('should not escape the text of styles and scripts', () => {
		assert.equal(
			String(<style>{'a > b { content: "&"; }'}</style>),
			'<style>a > b { content: "&"; }</style>',
		);
		assert.equal(
			String(<script type="module">{`if (a < b && c) go('x');`}</script>),
			`<script type="module">if (a < b && c) go('x');</script>`,
		);
	});

	it('should keep the text of a script or a style from ending it early', async () => {
		const message = '</script><img src=x onerror=alert(1)>';

		assert.equal(
			String(<script>{`const message = ${JSON.stringify(message)};`}</script>),
			'<script>const message = "<\\/script><img src=x onerror=alert(1)>";</script>',
		);
		assert.equal(
			String(<style>{'a::after { content: "</STYLE>"; }'}</style>),
			'<style>a::after { content: "<\\/STYLE>"; }</style>',
		);
		assert.equal(
			String(await (<style>{[Promise.resolve('a > b'), ' { color: red; }']}</style>)),
			'<style>a > b { color: red; }</style>',
		);
	});

	it('should write the items of a list as the words of an attribute', () => {
		assert.equal(
			String(<div class={['ln-row', false, 'ln-wide'] as never} data-tags={['a', null, 'b']} />),
			'<div class="ln-row ln-wide" data-tags="a b"></div>',
		);
	});

	it('should write components, fragments and lists, and leave out what is not there', () => {
		const Item = ({ name, children }: { name: string; children?: HtmlContent }) => (
			<li title={name}>{children}</li>
		);

		assert.equal(
			String(
				<>
					<ul>
						{['a', 'b'].map((name) => (
							<Item name={name}>{name.toUpperCase()}</Item>
						))}
					</ul>
					{false}
					{null}
					{undefined}
					{0}
				</>,
			),
			'<ul><li title="a">A</li><li title="b">B</li></ul>0',
		);
	});

	it('should mix with `html` both ways', () => {
		const Badge = ({ label }: { label: string }) => html`<span class="badge">${label}</span>`;

		assert.equal(
			String(
				<p>
					<Badge label="<new>" />
				</p>,
			),
			'<p><span class="badge">&lt;new&gt;</span></p>',
		);
		assert.equal(String(html`<p>${<i>{'<x>'}</i>}</p>`), '<p><i>&lt;x&gt;</i></p>');
	});

	it('should wait for async components, and only then', async () => {
		const Name = async () => <b>{await Promise.resolve('<Lunaria>')}</b>;
		const page = (
			<p>
				Hi, <Name />!
			</p>
		) as unknown;

		assert.ok(page instanceof Promise);
		assert.equal(String(await page), '<p>Hi, <b>&lt;Lunaria&gt;</b>!</p>');
		assert.ok(!(<p>Hi</p> instanceof Promise));
	});
});

describe('HTML template with promises', () => {
	it('should settle once every value has, in the order of the template', async () => {
		const later = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value)));
		const result = html`<p>${later('<a>')}, ${'b'}, ${[later(html`<i>c</i>`), 'd']}</p>`;

		assert.ok(result instanceof Promise);
		assert.equal(String(await result), '<p>&lt;a&gt;, b, <i>c</i>d</p>');
	});

	it('should stay synchronous without promises', () => {
		const result = html`<p>${'a'}${[html`<b>b</b>`]}</p>`;

		assert.ok(!(result instanceof Promise));
		assert.equal(result.value, '<p>a<b>b</b></p>');
	});
});
