import { createTranslator } from '../../i18n/format.ts';
import { ActionBar } from '../components/actionbar.tsx';
import { Icon, StatusPill } from '../components/icons.tsx';
import { textDirection } from '../data/pages.ts';
import type { DashboardOptions, FilePage, LocaleFile, PartContext } from '../types.ts';

export function fileTitle({
	page: {
		file: { entry, localization, path, sourceAdded, sourceChanges },
	},
	options,
	links,
	hosting,
}: PartContext<FilePage>) {
	const { t, date } = createTranslator(options.ui);

	// A dictionary can also be outdated for the keys it misses.
	const lead =
		localization.status === 'missing'
			? sourceAdded && t('file.addedOn', { date: date(sourceAdded) })
			: t(
					localization.status === 'up-to-date'
						? 'file.updatedOn'
						: sourceChanges > 0
							? 'file.behind'
							: 'file.keysToUpdate',
					{
						count: sourceChanges,
						date: date(localization.git.latestTrackedCommit.date),
					},
				);

	return (
		<section class="ln-section">
			<div class="ln-row">
				<h1 class="ln-h1 ln-mono">
					<bdi>{path}</bdi>
				</h1>
				<StatusPill t={t} status={localization.status} />
			</div>
			<div class="ln-row">
				<p class="ln-lead" style="flex: 1 1 420px;">
					{lead}
				</p>
				<SourceLinks
					file={{ entry, localization }}
					history={
						localization.status === 'outdated' && sourceChanges > 0
							? links.history(
									entry.source.path,
									localization.git.latestTrackedCommit.date.toISOString().slice(0, 10),
								)
							: undefined
					}
					links={links}
					hosting={hosting}
					options={options}
				/>
			</div>
		</section>
	);
}

export function fileEditor({
	config,
	page: {
		locale,
		file: { entry, localization },
		diff,
	},
	options,
	links,
	hosting,
}: PartContext<FilePage>) {
	const { t, forms } = createTranslator(options.ui);

	// Without a diff, every line is unchanged.
	const lines =
		diff?.lines ??
		entry.source.contents
			.replace(/\r?\n$/, '')
			.split(/\r?\n/)
			.map((text) => ({ type: 'context', segments: [{ text, changed: false }] }));

	// A run of added and removed lines is one change.
	const changes = lines.filter(
		({ type }, index) => type !== 'context' && (lines[index - 1]?.type ?? 'context') === 'context',
	).length;

	return (
		<section aria-labelledby="edit-h" class="ln-section">
			<h2 id="edit-h" class="ln-sr">
				{t('file.localization')}
			</h2>
			<div class="ln-card ln-panes ln-panes-fixed">
				<div>
					<div class="ln-pane-head">
						<span class="ln-h3" id="source-h" lang={config.sourceLocale.lang}>
							{config.sourceLocale.label}
						</span>
						<span class="ln-tag ln-hide-phone">{config.sourceLocale.lang}</span>
						<div class="ln-spacer" />
						{changes > 0 && (
							<>
								<button
									class="ln-btn ln-btn-sm ln-btn-ghost"
									type="button"
									aria-label={t('file.previous')}
									style="display:none"
									data-step="-1"
								>
									<Icon name="chevron-left" class="ln-i-sm" />
									<span class="ln-pn-label">{t('file.previous')}</span>
								</button>
								<span class="ln-meta num" role="status" data-of={forms('file.changeOf')}>
									{t('file.changes', { count: changes })}
								</span>
								<button
									class="ln-btn ln-btn-sm ln-btn-ghost"
									type="button"
									aria-label={t('file.next')}
									style="display:none"
									data-step="1"
								>
									<span class="ln-pn-label">{t('file.next')}</span>
									<Icon name="chevron-right" class="ln-i-sm" />
								</button>
							</>
						)}
						<button
							class="ln-btn ln-btn-sm ln-btn-ghost ln-icon-btn"
							type="button"
							aria-label={t('file.copy', { locale: config.sourceLocale.label })}
							title={t('file.copy', { locale: config.sourceLocale.label })}
							style="display:none"
							data-copy={t('file.copied')}
						>
							<Icon name="copy" class="ln-i-sm" />
						</button>
					</div>
					<div
						class="ln-src"
						lang={config.sourceLocale.lang}
						dir={textDirection(config.sourceLocale.lang)}
						role="region"
						aria-labelledby="source-h"
						tabindex="0"
					>
						{/* One element per line, since a long file has thousands. */}
						{lines.map(({ type, segments }) => (
							<div class={type === 'added' ? 'ln-add' : type === 'removed' ? 'ln-del' : undefined}>
								{type !== 'context' && (
									<span class="ln-sr">
										{t(type === 'added' ? 'diff.addedLine' : 'diff.removedLine')}
									</span>
								)}
								{segments.map(({ text, changed }) =>
									changed ? (
										<span class={type === 'added' ? 'ln-hl-add' : 'ln-hl-del'}>{text}</span>
									) : (
										text
									),
								)}
							</div>
						))}
					</div>
				</div>
				<div>
					<div class="ln-pane-head">
						<label for="tr-editor" class="ln-h3" lang={locale.lang} dir={locale.dir}>
							{locale.label}
						</label>
						<span class="ln-tag ln-hide-phone">{locale.lang}</span>
					</div>
					<textarea
						id="tr-editor"
						class="ln-textarea"
						lang={locale.lang}
						dir={locale.dir}
						spellcheck="true"
						autocapitalize="off"
						autocorrect="off"
						rows="17"
						// A new file starts as its source, which the script copies from the source pane.
						data-from-source={
							localization.status === 'missing'
								? /\n$/.test(entry.source.contents)
									? 'newline'
									: ''
								: undefined
						}
					>
						{/* Browsers drop a textarea's first line break, so this keeps the text's own. */}
						{'\n'}
						{localization.status === 'missing' ? '' : localization.contents}
					</textarea>
				</div>
			</div>
			<ActionBar
				options={options}
				links={links}
				hosting={hosting}
				localization={localization}
				// Only GitHub is known to take a new file's text from the URL.
				prefills={localization.status === 'missing' && hosting === 'GitHub'}
				hint={localization.status === 'missing' ? 'send.hintNew' : 'send.hintEdit'}
				blocked="send.blocked"
			/>
		</section>
	);
}

export function SourceLinks({
	file: { entry, localization },
	history,
	links,
	hosting,
	options,
}: {
	file: Pick<LocaleFile, 'entry' | 'localization'>;
	/** To the source's commits since the localization was last updated. */
	history?: string | undefined;
	links: PartContext['links'];
	hosting: PartContext['hosting'];
	options: DashboardOptions;
}) {
	const { t } = createTranslator(options.ui);

	const icons = [
		{ name: 'history', href: history, label: t('file.historyOn', { hosting }) },
		{ name: 'file', href: links.source(entry.source.path), label: t('file.sourceOn', { hosting }) },
		{
			name: 'localization',
			href: localization.status === 'missing' ? undefined : links.source(localization.path),
			label: t('file.localizationOn', { hosting }),
		},
	] as const;

	return (
		<div class="ln-row" style="gap: 8px;">
			{icons.map(
				({ name, href, label }) =>
					href && (
						<a class="ln-btn ln-btn-sm ln-icon-btn" href={href} aria-label={label} title={label}>
							<Icon name={name} class="ln-i" />
						</a>
					),
			)}
		</div>
	);
}
