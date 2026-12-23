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
	/** Shown in the header. Defaults to the repository's name, without its owner. */
	title: z.string().optional(),
	/** Used in the meta tags of its pages. */
	description: z.string().optional(),
	/** The deployed URL, used in the meta tags of its pages. */
	site: z.url().optional(),
	/** Path bases to hide from the file paths it shows. */
	basesToHide: z.array(z.string()).default([]),
	/** One or a list, each a URL or relative to the directory Lunaria runs in. */
	favicon: z
		.union([z.string(), z.array(z.string())])
		.default([])
		.transform((favicon) => [favicon].flat()),
	/** Added after the dashboard's styles, relative to the directory Lunaria runs in. */
	customCss: z.array(z.string()).default([]),
	/** Either `src`, or both `light` and `dark`. */
	logo: z
		.strictObject({
			/** Relative to the directory Lunaria runs in, or a URL. */
			src: z.string().optional(),
			light: z.string().optional(),
			dark: z.string().optional(),
			alt: z.string().optional(),
			/** Shows the logo without the title next to it. */
			replacesTitle: z.boolean().default(false),
		})
		.refine((logo) => (logo.src ? !logo.light && !logo.dark : logo.light && logo.dark), {
			message: 'The `logo` object needs either `src`, or both `light` and `dark`',
		})
		.optional(),
	/** Shows "Made with Lunaria" in the footer. */
	badge: z.boolean().default(true),
	/** A page per locale and file, or everything on one page. */
	layout: z.enum(['multi-page', 'one-page']).default('multi-page'),
	/** The placeholders in the texts of dictionaries. By default, `{name}` and `{{name}}`. */
	placeholders: z.instanceof(RegExp).default(/\{\{[^{}]+\}\}|\{[^{}]+\}/),
	/** The language and direction of the dashboard's own text, and any texts to replace. */
	ui: z
		.object({
			/** The language of its texts, dates and numbers, and the `lang` attribute of its pages. */
			lang: z.string().default('en'),
			/** The `dir` attribute of its pages. */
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
	/** Content to add to the pages, each a function of the page that is built. */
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
	/** Content in place of parts of the pages, each a function of the page that is built. */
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
