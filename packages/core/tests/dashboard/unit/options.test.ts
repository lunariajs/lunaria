import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { DashboardOptionsSchema } from '../../../src/dashboard/schema.ts';

describe('Dashboard options', () => {
	it('should apply the defaults', () => {
		assert.deepEqual(DashboardOptionsSchema.parse({}), {
			basesToHide: [],
			favicon: [],
			customCss: [],
			badge: true,
			layout: 'multi-page',
			placeholders: /\{\{[^{}]+\}\}|\{[^{}]+\}/,
			ui: { lang: 'en', dir: 'ltr' },
			slots: {},
			overrides: {},
		});
	});

	it('should only take the slots and overrides it knows, each as a function', () => {
		const component = () => 'Content';

		assert.deepEqual(
			DashboardOptionsSchema.parse({
				slots: { banner: component },
				overrides: { footer: component },
			}).slots,
			{ banner: component },
		);

		for (const options of [
			{ slots: { banner: '<p>Content</p>' } },
			// Misspelled names shouldn't be ignored.
			{ slots: { afterTitel: component } },
			{ overrides: { footer: '<footer></footer>' } },
			{ overrides: { sidebar: component } },
		]) {
			assert.throws(() => DashboardOptionsSchema.parse(options), JSON.stringify(options));
		}
	});

	it('should only accept a known layout', () => {
		assert.equal(DashboardOptionsSchema.parse({ layout: 'one-page' }).layout, 'one-page');
		assert.throws(() => DashboardOptionsSchema.parse({ layout: 'two-pages' }));
	});

	it('should only accept a regular expression to find placeholders', () => {
		assert.doesNotThrow(() => DashboardOptionsSchema.parse({ placeholders: /%s/ }));
		assert.throws(() => DashboardOptionsSchema.parse({ placeholders: '%s' }));
	});

	it('should reject a relative site', () => {
		assert.throws(() => DashboardOptionsSchema.parse({ site: '/docs' }));
	});

	it('should take a favicon, or more than one', () => {
		const parse = (favicon: string | string[]) => DashboardOptionsSchema.parse({ favicon }).favicon;

		assert.deepEqual(parse('./favicon.svg'), ['./favicon.svg']);
		assert.deepEqual(parse(['https://example.com/favicon.ico', './favicon.svg']), [
			'https://example.com/favicon.ico',
			'./favicon.svg',
		]);
	});

	it('should only take the strings the dashboard has', () => {
		const ui = { 'theme.label': 'Tema', 'source.linesChanged': { one: 'x', other: 'y' } };

		assert.deepEqual(DashboardOptionsSchema.parse({ ui }).ui, { ...ui, lang: 'en', dir: 'ltr' });

		// The second key is from v0.3, and the third is in every object.
		for (const key of ['theme.lable', 'statusByLocale.heading', 'constructor']) {
			assert.throws(() => DashboardOptionsSchema.parse({ ui: { [key]: 'x' } }), key);
		}
	});

	it('should name the option of an invalid language', () => {
		assert.equal(DashboardOptionsSchema.parse({ ui: { lang: 'pt-BR' } }).ui.lang, 'pt-BR');
		assert.throws(() => DashboardOptionsSchema.parse({ ui: { lang: 'pt_BR' } }), /`ui\.lang`/);
	});

	it('should keep the title of a logo unless it replaces it', () => {
		const { logo } = DashboardOptionsSchema.parse({ logo: { src: './logo.svg' } });

		assert.deepEqual(logo, { src: './logo.svg', replacesTitle: false });
	});

	it('should take one logo, or one for the light theme and one for the dark', () => {
		assert.deepEqual(
			DashboardOptionsSchema.parse({ logo: { light: './light.svg', dark: './dark.svg' } }).logo,
			{ light: './light.svg', dark: './dark.svg', replacesTitle: false },
		);

		for (const logo of [
			{},
			{ alt: 'Luna' },
			{ light: './light.svg' },
			{ dark: './dark.svg' },
			{ src: './logo.svg', dark: './dark.svg' },
		]) {
			assert.throws(
				() => DashboardOptionsSchema.parse({ logo }),
				/`src`.*`light`.*`dark`/,
				JSON.stringify(logo),
			);
		}
	});
});
