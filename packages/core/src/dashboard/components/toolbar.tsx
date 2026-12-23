import { createTranslator } from '../../i18n/format.ts';
import type { DashboardOptions } from '../types.ts';
import { Icon } from './icons.tsx';

/** The stylesheet hides it without scripts. */
export function Toolbar({
	options,
	of,
	total,
	statuses,
}: {
	options: DashboardOptions;
	of: 'files' | 'keys';
	total: number;
	/** Counted in the filter. */
	statuses?: readonly string[];
}) {
	const { t, forms, number } = createTranslator(options.ui);

	return (
		<div
			class="ln-toolbar"
			data-count-of={forms(`${of}.countOf`)}
			data-show-all={of === 'files' && forms('files.showAll')}
		>
			<div class="ln-search">
				<label for={`${of}-q`} class="ln-sr">
					{t(`${of}.search`)}
				</label>
				<input id={`${of}-q`} class="ln-input" type="search" placeholder={t(`${of}.search`)} />
				<Icon name="search" />
			</div>
			<div class="ln-seg" role="group" aria-label={t('files.statusFilter')}>
				{(['', 'up-to-date', 'outdated', 'missing'] as const).map((status) => (
					<button type="button" aria-pressed={status === ''} data-status={status}>
						{status === '' ? (
							t('files.all')
						) : (
							<>
								<Icon name={`status-${status}`} class={`ln-i-sm ln-c-${status}`} />
								<span class="ln-seg-label">{t(`status.${status}`)}</span>
								{statuses && (
									<>
										{' '}
										<span class="num">
											{number(statuses.filter((other) => other === status).length)}
										</span>
									</>
								)}
							</>
						)}
					</button>
				))}
			</div>
			<div class="ln-matches">
				<span class="ln-count num" role="status">
					{t(`${of}.count`, { count: total })}
				</span>
				<button
					class="ln-btn ln-btn-sm ln-btn-ghost ln-btn-inline"
					type="button"
					style="display:none"
					data-clear
				>
					{t('files.clear')}
				</button>
			</div>
		</div>
	);
}
