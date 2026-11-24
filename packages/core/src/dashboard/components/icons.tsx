import type { createTranslator } from '../../i18n/format.ts';
import type { StatusLocalizationEntry } from '../../status/types.ts';
import type { RawHtml } from '../html.ts';

// The end of each icon's `<symbol>`, from its paint attributes on.
const icons = {
	github:
		'fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"></path>',
	gitlab:
		'fill="currentColor"><path transform="scale(.6667)" d="m23.6004 9.5927-.0337-.0862L20.3.9814a.851.851 0 0 0-.3362-.405.8748.8748 0 0 0-.9997.0539.8748.8748 0 0 0-.29.4399l-2.2055 6.748H7.5375l-2.2057-6.748a.8573.8573 0 0 0-.29-.4412.8748.8748 0 0 0-.9997-.0537.8585.8585 0 0 0-.3362.4049L.4332 9.5015l-.0325.0862a6.0657 6.0657 0 0 0 2.0119 7.0105l.0113.0087.03.0213 4.976 3.7264 2.462 1.8633 1.4995 1.1321a1.0085 1.0085 0 0 0 1.2197 0l1.4995-1.1321 2.4619-1.8633 5.006-3.7489.0125-.01a6.0682 6.0682 0 0 0 2.0094-7.003z"></path>',
	chevron:
		'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"></path>',
	sort: 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 6l3-3 3 3M5 10l3 3 3-3"></path>',
	'sort-asc':
		'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V3M4 7l4-4 4 4"></path>',
	'sort-desc':
		'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v10M4 9l4 4 4-4"></path>',
	'theme-system':
		'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.75" y="2.5" width="12.5" height="8.5" rx="1.5"></rect><path d="M5.5 13.75h5M8 11v2.75"></path>',
	'theme-light':
		'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="3"></circle><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"></path>',
	'theme-dark':
		'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z"></path>',
	'status-up-to-date':
		'><circle cx="8" cy="8" r="7" fill="currentColor"></circle><path style="stroke: var(--ln-color-on-up-to-date)" d="M4.8 8.3l2.1 2.1 4.3-4.6" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path>',
	'status-outdated':
		'><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.8"></circle><path d="M8 4.8V8l2.3 1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path>',
	'status-missing':
		'><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2.6 2.2"></circle>',
	search:
		'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"></circle><path d="M10.5 10.5L14 14"></path>',
	'chevron-right':
		'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5L10.5 8 6 12.5"></path>',
	'chevron-left':
		'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5L5.5 8 10 12.5"></path>',
	file: 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4 1.8h5l3 3v9.4H4z M9 1.8v3h3"></path>',
	history:
		'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2.5v3.3h3.3M2.3 5.8A6 6 0 1 1 2 8.6M8 4.8V8l2.3 1.5"></path>',
	localization:
		'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 3.5h8M5.5 1.5v2M8 3.5C7.3 6.3 5 8.6 2 9.8M3.2 3.5c.6 2 2 3.6 3.9 4.6M14.5 14.2L11.2 7l-3.3 7.2M9 11.8h4.4"></path>',
	dictionary:
		'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 2.5c-1.6 0-2 .8-2 2v1.5c0 1-.6 1.5-1.5 1.5.9 0 1.5.5 1.5 1.5v1.5c0 1.2.4 2 2 2M10 2.5c1.6 0 2 .8 2 2v1.5c0 1 .6 1.5 1.5 1.5-.9 0-1.5.5-1.5 1.5v1.5c0 1.2-.4 2-2 2"></path>',
	pen: 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 2.5l3 3L6 13H3v-3z"></path>',
	warning:
		'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2l6.5 11.5h-13z"></path><path d="M8 6.5v3M8 11.8v.1"></path>',
	copy: 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"></rect><path d="M10.5 3.5V3A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5"></path>',
	check:
		'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.2 3L13 4.5"></path>',
};

/**
 * Page styles don't reach into the sprite, so icons are painted by their own attributes and the
 * page's CSS variables.
 */
export function sprite() {
	return `<svg xmlns="http://www.w3.org/2000/svg">${Object.entries(icons)
		.map(([id, symbol]) => `<symbol id="ln-icon-${id}" viewBox="0 0 16 16" ${symbol}</symbol>`)
		.join('')}</svg>\n`;
}

export function Icon({
	name,
	class: className,
	label,
	size = 16,
}: {
	name: keyof typeof icons;
	class?: string | undefined;
	label?: string | RawHtml | undefined;
	size?: number;
}) {
	return (
		<svg
			class={className || undefined}
			width={size}
			height={size}
			role={label ? 'img' : undefined}
			aria-label={label || undefined}
			aria-hidden={label ? undefined : 'true'}
		>
			<use href={`#ln-icon-${name}`} />
		</svg>
	);
}

export function StatusIcon({
	t,
	status,
	class: className,
}: {
	t: ReturnType<typeof createTranslator>['t'];
	status: StatusLocalizationEntry['status'];
	class: string;
}) {
	return (
		<Icon
			name={`status-${status}`}
			class={`${className} ln-c-${status}`}
			label={t(`status.${status}`)}
		/>
	);
}

export function StatusPill({
	t,
	status,
}: {
	t: ReturnType<typeof createTranslator>['t'];
	status: StatusLocalizationEntry['status'];
}) {
	return (
		<span class={`ln-pill ln-pill-${status}`}>
			<Icon name={`status-${status}`} class={`ln-i-sm ln-c-${status}`} />
			{t(`status.${status}`)}
		</span>
	);
}
