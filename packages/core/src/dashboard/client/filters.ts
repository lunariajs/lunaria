import { formatText } from './text.ts';

interface Filters {
	q: string;
	status: string;
	/** The folders opened by hand. Without them, each folder uses its default. */
	folders: string[] | undefined;
}

export function readFilters(search: string) {
	const params = new URLSearchParams(search);
	const status = params.get('status') ?? '';

	return {
		q: params.get('q') ?? '',
		status: ['up-to-date', 'outdated', 'missing'].includes(status) ? status : '',
		folders: params.get('folders')?.split(',').filter(Boolean),
	};
}

export function writeFilters(search: string, filters: Filters) {
	const params = new URLSearchParams(search);

	for (const name of ['q', 'status', 'folders']) params.delete(name);

	if (filters.q) params.set('q', filters.q);
	if (filters.status) params.set('status', filters.status);
	if (filters.folders) params.set('folders', filters.folders.join(','));

	const query = params.toString().replaceAll('%2C', ',');
	return query ? `?${query}` : '';
}

export function matchesFilters(
	row: { status?: string | undefined; path?: string | undefined },
	filters: { q: string; status: string },
) {
	return (
		(!filters.status || row.status === filters.status) &&
		(row.path ?? '').includes(filters.q.trim().toLowerCase())
	);
}

export function setUpListToolbar(
	toolbar: HTMLElement,
	list: HTMLElement,
	page: {
		total: number;
		show: (filters: Filters) => number;
		/** Another setting of the page, like a sort, that the URL and Clear handle too. */
		setting?: { isSet: () => boolean; clear: () => void; write: (params: URLSearchParams) => void };
	},
) {
	const input = toolbar.querySelector('input');
	const statusButtons = [...toolbar.querySelectorAll<HTMLElement>('[data-status]')];
	const clear = toolbar.querySelector<HTMLElement>('[data-clear]');
	const count = toolbar.querySelector<HTMLElement>('.ln-count');
	const empty = list.querySelector<HTMLElement>('[data-empty]');

	const allCount = count?.textContent ?? '';
	let filters = readFilters(location.search);

	// There can already be a search from before this script loaded.
	if (input?.value) filters.q = input.value;

	const update = (changes: Partial<Filters>) => {
		filters = { ...filters, ...changes };

		const filtering = filters.q.trim() !== '' || filters.status !== '';
		const params = new URLSearchParams(location.search);

		page.setting?.write(params);
		history.replaceState(
			null,
			'',
			`${location.pathname}${writeFilters(`?${params}`, filters)}${location.hash}`,
		);

		const shown = page.show(filters);

		for (const button of statusButtons) {
			button.setAttribute('aria-pressed', String(button.dataset.status === filters.status));
		}

		if (input && input.value !== filters.q) input.value = filters.q;
		if (count) {
			count.textContent = filtering
				? formatText(toolbar.dataset.countOf, { count: shown, total: page.total })
				: allCount;
		}

		if (clear) clear.style.display = filtering || page.setting?.isSet() ? '' : 'none';
		if (empty) empty.style.display = shown === 0 ? '' : 'none';
	};

	input?.addEventListener('input', () => update({ q: input.value }));

	toolbar.addEventListener('click', (event) => {
		const button = (event.target as Element).closest<HTMLElement>('[data-status], [data-clear]');

		if (button?.dataset.status !== undefined) update({ status: button.dataset.status });
		else if (button) {
			page.setting?.clear();
			update({ q: '', status: '' });
		}
	});

	update({});

	return {
		get filters() {
			return filters;
		},
		update,
	};
}

/** A long folder shows its first 10 files until "Show all", unless only one or two would be hidden. */
export function setUpFolders(list: HTMLElement, showAll: string | undefined) {
	const rowsBy = (attribute: 'folder' | 'more') =>
		new Map(
			[...list.querySelectorAll<HTMLElement>(`[data-${attribute}]`)].map((row) => [
				row.dataset[attribute] ?? '',
				{ row, button: row.querySelector('button') },
			]),
		);

	const folders = rowsBy('folder');
	const mores = rowsBy('more');

	const unfolded = new Set<string>();

	return {
		show(name: string, matching: number, filters: Filters, opens: boolean) {
			const folder = folders.get(name);
			const more = mores.get(name);
			const searching = filters.q.trim() !== '';
			// Loose files have no folder row, so they always show.
			const open = !folder || searching || (filters.folders?.includes(name) ?? opens);
			const limit = searching || unfolded.has(name) || matching <= 12 ? matching : 10;
			const truncated = open && limit < matching;

			if (folder) {
				folder.row.style.display = matching > 0 ? '' : 'none';
				folder.button?.setAttribute('aria-expanded', String(open));
			}

			if (more) {
				more.row.style.display = truncated ? '' : 'none';
				if (more.button && truncated) {
					more.button.textContent = formatText(showAll, { count: matching });
				}
			}

			return open ? limit : 0;
		},
		click(target: Element, filters: Filters) {
			const button = target.closest('button');
			const folder = button?.closest<HTMLElement>('[data-folder]')?.dataset.folder;
			const more = button?.closest<HTMLElement>('[data-more]')?.dataset.more;

			if (folder !== undefined && button) {
				// The first choice keeps the other folders as they are.
				const chosen = new Set(
					filters.folders ??
						[...folders]
							.filter(([, other]) => other.button?.getAttribute('aria-expanded') === 'true')
							.map(([name]) => name),
				);

				if (button.getAttribute('aria-expanded') === 'true') chosen.delete(folder);
				else chosen.add(folder);

				return { folders: [...chosen] };
			}

			if (more !== undefined) {
				unfolded.add(more);
				return {};
			}

			return undefined;
		},
	};
}
