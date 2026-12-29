import type { RawHtml } from '../html.ts';

export function ProgressBar({
	counts,
	label,
	large = false,
}: {
	counts: { upToDate: number; outdated: number; total: number };
	label: string | RawHtml;
	large?: boolean;
}) {
	const width = (count: number) =>
		`${(counts.total ? (count / counts.total) * 100 : 0).toFixed(1)}%`;

	return (
		<div class={large ? 'ln-bar ln-bar-lg' : 'ln-bar'} role="img" aria-label={label}>
			<div class="ln-bar-up-to-date" style={`width: ${width(counts.upToDate)};`} />
			<div class="ln-bar-outdated" style={`width: ${width(counts.outdated)};`} />
		</div>
	);
}
