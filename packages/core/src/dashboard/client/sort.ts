export interface Sort {
	key: string;
	descending: boolean;
}

const textKeys = ['lang', 'path'];

/** Sorts the rows of a table by its columns with `data-sort`, and keeps the sort in the URL. */
export function setUpSort(
	table: Element,
	show: (sorted: (rows: HTMLElement[]) => HTMLElement[]) => void,
) {
	const headers = [...table.querySelectorAll<HTMLElement>('[data-sort]')];

	const apply = (sort: Sort) => {
		for (const header of headers) {
			header.setAttribute(
				'aria-sort',
				header.dataset.sort !== sort.key ? 'none' : sort.descending ? 'descending' : 'ascending',
			);
		}

		show((rows) => sortRows(rows, sort));
	};

	const initialSort = readSort(
		location.search,
		headers.map((header) => header.dataset.sort ?? ''),
	);
	if (initialSort) apply(initialSort);

	for (const header of headers) {
		header.querySelector('button')?.addEventListener('click', () => {
			const key = header.dataset.sort ?? '';
			const current = header.getAttribute('aria-sort');
			const sort = {
				key,
				// Text sorts from A to Z first, numbers and dates from the largest.
				descending: current === 'none' ? !textKeys.includes(key) : current === 'ascending',
			};

			history.replaceState(
				null,
				'',
				`${location.pathname}${writeSort(location.search, sort)}${location.hash}`,
			);
			apply(sort);
		});
	}
}

export function readSort(search: string, keys: string[]) {
	const params = new URLSearchParams(search);
	const key = params.get('sort') ?? '';
	if (!keys.includes(key)) return undefined;

	return { key, descending: params.get('dir') === 'desc' };
}

export function writeSort(search: string, sort: Sort) {
	const params = new URLSearchParams(search);
	params.delete('sort');
	params.delete('dir');
	params.set('sort', sort.key);
	params.set('dir', sort.descending ? 'desc' : 'asc');

	return `?${params}`;
}

export function sortRows(rows: HTMLElement[], { key, descending }: Sort) {
	const isText = textKeys.includes(key);

	return [...rows].sort((a, b) => {
		const first = a.dataset[key] ?? '';
		const second = b.dataset[key] ?? '';
		const order = isText ? first.localeCompare(second) : Number(first) - Number(second);

		return descending ? -order : order;
	});
}
