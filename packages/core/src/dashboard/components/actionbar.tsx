import { createTranslator } from '../../i18n/format.ts';
import type { Texts } from '../../i18n/index.ts';
import type { StatusLocalizationEntry } from '../../status/types.ts';
import type { DashboardOptions, PartContext } from '../types.ts';
import { Icon } from './icons.tsx';

export function ActionBar({
	options,
	links,
	hosting,
	localization,
	prefills,
	hint,
	blocked,
}: {
	options: DashboardOptions;
	links: PartContext['links'];
	hosting: string;
	localization: StatusLocalizationEntry;
	/** Whether the new-file form takes its text from the URL. */
	prefills: boolean;
	hint: keyof Texts;
	blocked: keyof Texts;
}) {
	const { t, forms } = createTranslator(options.ui);
	const isNew = localization.status === 'missing';
	const url = isNew ? links.create(localization.path) : links.edit(localization.path);

	return (
		<div
			class="ln-actionbar ln-idle"
			// The draft's name in storage, which other projects on the same domain share.
			data-draft-file={links.edit(localization.path)}
			data-url={url}
			data-new={isNew}
			data-prefill={prefills}
		>
			<div class="ln-stack" style="gap: 2px; flex: 1 1 auto; min-width: 0;">
				<span class="ln-hint" id="send-hint">
					{t(hint)}
				</span>
				<span role="status" aria-live="polite" class="ln-body-sm">
					<span class="ln-warn" style="display:none" data-blocked>
						<Icon name="warning" class="ln-i-sm" />
						<span>
							{t(blocked, {
								key: <span data-copy-key>Ctrl+C</span>,
								open: t('send.open', { hosting }),
							})}
						</span>
					</span>
				</span>
				<span class="ln-warn" style="display:none" data-stale>
					<Icon name="warning" class="ln-i-sm" />
					<span>{t('draft.stale')}</span>
				</span>
				<span class="ln-meta ln-row" style="display:none" data-draft>
					<span data-saved={t('draft.saved', { time: '{time}' })} />
					<span style="display:none" data-still={forms('draft.still')}>
						<span class="ln-still" />
					</span>
					<button
						class="ln-btn ln-btn-sm ln-btn-ghost ln-btn-inline"
						type="button"
						data-role="discard"
					>
						{t('draft.discard')}
					</button>
				</span>
			</div>
			<button
				class="ln-btn ln-btn-primary"
				type="button"
				data-role="send"
				aria-disabled="true"
				aria-describedby="send-hint"
				aria-keyshortcuts="Control+Enter Meta+Enter"
			>
				{t(isNew ? 'send.create' : 'send.copyAndOpen', { hosting })}
			</button>
			<a
				class="ln-btn ln-btn-primary"
				href={url}
				target="_blank"
				rel="noopener"
				style="display:none"
				data-role="open"
			>
				{t('send.open', { hosting })}
			</a>
		</div>
	);
}
