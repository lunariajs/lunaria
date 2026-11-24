import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { recentChanges, summarizeLocales } from '../../../src/dashboard/data/pages.ts';
import { collapsePath, filePagePath, patternName } from '../../../src/dashboard/data/paths.ts';
import { getCollapsedPath } from '../../../src/dashboard/index.ts';
import { DashboardOptionsSchema } from '../../../src/dashboard/schema.ts';
import { makeConfig, makeEntry } from '../fixtures.ts';

describe('Dashboard data', () => {
	it('should count statuses per locale', () => {
		const locales = summarizeLocales(makeConfig(), [
			makeEntry({
				path: 'src/content/en/a.mdx',
				localizations: { es: 'up-to-date', ja: 'missing' },
			}),
			makeEntry({ path: 'src/content/en/b.mdx', localizations: { es: 'outdated', ja: 'missing' } }),
			makeEntry({ path: 'src/content/en/c.mdx', localizations: { es: 'missing', ja: 'missing' } }),
		]);

		assert.deepEqual(
			locales.map(({ lang, label, counts }) => [lang, label, counts]),
			[
				['es', 'Spanish', { upToDate: 1, outdated: 1, missing: 1, total: 3 }],
				['ja', 'Japanese', { upToDate: 0, outdated: 0, missing: 3, total: 3 }],
			],
		);
	});

	it('should take the last update from the newest localization commit', () => {
		const locales = summarizeLocales(makeConfig(), [
			makeEntry({
				path: 'src/content/en/a.mdx',
				localizations: { es: { status: 'up-to-date', date: '2026-03-01' }, ja: 'missing' },
			}),
			makeEntry({
				path: 'src/content/en/b.mdx',
				localizations: { es: { status: 'outdated', date: '2026-05-01' }, ja: 'missing' },
			}),
		]);

		assert.equal(locales[0]?.lastUpdated?.toISOString(), '2026-05-01T00:00:00.000Z');
		assert.equal(locales[1]?.lastUpdated, undefined);
	});

	it('should leave ignored commits out of the last update', () => {
		const entry = makeEntry({
			path: 'src/content/en/a.mdx',
			localizations: { es: { status: 'up-to-date', date: '2026-03-01' }, ja: 'missing' },
		});
		const [localization] = entry.localizations;

		assert.ok(localization && localization.status !== 'missing');
		localization.git.latestCommit = {
			...localization.git.latestCommit,
			date: new Date('2026-06-01T00:00:00Z'),
		};

		assert.equal(
			summarizeLocales(makeConfig(), [entry])[0]?.lastUpdated?.toISOString(),
			'2026-03-01T00:00:00.000Z',
		);
	});

	it('should link each locale from the root and read its direction', () => {
		const locales = summarizeLocales(
			makeConfig({
				locales: [
					{ label: 'Simplified Chinese', lang: 'zh-CN' },
					{ label: 'العربية', lang: 'ar' },
					{ label: 'עברית', lang: 'he' },
					// Not a valid language tag, because of its underscore.
					{ label: 'فارسی', lang: 'fa_IR' },
					{ label: 'مصرى', lang: 'arz' },
					// Some languages have more than one script.
					{ label: 'پنجابی', lang: 'pa_PK' },
					{ label: 'Arabizi', lang: 'ar-Latn' },
				],
			}),
			[],
		);

		assert.deepEqual(
			locales.map(({ href, dir }) => [href, dir]),
			[
				['zh-CN/', 'ltr'],
				['ar/', 'rtl'],
				['he/', 'rtl'],
				['fa_IR/', 'rtl'],
				['arz/', 'rtl'],
				['pa_PK/', 'rtl'],
				['ar-Latn/', 'ltr'],
			],
		);
	});

	it('should collapse hidden bases', () => {
		assert.equal(
			collapsePath('src/content/docs/en/guides/i18n.mdx', ['src/content/docs/en/']),
			'guides/i18n.mdx',
		);
		assert.equal(collapsePath('src/i18n/en.json', ['src/content/docs/en/']), 'src/i18n/en.json');
		assert.equal(
			collapsePath('packages/core/src/i18n/en.json', ['packages/', 'src/i18n/']),
			'core/en.json',
		);
	});

	it('should collapse a path with the options of a dashboard, for `@lunariajs/core/dashboard`', () => {
		const dashboard = DashboardOptionsSchema.parse({ basesToHide: ['src/content/docs/en/'] });

		assert.equal(
			getCollapsedPath(dashboard, 'src/content/docs/en/guides/i18n.mdx'),
			'guides/i18n.mdx',
		);
		// Without a dashboard, no base is hidden.
		assert.equal(getCollapsedPath(false, 'src/content/docs/en/a.mdx'), 'src/content/docs/en/a.mdx');
	});

	it('should give each file of a locale a page of its own', () => {
		assert.equal(filePagePath('ja', 'src/i18n/en.json'), 'ja/src/i18n/en.json/index.html');
		// This file's page would replace its locale's.
		assert.equal(filePagePath('ja', 'index.html'), 'ja/index.html-file/index.html');
		assert.equal(filePagePath('ja', 'docs/index.html'), 'ja/docs/index.html/index.html');
		// This file's page would be outside the dashboard.
		assert.equal(filePagePath('ja', '../../ui/en.json'), 'ja/_/_/ui/en.json/index.html');
	});

	it('should name a file that every locale has by where its paths differ', () => {
		assert.equal(
			patternName('src/i18n/en.json', ['src/i18n/ja.json', 'src/i18n/pt-BR.json']),
			'src/i18n/{lang}.json',
		);
		assert.equal(
			patternName('ui/en/nav.yml', ['ui/ar/nav.yml', 'ui/de/nav.yml']),
			'ui/{lang}/nav.yml',
		);
		// Locales that start or end alike are still replaced whole.
		assert.equal(patternName('ui/en.json', ['ui/es.json']), 'ui/{lang}.json');
		assert.equal(patternName('ui/en.json', ['ui/en-GB.json']), 'ui/{lang}.json');
		assert.equal(patternName('ui/en.json', []), 'ui/en.json');
	});

	it('should list the five most recent source changes with the locales they made outdated', () => {
		const recent = recentChanges(
			[1, 2, 3, 4, 5, 6].map((day) =>
				makeEntry({
					path: `src/content/en/page-${day}.mdx`,
					date: `2026-11-0${day}`,
					message: `Change ${day}`,
					localizations: { ja: 'outdated', fr: 'outdated', es: 'up-to-date' },
				}),
			),
		);

		assert.deepEqual(
			recent.map(({ entry }) => entry.source.git.latestTrackedCommit.message),
			['Change 6', 'Change 5', 'Change 4', 'Change 3', 'Change 2'],
		);
		assert.equal(recent[0]?.entry.source.path, 'src/content/en/page-6.mdx');
		assert.deepEqual(recent[0]?.outdatedIn, ['fr', 'ja']);
	});
});
