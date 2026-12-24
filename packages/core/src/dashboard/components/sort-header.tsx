import type { RawHtml } from '../html.ts';
import { Icon } from './icons.tsx';

/** `by` is the `data-` attribute to sort by. */
export function SortHeader({
	by,
	class: className,
	label,
}: {
	by: string;
	class: string;
	label: RawHtml;
}) {
	return (
		<div role="columnheader" class={className} aria-sort="none" data-sort={by}>
			<button class="ln-sort" type="button">
				{label}
				<SortIcons />
			</button>
		</div>
	);
}

export function SortIcons() {
	return (
		<>
			<Icon name="sort" class="ln-i-sm ln-sort-none" />
			<Icon name="sort-asc" class="ln-i-sm ln-sort-asc" />
			<Icon name="sort-desc" class="ln-i-sm ln-sort-desc" />
		</>
	);
}
