import { createTranslator } from '../../i18n/format.ts';
import { html } from '../html.ts';
import type { DictionaryPage, FilePage, PartContext } from '../types.ts';
import { Icon } from './icons.tsx';

export function pagination({
	page: { root, previous, next },
	options,
}: PartContext<FilePage | DictionaryPage>) {
	if (!previous && !next) return html``;

	const { t } = createTranslator(options.ui);

	// Both links are always there, since the script points them at the files of a filtered list.
	return (
		<nav class="ln-pager" aria-label={t('file.moreFiles')}>
			{(['prev', 'next'] as const).map((rel) => {
				const file = rel === 'prev' ? previous : next;

				return (
					<a
						class="ln-quiet ln-starter"
						href={file && `${root}${file.href}`}
						rel={rel}
						style={file ? undefined : 'display:none'}
					>
						<span class="ln-meta ln-row">
							{rel === 'prev' && <Icon name="chevron-left" class="ln-i-sm ln-flip-rtl" />}
							{t(rel === 'prev' ? 'file.previousFile' : 'file.nextFile')}
							{rel === 'next' && <Icon name="chevron-right" class="ln-i-sm ln-flip-rtl" />}
						</span>
						<span class="ln-path">
							<bdi>{file?.path}</bdi>
						</span>
					</a>
				);
			})}
		</nav>
	);
}
