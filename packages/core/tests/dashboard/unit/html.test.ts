import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { html } from '../../../src/dashboard/html.ts';

describe('HTML template', () => {
	it('should escape interpolated text', () => {
		assert.equal(
			String(html`<p>${'<script>alert(1)</script> & "x"'}</p>`),
			'<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;</p>',
		);
		assert.equal(String(html`<a title='${"it's"}'>`), "<a title='it&#39;s'>");
	});

	it('should insert raw html and join arrays', () => {
		assert.equal(
			String(html`<ul>${['a', 'b'].map((x) => html`<li>${x}</li>`)}</ul>`),
			'<ul><li>a</li><li>b</li></ul>',
		);
		assert.equal(String(html`<p>${['<b>', html`<i>x</i>`]}</p>`), '<p>&lt;b&gt;<i>x</i></p>');
	});

	it('should take the result of another copy of itself for what it is', async () => {
		// A project can end up with two copies of the package, each with an `html` of its own.
		const copy: typeof import('../../../src/dashboard/html.ts') = await import(
			new URL('../../../src/dashboard/html.ts?copy', import.meta.url).href
		);

		assert.notEqual(copy.html, html);
		assert.equal(String(html`<p>${copy.html`<b>${'<x>'}</b>`}</p>`), '<p><b>&lt;x&gt;</b></p>');
	});

	it('should print numbers and leave out what is not there', () => {
		assert.equal(String(html`<p>${3}${null}${undefined}${false}${0}</p>`), '<p>30</p>');
	});
});
