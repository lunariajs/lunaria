import { createTranslator } from '../../i18n/format.ts';
import { Icon, StatusIcon } from '../components/icons.tsx';
import { ProgressBar } from '../components/progress.tsx';
import { SortHeader } from '../components/sort-header.tsx';
import { Toolbar } from '../components/toolbar.tsx';
import { isCountedByKey } from '../data/pages.ts';
import { groupByFolder } from '../data/paths.ts';
import { html } from '../html.ts';
import type { LocaleFile, LocalePage, LocaleSummary, PartContext } from '../types.ts';

export function localeTitle({ page: { locale }, options }: PartContext<LocalePage>) {
	const { t } = createTranslator(options.ui);
	const { lang } = locale;

	return (
		<section class="ln-section">
			<div class="ln-row">
				<h1 class="ln-h1" lang={lang}>
					{locale.label}
				</h1>
				<span class="ln-tag">{lang}</span>
			</div>
			<div class="ln-stack" style="max-width: 720px;">
				<ProgressBar counts={locale.counts} label={t('locale.barLabel', locale.counts)} large />
				<p class="ln-muted ln-body-sm num">{t('locale.summary', locale.counts)}</p>
			</div>
		</section>
	);
}

export function startersCard({
	page: { locale, root, files, starters },
	options,
}: PartContext<LocalePage>) {
	const isUpToDate = files.every(({ localization }) => localization.status === 'up-to-date');
	if (starters.length === 0 && !isUpToDate) return html``;

	const translator = createTranslator(options.ui);
	const { t } = translator;

	return (
		<section aria-labelledby="start-h" class="ln-section">
			<h2 id="start-h" class="ln-h2">
				{t('starters.title')}
			</h2>
			{starters.length > 0 ? (
				<div class="ln-starters">
					{starters.map((file) => (
						<a class="ln-quiet ln-starter" href={`${root}${file.href}`}>
							<span class="ln-row">
								<StatusIcon t={t} status={file.localization.status} class="ln-i-sm" />
								<span class="ln-path">
									<bdi>{file.path}</bdi>
								</span>
							</span>
							<span class="ln-meta num">
								{fileDetail(translator, file)}
								{file.entry.type === 'universal' && file.changedLines > 0 && (
									<>, {t('source.linesChanged', { count: file.changedLines })}</>
								)}
							</span>
						</a>
					))}
				</div>
			) : (
				<p class="ln-muted ln-body-sm">{t('starters.none', { locale: locale.label })}</p>
			)}
		</section>
	);
}

export function filesTable({
	status,
	page: { locale, root, files: localeFiles },
	options,
	links,
}: PartContext<LocalePage>) {
	const translator = createTranslator(options.ui);
	const { t, date } = translator;

	const byKey = isCountedByKey(status);

	const files = localeFiles.map((file) => ({
		...file,
		href: `${root}${file.href}`,
		detail: fileDetail(translator, file),
	}));

	return (
		<section aria-labelledby="files-h" class="ln-section">
			<h2 id="files-h" class="ln-h2">
				{t('files.title')}
			</h2>
			<Toolbar
				options={options}
				of="files"
				total={files.length}
				statuses={files.map(({ localization }) => localization.status)}
			/>
			<div class="ln-card ln-scroll-x">
				<div
					class="ln-ft"
					role="table"
					aria-label={t('files.tableLabel', { locale: locale.label })}
				>
					<div role="row">
						<div role="columnheader" class="ln-ft-c ln-ft-h">
							<span class="ln-sr">{t('files.status')}</span>
						</div>
						<SortHeader by="path" class="ln-ft-c ln-ft-h" label={t('files.file')} />
						<div role="columnheader" class="ln-ft-c ln-ft-h ln-wide">
							{t('files.details')}
						</div>
						<SortHeader
							by="recent"
							class="ln-ft-c ln-ft-h ln-ft-end ln-wide"
							label={t('locales.lastUpdated')}
						/>
					</div>
					{groupByFolder(files, ({ folder }) => folder).map(([folder, rows]) => {
						const count = (status: string) =>
							rows.filter(({ localization }) => localization.status === status).length;
						const countKeys = (of: keyof LocaleSummary['counts']) =>
							rows.reduce((sum, { keyCounts }) => sum + (keyCounts?.[of] ?? 0), 0);

						return (
							<>
								{folder !== '.' && (
									<div role="row" data-folder={folder}>
										<div role="rowheader" class="ln-ft-c ln-ft-g">
											<button class="ln-disclosure" type="button" aria-expanded="true">
												<Icon name="chevron-right" class="ln-i-sm" />
												<span class="ln-mono ln-folder">
													<bdi>{folder}/</bdi>
												</span>
												<span class="ln-meta num">
													{t(
														'files.folderNote',
														byKey
															? {
																	upToDate: countKeys('upToDate'),
																	outdated: countKeys('outdated'),
																	missing: countKeys('missing'),
																}
															: {
																	upToDate: count('up-to-date'),
																	outdated: count('outdated'),
																	missing: count('missing'),
																},
													)}
												</span>
											</button>
										</div>
									</div>
								)}
								{rows.map(({ entry, localization, path, href, detail }) => (
									<div
										role="row"
										data-in={folder}
										data-status={localization.status}
										data-path={path.toLowerCase()}
										data-recent={
											localization.status === 'missing'
												? 0
												: localization.git.latestTrackedCommit.date.getTime()
										}
										data-draft-file={links.edit(localization.path)}
									>
										<div role="cell" class="ln-ft-c ln-ic">
											<StatusIcon t={t} status={localization.status} class="ln-i" />
										</div>
										<div role="cell" class="ln-ft-c ln-ft-file">
											<span class="ln-row">
												{entry.type === 'dictionary' && (
													<Icon name="dictionary" class="ln-i ln-subtle" />
												)}
												<a class="ln-quiet ln-path" href={href}>
													{folder !== '.' && (
														<span class="ln-sr">
															<bdi>{folder}/</bdi>
														</span>
													)}
													<bdi>{folder === '.' ? path : path.slice(folder.length + 1)}</bdi>
												</a>
												<span class="ln-draft" style="display:none">
													<Icon name="pen" class="ln-i-sm" />
													{t('files.draft')}
													<span class="ln-sr"> {t('files.draftNote')}</span>
												</span>
											</span>
											{detail.length > 0 && <span class="ln-ft-inline ln-meta num">{detail}</span>}
										</div>
										<div role="cell" class="ln-ft-c ln-wide ln-muted ln-body-sm num">
											{detail}
										</div>
										<div role="cell" class="ln-ft-c ln-ft-end ln-wide ln-muted ln-body-sm num">
											{localization.status !== 'missing' &&
												date(localization.git.latestTrackedCommit.date)}
										</div>
									</div>
								))}
								<div role="row" data-more={folder} style="display:none">
									<div role="cell" class="ln-ft-c ln-ft-wide">
										<button class="ln-btn ln-btn-sm ln-btn-ghost ln-more" type="button" />
									</div>
								</div>
							</>
						);
					})}
					<div role="row" data-empty style="display:none">
						<div role="cell" class="ln-ft-c" style="grid-column: 1 / -1;">
							<span class="ln-muted">{t('files.none')}</span>
						</div>
					</div>
				</div>
			</div>
		</section>
	);
}

/** Empty when the file is up to date. */
function fileDetail(
	{ t }: ReturnType<typeof createTranslator>,
	{ entry, localization, sourceChanges, outdatedKeys, keyCounts }: LocaleFile,
) {
	const details = [];

	if (localization.status === 'missing' && keyCounts) {
		details.push(t('source.keysToLocalize', { count: keyCounts.missing }));
	} else if (localization.status === 'missing') {
		const lines = entry.source.contents.replace(/\r?\n$/, '').split('\n').length;
		details.push(t('source.linesToLocalize', { count: lines }));
	} else {
		const missingKeys = localization.type === 'dictionary' ? localization.missingKeys.length : 0;

		if (outdatedKeys > 0) details.push(t('source.keysOutdated', { count: outdatedKeys }));
		if (missingKeys > 0) details.push(t('source.keysMissing', { count: missingKeys }));

		// The keys already say what the commits changed.
		if (details.length === 0 && sourceChanges > 0) {
			details.push(t('source.commitsBehind', { count: sourceChanges }));
		}
	}

	return details.flatMap((detail, index) => (index === 0 ? [detail] : [', ', detail]));
}
