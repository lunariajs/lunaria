import { matchesFilters, setUpFolders, setUpListToolbar } from './filters.ts';
import { setUpSort } from './sort.ts';

const toolbar = document.querySelector<HTMLElement>('.ln-toolbar');
const table = document.querySelector<HTMLElement>('.ln-ft');

if (toolbar && table) {
	const rows = [...table.querySelectorAll<HTMLElement>('[data-in]')];
	const groups = new Map<string, HTMLElement[]>();
	const folders = setUpFolders(table, toolbar.dataset.showAll);

	for (const row of rows) {
		const name = row.dataset.in ?? '';
		const group = groups.get(name);

		if (group) group.push(row);
		else groups.set(name, [row]);
	}

	const list = setUpListToolbar(toolbar, table, {
		total: rows.length,
		show: (filters) => {
			const matching: HTMLElement[] = [];

			for (const [name, inFolder] of groups) {
				const folderMatching = inFolder.filter((row) => matchesFilters(row.dataset, filters));
				matching.push(...folderMatching);

				// Folders with outdated files start open, and so do all of them with a status filter.
				const limit = folders.show(
					name,
					folderMatching.length,
					filters,
					filters.status !== '' || folderMatching.some((row) => row.dataset.status === 'outdated'),
				);
				const shown = new Set(folderMatching.slice(0, limit));

				for (const row of inFolder) row.style.display = shown.has(row) ? '' : 'none';
			}

			// The pages of the files link back to this list, and to the files next to theirs in it.
			try {
				const files = matching.map((row) => {
					const link = row.querySelector('a');
					return { href: link?.href, path: link?.textContent };
				});
				localStorage.setItem('lunaria-list', JSON.stringify({ search: location.search, files }));
			} catch {}

			return matching.length;
		},
	});

	setUpSort(table, (sorted) => {
		for (const [name, group] of groups) {
			const sortedGroup = sorted(group);

			groups.set(name, sortedGroup);
			table.querySelector(`[data-more="${CSS.escape(name)}"]`)?.before(...sortedGroup);
		}

		list.update({});
	});

	table.addEventListener('click', (event) => {
		const changes = folders.click(event.target as Element, list.filters);
		if (changes) list.update(changes);
	});

	try {
		for (const row of rows) {
			const draft = row.querySelector<HTMLElement>('.ln-draft');
			if (draft && localStorage.getItem(`lunaria-draft:${row.dataset.draftFile}`) !== null) {
				draft.style.display = '';
			}
		}
	} catch {}
}
