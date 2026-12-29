import { extname } from 'node:path';
import { DashboardComponentFailed } from '../../errors/errors.ts';
import { createTranslator } from '../../i18n/format.ts';
import { isUrl } from '../../utils/utils.ts';
import { textDirection } from '../data/pages.ts';
import { logoImages, pageHref } from '../data/paths.ts';
import { html, type RawHtml } from '../html.ts';
import { dictionaryTitle, keysTable } from '../pages/dictionary.tsx';
import { fileEditor, fileTitle } from '../pages/file.tsx';
import { filesTable, localeTitle, startersCard } from '../pages/locale.tsx';
import { filesMatrix } from '../pages/matrix.tsx';
import { localesTable, overviewTitle, recentChangesCard } from '../pages/overview.tsx';
import { contentTypes } from '../preview.ts';
import type {
	DashboardOverride,
	DashboardOverrides,
	DashboardSlots,
	PartContext,
} from '../types.ts';
import { Icon } from './icons.tsx';
import { pagination } from './pagination.tsx';

/** The title comes first. */
export function pageParts(
	context: PartContext,
): [name: keyof DashboardOverrides, render: () => RawHtml, script?: string][] {
	const { page } = context;

	switch (page.type) {
		case 'overview':
			return [
				['pageTitle', () => overviewTitle({ ...context, page })],
				['locales', () => localesTable({ ...context, page }), 'overview'],
				// A single page has no file pages to link to.
				context.options.layout === 'one-page'
					? ['matrix', () => filesMatrix({ ...context, page }), 'matrix']
					: ['recentChanges', () => recentChangesCard({ ...context, page }), 'overview'],
			];
		case 'locale':
			return [
				['pageTitle', () => localeTitle({ ...context, page })],
				['starters', () => startersCard({ ...context, page })],
				['files', () => filesTable({ ...context, page }), 'locale'],
			];
		case 'file':
			return [
				['pageTitle', () => fileTitle({ ...context, page })],
				['editor', () => fileEditor({ ...context, page }), 'file'],
				['pagination', () => pagination({ ...context, page }), 'pagination'],
			];
		case 'dictionary':
			return [
				['pageTitle', () => dictionaryTitle({ ...context, page })],
				['keys', () => keysTable({ ...context, page }), 'dictionary'],
				['pagination', () => pagination({ ...context, page }), 'pagination'],
			];
	}
}

export async function renderPage(
	context: Omit<PartContext, 'hosting'>,
	{ head }: { head: { branch: string; shortHash: string } | undefined },
) {
	const { config, status, page, links, options } = context;
	const { path, root, home } = page;
	const { t } = createTranslator(options.ui);
	const siteTitle = options.title ?? config.repository.name.split('/').pop();
	const repositoryUrl = links.clone().replace(/\.git$/, '');
	const hosting = config.repository.hosting === 'gitlab' ? 'GitLab' : 'GitHub';
	const repositoryLabel = t('header.repository', { hosting });

	// A single dictionary replaces the locale's page.
	const isLocalePage =
		page.type === 'locale' || (page.type === 'dictionary' && status.length === 1);

	const getTitle = () => {
		if (page.type === 'overview') return t('overview.title');
		if (isLocalePage) return page.locale.label;
		return `${page.file.path} | ${page.locale.label}`;
	};
	const title = getTitle();

	const url =
		options.site && new URL(pageHref(path, home) || home, options.site.replace(/\/?$/, '/')).href;

	const crumbs: { label: string | RawHtml; href?: string; lang?: string }[] = [];

	if (page.type !== 'overview') {
		const { label, lang, href } = page.locale;
		crumbs.push({ label: t('crumbs.overview'), href: home });

		if (isLocalePage) crumbs.push({ label, lang });
		else {
			crumbs.push(
				{ label, lang, href: `${root}${href}` },
				{
					label: (
						<bdi class="ln-mono" style="font-size: 13.5px;">
							{page.file.path}
						</bdi>
					),
				},
			);
		}
	}

	const renderCustom = async (kind: 'slot' | 'override', name: string, render: () => unknown) => {
		try {
			// Promises in the content can also fail.
			return await html`${await render()}`;
		} catch (error) {
			throw new Error(
				DashboardComponentFailed(
					kind,
					name,
					path,
					error instanceof Error ? error.message : String(error),
				),
				{ cause: error },
			);
		}
	};

	const slot = (name: keyof DashboardSlots) => {
		const add = options.slots[name];

		return add ? renderCustom('slot', name, () => add({ config, status, page, links })) : '';
	};

	// Scripts are only added if the default content is kept.
	const part = async (name: keyof DashboardOverrides, build: () => RawHtml) => {
		const override = options.overrides[name] as DashboardOverride | undefined;
		if (!override) return { content: build(), kept: true };

		let defaultContent: RawHtml | undefined;
		const content = await renderCustom('override', name, () =>
			override({
				config,
				status,
				page,
				links,
				// Only created if used.
				get defaultContent() {
					defaultContent ??= build();
					return defaultContent;
				},
			}),
		);

		return { content, kept: defaultContent !== undefined };
	};

	const meta = await part('meta', () => (
		<>
			<title>
				{title} | {siteTitle}
			</title>
			{options.description && <meta name="description" content={options.description} />}
			{url && (
				<>
					<link rel="canonical" href={url} />
					<meta property="og:url" content={url} />
				</>
			)}
			{options.favicon.map((src, index) => {
				const extension = extname(isUrl(src) ? new URL(src).pathname : src);

				return (
					<link
						rel="icon"
						href={isUrl(src) ? src : `${root}_lunaria/favicon-${index}${extension}`}
						type={contentTypes[extension.toLowerCase()]}
					/>
				);
			})}
		</>
	));

	const themes = ['system', 'light', 'dark'] as const;
	const themeSelect = await part('themeSelect', () => (
		<div class="ln-menu">
			{themes.map((theme) => (
				<Icon name={`theme-${theme}`} class="ln-menu-icon ln-i-sm" />
			))}
			<select
				aria-label={t('theme.label')}
				// Browsers can restore an old choice without this.
				autocomplete="off"
			>
				{themes.map((theme) => (
					<option value={theme}>{t(`theme.${theme}`)}</option>
				))}
			</select>
			<Icon name="chevron" class="ln-menu-chevron" size={12} />
		</div>
	));

	const headerEnd = await slot('headerEnd');
	const header = await part('header', () => (
		<header class="ln-header">
			<div class="ln-header-in">
				<a
					href={home}
					class="ln-quiet ln-brand"
					aria-current={path === 'index.html' ? 'page' : undefined}
				>
					{
						// The stylesheet hides one of the logos.
						logoImages(options.logo).map(({ theme, src, file }) => (
							<img
								class={theme ? `ln-logo${theme}` : undefined}
								src={file ? `${root}_lunaria/logo${theme}${extname(file)}` : src}
								alt={options.logo?.alt ?? (options.logo?.replacesTitle ? siteTitle : '')}
							/>
						))
					}
					{!options.logo?.replacesTitle && siteTitle}
				</a>
				<div class="ln-header-end">
					{headerEnd}
					<a
						class="ln-btn ln-btn-sm ln-icon-btn"
						href={repositoryUrl}
						aria-label={repositoryLabel}
						title={repositoryLabel}
					>
						<Icon name={config.repository.hosting} class="ln-i" />
					</a>
					{themeSelect.content}
					{themeSelect.kept && (
						<>
							<script>
								{
									// Selects the theme before the page is shown.
									'try{const theme=localStorage.getItem("lunaria-theme");if(theme)document.querySelector(".ln-menu select").value=theme}catch{}'
								}
							</script>
							<script
								type="module"
								// Loads before the rest of the page.
								async
								src={`${root}_lunaria/theme.js`}
							/>
						</>
					)}
				</div>
			</div>
		</header>
	));

	const breadcrumbs = await part('breadcrumbs', () =>
		crumbs.length > 0 ? (
			<nav aria-label={t('crumbs.label')} class="ln-crumbs">
				<ol>
					{crumbs.map(({ label, href, lang }, index) => (
						<>
							{index > 0 && (
								<li aria-hidden="true" class="ln-sep">
									/
								</li>
							)}
							<li>
								{href === undefined ? (
									<span aria-current="page" lang={lang}>
										{label}
									</span>
								) : (
									<a href={href} lang={lang}>
										{label}
									</a>
								)}
							</li>
						</>
					))}
				</ol>
			</nav>
		) : (
			html``
		),
	);

	const content = [];
	for (const [name, build, script] of pageParts({ ...context, hosting })) {
		content.push({ ...(await part(name, build)), script });
	}

	const [pageTitle, ...sections] = content;

	const footer = await part('footer', () => (
		<footer class="ln-footer">
			<div class="ln-footer-in">
				<span>
					{head &&
						t('footer.built', {
							ref: (
								<span class="ln-mono">
									{head.branch}@{head.shortHash}
								</span>
							),
						})}
				</span>
				{options.badge && (
					<a class="ln-made" href="https://lunaria.dev">
						<img
							src={`${root}_lunaria/badge.svg`}
							width="162"
							height="30"
							alt="Made with Lunaria"
						/>
					</a>
				)}
			</div>
		</footer>
	));

	const scripts = new Set<string>();

	for (const { kept, script } of content) {
		if (kept && script) scripts.add(script);
	}

	const body = (
		<>
			{header.content}
			{await slot('banner')}
			<main class="ln-wrap ln-main">
				{breadcrumbs.content}
				{await slot('beforeTitle')}
				{pageTitle?.content}
				{await slot('afterTitle')}
				{sections.map(({ content }) => content)}
				{await slot('afterContent')}
			</main>
			{footer.content}
			{[...scripts].map((name) => (
				<script type="module" src={`${root}_lunaria/${name}.js`} />
			))}
		</>
	);

	const pageHtml = (
		<html lang={options.ui.lang} dir={textDirection(options.ui.lang)}>
			<head>
				<meta charset="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				{meta.content}
				<script>
					{
						// Sets the theme before the page shows.
						'let theme;try{theme=localStorage.getItem("lunaria-theme")}catch{}document.documentElement.dataset.theme=theme==="light"||theme==="dark"?theme:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"'
					}
				</script>
				<style>{'body{margin:0}'}</style>
				<link rel="stylesheet" href={`${root}_lunaria/dashboard.css`} />
				{options.customCss.map((_, index) => (
					<link rel="stylesheet" href={`${root}_lunaria/custom-${index}.css`} />
				))}
				{await slot('head')}
			</head>
			<body class="ln">{body}</body>
		</html>
	);

	const { value } = await html`<!doctype html>\n${pageHtml}\n`;

	return value.replaceAll('href="#ln-icon-', `href="${root}_lunaria/icons.svg#ln-icon-`);
}
