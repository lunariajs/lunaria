import { createTranslator } from '../../i18n/format.ts';
import { ActionBar } from '../components/actionbar.tsx';
import { Icon, StatusPill } from '../components/icons.tsx';
import { textDirection } from '../data/pages.ts';
import type { DashboardOptions, FilePage, LocaleFile, PartContext } from '../types.ts';

const lineClasses: Record<string, string> = { added: 'ln-add', removed: 'ln-del' };

export function fileTitle({ page: { file }, options, links, hosting }: PartContext<FilePage>) {
	const { entry, localization, path, sourceAdded, sourceChanges } = file;
	const { t, date } = createTranslator(options.ui);

	const lead =
		localization.status === 'missing'
			? sourceAdded && t('file.addedOn', { date: date(sourceAdded) })
			: t(updateText(file), {
					count: sourceChanges,
					date: date(localization.git.latestTrackedCommit.date),
				});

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

	// Without a diff, no lines changed.
	const lines =
		diff?.lines ??
		entry.source.contents
			.replace(/\r?\n$/, '')
			.split(/\r?\n/)
			.map((text) => ({ type: 'context', segments: [{ text, changed: false }] }));

	// Consecutive changed lines are a single change.
	const changes = lines.filter(
		({ type }, index) => type !== 'context' && (lines[index - 1]?.type ?? 'context') === 'context',
	).length;

	const sourceEnd = entry.source.contents.endsWith('\n') ? 'newline' : '';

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
						{lines.map(({ type, segments }) => (
							// One element per line, since files can be long.
							<div class={lineClasses[type]}>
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
						// The script copies the source text from its pane.
						data-from-source={localization.status === 'missing' ? sourceEnd : undefined}
					>
						{
							// Browsers remove the first line break.
							'\n'
						}
						{localization.status === 'missing' ? '' : localization.contents}
					</textarea>
				</div>
			</div>
			<ActionBar
				options={options}
				links={links}
				hosting={hosting}
				localization={localization}
				// Only GitHub supports this.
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

function updateText({ entry, localization, sourceChanges }: LocaleFile) {
	if (localization.status !== 'outdated') return 'file.updatedOn';
	if (sourceChanges > 0) return 'file.behind';

	// Dictionaries can also be outdated because of missing keys.
	return entry.type === 'dictionary' ? 'file.keysToUpdate' : 'file.updatedOn';
}
