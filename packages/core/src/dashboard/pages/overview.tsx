import { createTranslator } from '../../i18n/format.ts';
import { ProgressBar } from '../components/progress.tsx';
import { SortHeader } from '../components/sort-header.tsx';
import { isCountedByKey } from '../data/pages.ts';
import { collapsePath, filePagePath, pageHref } from '../data/paths.ts';
import { html } from '../html.ts';
import type { OverviewPage, PartContext } from '../types.ts';

export function overviewTitle({ status, page, options }: PartContext<OverviewPage>) {
	const { t } = createTranslator(options.ui);
	const locales = t('overview.locales', { count: page.locales.length });

	return (
		<div class="ln-stack">
			<h1 class="ln-h1">{t('overview.title')}</h1>
			<p class="ln-lead">
				{isCountedByKey(status)
					? t('overview.leadKeys', { count: page.locales[0]?.counts.total ?? 0, locales })
					: t('overview.lead', { count: status.length, locales })}
			</p>
		</div>
	);
}

export function localesTable({ page: { locales, root }, options, now }: PartContext<OverviewPage>) {
	const { t, date, number } = createTranslator(options.ui);

	return (
		<section aria-labelledby="lang-h" class="ln-section">
			<h2 id="lang-h" class="ln-h2">
				{t('locales.title')}
			</h2>
			<div class="ln-card ln-scroll-x">
				<div class="ln-lt" role="table" aria-label={t('locales.tableLabel')}>
					<div role="row">
						<SortHeader by="lang" class="ln-lt-c ln-lt-h" label={t('locales.locale')} />
						<div role="columnheader" class="ln-lt-c ln-lt-h">
							{t('locales.progress')}
						</div>
						<SortHeader by="up" class="ln-lt-c ln-lt-h ln-lt-end" label={t('status.up-to-date')} />
						<SortHeader by="out" class="ln-lt-c ln-lt-h ln-lt-end" label={t('status.outdated')} />
						<SortHeader by="miss" class="ln-lt-c ln-lt-h ln-lt-end" label={t('status.missing')} />
						<SortHeader
							by="recent"
							class="ln-lt-c ln-lt-h ln-lt-end"
							label={t('locales.lastUpdated')}
						/>
					</div>
					{locales.map(({ lang, label, dir, counts, lastUpdated, href }) => {
						const percent = `${counts.total ? Math.floor((counts.upToDate * 100) / counts.total) : 0}%`;
						const months = lastUpdated
							? (now.getUTCFullYear() - lastUpdated.getUTCFullYear()) * 12 +
								now.getUTCMonth() -
								lastUpdated.getUTCMonth()
							: 0;
						const quiet = months >= 6 && t('locales.quiet', { count: months });

						return (
							<div
								role="row"
								data-lang={lang}
								data-up={counts.upToDate}
								data-out={counts.outdated}
								data-miss={counts.missing}
								data-recent={lastUpdated?.getTime() ?? 0}
							>
								<div role="rowheader" class="ln-lt-c">
									<span class="ln-row" style="gap: 2px 10px;">
										<a
											class="ln-quiet"
											href={options.layout === 'one-page' ? '#files-h' : `${root}${href}`}
											lang={lang}
											dir={dir}
											style="font-weight: 600;"
											aria-label={
												options.layout === 'one-page'
													? t('locales.showOutdated', { locale: label })
													: undefined
											}
										>
											{label}
										</a>
										<span class="ln-tag">{lang}</span>
									</span>
								</div>
								<div role="cell" class="ln-lt-c ln-lt-bar">
									<ProgressBar
										counts={counts}
										label={t('locales.barLabel', { label, ...counts })}
									/>
									<span class="ln-meta num">{percent}</span>
								</div>
								<div role="cell" class="ln-lt-c ln-lt-end ln-muted num">
									{number(counts.upToDate)}
								</div>
								<div role="cell" class="ln-lt-c ln-lt-end ln-muted num">
									{number(counts.outdated)}
								</div>
								<div role="cell" class="ln-lt-c ln-lt-end ln-muted num">
									{number(counts.missing)}
								</div>
								<div role="cell" class="ln-lt-c ln-lt-col ln-lt-end ln-muted">
									<span class="num">{lastUpdated && date(lastUpdated)}</span>
									{quiet && <span class="ln-meta">{quiet}</span>}
								</div>
							</div>
						);
					})}
				</div>
			</div>
		</section>
	);
}

export function recentChangesCard({
	status,
	page: { locales, recentChanges, root, home },
	options,
}: PartContext<OverviewPage>) {
	// A single dictionary would be the whole list, whatever changed.
	if (status.length === 0 || (status.length === 1 && status[0]?.type === 'dictionary')) {
		return html``;
	}

	const { t, date } = createTranslator(options.ui);
	const fileHref = (lang: string, path: string) => root + pageHref(filePagePath(lang, path), home);

	return (
		<section aria-labelledby="recent-h" class="ln-section">
			<h2 id="recent-h" class="ln-h2">
				{t('recent.title')}
			</h2>
			<div class="ln-card">
				{recentChanges.map(({ entry, outdatedIn }) => {
					const path = collapsePath(entry.source.path, options.basesToHide);
					const change = entry.source.git.latestTrackedCommit;
					// Its name opens the first locale with something to do.
					const { lang } =
						entry.localizations.find(({ lang }) => lang === outdatedIn[0]) ??
						entry.localizations.find(({ status }) => status === 'missing') ??
						entry.localizations[0] ??
						{};
					const label = locales.find((locale) => locale.lang === lang)?.label;

					return (
						<div class="ln-recent">
							<div class="ln-stack" style="gap: 3px; min-width: 0;">
								{lang ? (
									<a
										class="ln-quiet ln-path"
										href={fileHref(lang, entry.source.path)}
										aria-label={`${path}, ${label}`}
									>
										<bdi>{path}</bdi>
									</a>
								) : (
									<span class="ln-path">
										<bdi>{path}</bdi>
									</span>
								)}
								<span class="ln-meta">
									<bdi>{change.message}</bdi>&nbsp;<span aria-hidden="true">·</span>{' '}
									<span class="num" style="white-space: nowrap;">
										{date(change.date)}
									</span>
								</span>
							</div>
							{outdatedIn.length > 0 && (
								<div class="ln-row" style="gap: 5px;">
									<span class="ln-meta">{t('recent.outdatedIn')}</span>
									{outdatedIn.map((lang) => {
										const locale = locales.find((locale) => locale.lang === lang);

										return (
											<a
												class="ln-tag"
												href={fileHref(lang, entry.source.path)}
												title={locale?.label}
											>
												<span class="ln-sr">{path}, </span>
												{lang}
												<span class="ln-sr"> ({locale?.label})</span>
											</a>
										);
									})}
								</div>
							)}
						</div>
					);
				})}
			</div>
		</section>
	);
}
