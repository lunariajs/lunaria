import { z } from 'zod';
import en from '../i18n/en.json' with { type: 'json' };
import type {
	DashboardOverride,
	DashboardOverrides,
	DashboardPage,
	DashboardSlot,
	DashboardSlots,
	DictionaryPage,
	FilePage,
	LocalePage,
	OverviewPage,
} from './types.ts';

export const DashboardOptionsSchema = z.strictObject({
	/** The title of your dashboard, which defaults to the repository's name. */
	title: z.string().optional(),
	/** The description used in the meta tags. */
	description: z.string().optional(),
	/** The deployed URL, used in the meta tags. */
	site: z.url().optional(),
	/** Array of path bases to hide from the displayed paths. */
	basesToHide: z.array(z.string()).default([]),
	/** The favicon(s) of your dashboard, as paths or URLs. */
	favicon: z
		.union([z.string(), z.array(z.string())])
		.default([])
		.transform((favicon) => [favicon].flat()),
	/** Array of paths to CSS files to add to the dashboard. */
	customCss: z.array(z.string()).default([]),
	/** Use `src`, or both `light` and `dark`. */
	logo: z
		.strictObject({
			/** The path or URL of the logo. */
			src: z.string().optional(),
			light: z.string().optional(),
			dark: z.string().optional(),
			alt: z.string().optional(),
			/** Hides the title next to the logo. */
			replacesTitle: z.boolean().default(false),
		})
		.refine((logo) => (logo.src ? !logo.light && !logo.dark : logo.light && logo.dark), {
			message: 'The `logo` object needs either `src`, or both `light` and `dark`',
		})
		.optional(),
	/** Shows "Made with Lunaria" in the footer. */
	badge: z.boolean().default(true),
	/** Use one page, or one for each locale and file. */
	layout: z.enum(['multi-page', 'one-page']).default('multi-page'),
	/** Finds the placeholders in dictionary texts, e.g. `{name}` and `{{name}}`. */
	placeholders: z.instanceof(RegExp).default(/\{\{[^{}]+\}\}|\{[^{}]+\}/),
	/** The language, direction and texts of the dashboard. */
	ui: z
		.object({
			/** The BCP-47 tag of the dashboard's UI, e.g. `'en'` or `'pt-BR'`. */
			lang: z
				.string()
				.refine(isLanguageTag, {
					message: 'The `ui.lang` of the dashboard should be a language tag, like `pt-BR`',
				})
				.default('en'),
			/** The text direction, `'ltr'` or `'rtl'`. */
			dir: z.enum(['ltr', 'rtl']).default('ltr'),
		})
		.catchall(z.union([z.string(), z.record(z.string(), z.string())]))
		.superRefine((ui, ctx) => {
			const keys = Object.keys(ui).filter(
				(key) => key !== 'lang' && key !== 'dir' && !Object.hasOwn(en, key),
			);
			if (keys.length > 0) ctx.addIssue({ code: 'unrecognized_keys', keys });
		})
		.prefault({}),
	/** Functions that add content to the pages. */
	slots: z
		.strictObject({
			head: slot('head'),
			banner: slot('banner'),
			headerEnd: slot('headerEnd'),
			beforeTitle: slot('beforeTitle'),
			afterTitle: slot('afterTitle'),
			afterContent: slot('afterContent'),
		} satisfies Record<keyof DashboardSlots, unknown>)
		.prefault({}),
	/** Functions that replace parts of the pages. */
	overrides: z
		.strictObject({
			meta: override('meta'),
			header: override('header'),
			themeSelect: override('themeSelect'),
			breadcrumbs: override('breadcrumbs'),
			pageTitle: override('pageTitle'),
			footer: override('footer'),
			locales: override<OverviewPage>('locales'),
			recentChanges: override<OverviewPage>('recentChanges'),
			matrix: override<OverviewPage>('matrix'),
			starters: override<LocalePage>('starters'),
			files: override<LocalePage>('files'),
			editor: override<FilePage>('editor'),
			keys: override<DictionaryPage>('keys'),
			pagination: override<FilePage | DictionaryPage>('pagination'),
		} satisfies Record<keyof DashboardOverrides, unknown>)
		.prefault({}),
});

function isLanguageTag(lang: string) {
	try {
		return Intl.getCanonicalLocales(lang).length > 0;
	} catch {
		return false;
	}
}

function slot(name: string) {
	return z
		.custom<DashboardSlot>((value) => typeof value === 'function', {
			message: `The \`${name}\` slot of the dashboard should be a function`,
		})
		.optional();
}

function override<Page extends DashboardPage = DashboardPage>(name: string) {
	return z
		.custom<DashboardOverride<Page>>((value) => typeof value === 'function', {
			message: `The \`${name}\` override of the dashboard should be a function`,
		})
		.optional();
}
