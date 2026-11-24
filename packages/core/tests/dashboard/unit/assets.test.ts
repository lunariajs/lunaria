import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { Icon, sprite } from '../../../src/dashboard/components/icons.tsx';

describe('Stylesheet', () => {
	const css = readFileSync(new URL('../../../assets/dashboard.css', import.meta.url), 'utf8');
	const blockOf = (selector: string) => {
		const start = css.indexOf(`${selector} {`);
		assert.notEqual(start, -1, `Expected a \`${selector}\` rule.`);

		return css.slice(start, css.indexOf('}', start));
	};

	const tokens = [
		'--ln-font-body',
		'--ln-font-mono',
		'--ln-content-width',
		'--ln-radius',
		'--ln-radius-sm',
		'--ln-ease',
		'--ln-color-bg',
		'--ln-color-bg-subtle',
		'--ln-color-surface',
		'--ln-color-surface-2',
		'--ln-color-border',
		'--ln-color-border-strong',
		'--ln-color-border-input',
		'--ln-color-text',
		'--ln-color-text-muted',
		'--ln-color-text-subtle',
		'--ln-color-accent',
		'--ln-color-accent-low',
		'--ln-color-accent-high',
		'--ln-color-on-accent',
		'--ln-color-info',
		'--ln-color-info-low',
		'--ln-color-up-to-date',
		'--ln-color-up-to-date-low',
		'--ln-color-on-up-to-date',
		'--ln-color-outdated',
		'--ln-color-outdated-low',
		'--ln-color-outdated-mark',
		'--ln-color-missing',
		'--ln-color-missing-low',
		'--ln-color-missing-mark',
		'--ln-color-danger',
		'--ln-color-diff-add',
		'--ln-color-diff-add-strong',
		'--ln-color-diff-add-text',
		'--ln-color-diff-del',
		'--ln-color-diff-del-strong',
		'--ln-color-diff-del-text',
	];

	it('should ship every token named in the design system', () => {
		assert.equal(tokens.length, 38);

		for (const token of tokens) {
			assert.ok(blockOf(':where(:root)').includes(`${token}:`), `${token} in :root`);
		}

		// Each page's script sets `data-theme`, so the dark values are written once, with no
		// `prefers-color-scheme` query.
		for (const token of tokens.filter((token) => token.startsWith('--ln-color-'))) {
			assert.ok(blockOf(':where([data-theme="dark"])').includes(`${token}:`), token);
		}

		assert.ok(!css.includes('prefers-color-scheme'));
	});

	it('should only show the logo of the theme in use', () => {
		assert.ok(blockOf('.ln-brand .ln-logo-dark').includes('display: none;'));

		assert.ok(
			blockOf(':where([data-theme="dark"]) .ln-brand .ln-logo-light').includes('display: none;'),
		);
		assert.ok(
			blockOf(':where([data-theme="dark"]) .ln-brand .ln-logo-dark').includes('display: block;'),
		);
	});

	it('should keep the progress bar of locale and dictionary pages short', () => {
		assert.ok(blockOf('.ln-bar-lg').includes('max-width: 320px;'));
	});

	it('should draw the letters of the badge, so it needs no font', () => {
		const badge = readFileSync(new URL('../../../assets/badge.svg', import.meta.url), 'utf8');

		assert.ok(badge.includes('<title>Made with Lunaria</title>'));
		assert.ok(!badge.includes('<text'));
		assert.ok(!css.includes('Rubik'));
	});

	it('should line up the last updates at the end of their column', () => {
		assert.ok(blockOf('.ln-lt-end').includes('justify-content: flex-end;'));
		assert.ok(blockOf('.ln-lt-col.ln-lt-end').includes('align-items: flex-end;'));
		assert.ok(blockOf('.ln-ft-end').includes('justify-content: flex-end;'));
	});

	it('should line up the status of a file with its name on narrow screens', () => {
		assert.ok(blockOf('	.ln-ft-c.ln-ft-file').includes('justify-content: center;'));
		// With the details below the name, the icon stays on the line of the name.
		assert.ok(
			blockOf('[role="row"]:has(.ln-ft-inline) > .ln-ft-c.ln-ic').includes(
				'align-items: flex-start;',
			),
		);
	});

	it('should only lay out the keys in view, since a dictionary can have thousands', () => {
		for (const selector of ['.ln-mx > [data-key-of]', '.ln-kt > [data-path]']) {
			// Only a row with a box of its own can be skipped, so it has the columns of the table.
			const row = blockOf(selector);
			assert.ok(row.includes('display: grid;'));
			assert.ok(row.includes('grid-column: 1 / -1;'));
			assert.ok(row.includes('grid-template-columns: inherit;'));
			assert.ok(row.includes('content-visibility: auto;'));
		}

		// Such a row clips what is drawn outside it, like the focus ring of a link.
		assert.ok(blockOf('.ln-mx-kc > .ln-cell-link').includes('outline-offset: 0;'));
	});

	it('should show the filters and the action bar with the page, but not without scripts', () => {
		assert.ok(
			blockOf(':root:not([data-theme]) :is(.ln-menu, .ln-toolbar, .ln-actionbar)').includes(
				'display: none;',
			),
		);
	});

	it('should show the action bar after the keys, which it comes before in the page', () => {
		assert.ok(blockOf('\n.ln-actionbar').includes('order: 1;'));
	});

	it('should wrap a key longer than its column, so it does not cover the statuses', () => {
		assert.ok(blockOf('.ln-mx-key').includes('overflow-wrap: anywhere;'));
		assert.ok(!blockOf('.ln-mx-key').includes('flex: none;'));
	});

	it('should number the lines of the source, skipping the removed ones', () => {
		assert.ok(blockOf('.ln-src').includes('counter-reset: ln-line;'));
		assert.ok(blockOf('.ln-src > div::before').includes('counter-increment: ln-line;'));
		assert.ok(blockOf('.ln-src > div::before').includes('content: counter(ln-line);'));
		assert.ok(blockOf('.ln-src > .ln-del::before').includes('counter-increment: none;'));
		assert.ok(blockOf('.ln-src > div').includes('unicode-bidi: plaintext;'));
	});

	it('should edit a text of a dictionary in the direction of its language', () => {
		// `plaintext` goes by the first letter instead, which can be the one of a placeholder.
		assert.ok(!blockOf('.ln-field').includes('unicode-bidi'));
	});

	it('should declare color-scheme light', () => {
		assert.ok(blockOf(':where(:root)').includes('color-scheme: light;'));
		assert.ok(blockOf(':where([data-theme="dark"])').includes('color-scheme: dark;'));
	});

	it('should only declare tokens on the root', () => {
		assert.ok(!css.includes(':where(.ln) {'));
		assert.ok(!css.includes('.ln.dark'));
		assert.ok(!css.includes('accent-violet'));
	});
});

describe('Icons', () => {
	it('should define every icon in the sprite that the pages share', () => {
		const file = sprite();

		assert.ok(file.startsWith('<svg xmlns="http://www.w3.org/2000/svg">'));

		for (const id of ['github', 'sort', 'sort-asc', 'theme-dark', 'status-up-to-date', 'warning']) {
			assert.ok(file.includes(`<symbol id="ln-icon-${id}" viewBox="0 0 16 16"`), id);
		}

		// The styles of a page don't reach into the sprite, which is another file, but its variables do.
		assert.doesNotMatch(file, /class="/);
		assert.ok(file.includes('style="stroke: var(--ln-color-on-up-to-date)"'));
	});

	it('should hide an icon from assistive technology unless it has a label', () => {
		assert.equal(
			String(Icon({ name: 'sort', class: 'ln-i-sm' })),
			'<svg class="ln-i-sm" width="16" height="16" aria-hidden="true"><use href="#ln-icon-sort"></use></svg>',
		);
		assert.equal(
			String(Icon({ name: 'github', label: 'Repository on "GitHub"' })),
			'<svg width="16" height="16" role="img" aria-label="Repository on &quot;GitHub&quot;"><use href="#ln-icon-github"></use></svg>',
		);
	});

	it('should size an icon that no class sizes', () => {
		assert.ok(
			String(Icon({ name: 'chevron', class: 'ln-menu-chevron', size: 12 })).startsWith(
				'<svg class="ln-menu-chevron" width="12" height="12" ',
			),
		);
	});
});
