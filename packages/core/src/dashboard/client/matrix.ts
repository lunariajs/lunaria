import { setUpFolders, setUpListToolbar } from './filters.ts';
import { compareRows, matchesRow, nextCell } from './grid.ts';
import { formatText } from './text.ts';

interface Row {
	element: HTMLElement;
	cells: HTMLElement[];
	statuses: string[];
}

interface FileRow extends Row {
	path: string;
	dictionary: string;
	disclosure: HTMLElement | null;
	keys: Row[];
	noKeys: HTMLElement | undefined;
}

const grid = document.querySelector<HTMLElement>('.ln-mx');
const toolbar = document.querySelector<HTMLElement>('.ln-toolbar');

if (grid && toolbar) {
	const columns = [...grid.querySelectorAll<HTMLElement>('[data-by]')];
	const fileColumn = grid.querySelector<HTMLElement>('.ln-first');
	const fileSort = fileColumn?.querySelector('button');
	const fileNote = fileColumn?.querySelector('.ln-meta');

	const cellsOf = (element: HTMLElement) => {
		const cells = [...element.querySelectorAll<HTMLElement>(':scope > [role="gridcell"]')];
		return { element, cells, statuses: cells.map((cell) => cell.dataset.s ?? '') };
	};

	const files: FileRow[] = [];
	const groups = new Map<string, typeof files>();
	const folders = setUpFolders(grid, toolbar.dataset.showAll);

	const folderCounts = new Map(
		[...grid.querySelectorAll<HTMLElement>('[data-folder]')].map((folder) => {
			const meta = folder.querySelector('.ln-meta');
			return [folder.dataset.folder ?? '', { meta, text: meta?.textContent ?? '' }];
		}),
	);

	const openDictionaries = new Set<string>();
	const sortParam = new URLSearchParams(location.search).get('by') ?? '';
	const rtl = getComputedStyle(grid).direction === 'rtl';
	let by =
		sortParam === 'outdated' || columns.some((column) => column.dataset.by === sortParam)
			? sortParam
			: 'name';

	// Rows only move or dim again when these change.
	let sortedBy: string | undefined;
	let dimmedFor: string | undefined;
	let active: HTMLElement | null = null;
	let wantedCol = 0;

	for (const element of grid.querySelectorAll<HTMLElement>(
		':scope > [data-path], :scope > [data-key-of], :scope > [data-no-keys]',
	)) {
		const file = files.at(-1);

		if (element.dataset.keyOf !== undefined) file?.keys.push(cellsOf(element));
		else if (element.dataset.noKeys !== undefined) {
			if (file) file.noKeys = element;
		} else {
			const row = {
				...cellsOf(element),
				path: element.dataset.path ?? '',
				dictionary: element.dataset.dictionary ?? '',
				disclosure: element.querySelector<HTMLElement>('.ln-disclosure'),
				keys: [],
				noKeys: undefined,
			};
			const group = groups.get(element.dataset.in ?? '');

			files.push(row);
			if (group) group.push(row);
			else groups.set(element.dataset.in ?? '', [row]);
		}
	}

	const sort = (scope: number) => {
		// `moveBefore` keeps focus where it's supported.
		const move =
			'moveBefore' in Element.prototype
				? (node: Element, before: Element) => grid.moveBefore(node, before)
				: (node: Element, before: Element) => grid.insertBefore(node, before);

		const order = scope >= 0 ? scope : by === 'outdated' ? 'outdated' : 'name';

		for (const [name, rows] of groups) {
			const more = grid.querySelector(`[data-more="${CSS.escape(name)}"]`);

			rows.sort((a, b) => compareRows(order, a, b));
			if (!more) continue;

			for (const row of rows) {
				for (const node of [row.element, ...row.keys.map((key) => key.element)]) move(node, more);
				if (row.noKeys) move(row.noKeys, more);
			}
		}

		for (const [index, column] of columns.entries()) {
			column.parentElement?.setAttribute('aria-sort', index === scope ? 'descending' : 'none');
			column.setAttribute(
				'aria-label',
				((index === scope ? grid.dataset.sortedBy : grid.dataset.sortBy) ?? '')
					.replace('{locale}', column.title)
					.replace('{lang}', column.dataset.by ?? ''),
			);
		}

		fileColumn?.setAttribute(
			'aria-sort',
			by === 'name' ? 'ascending' : by === 'outdated' ? 'other' : 'none',
		);
		fileSort?.setAttribute(
			'aria-label',
			(by === 'outdated' ? grid.dataset.sortOutdatedLabel : grid.dataset.sortNameLabel) ?? '',
		);

		if (fileNote) {
			if (by === 'name') fileNote.textContent = grid.dataset.sortName ?? '';
			else if (by === 'outdated') fileNote.textContent = grid.dataset.sortOutdated ?? '';
			else {
				fileNote.textContent =
					grid.dataset.sortLocale?.replace('{locale}', columns[scope]?.title ?? '') ?? '';
			}
		}
	};

	const list = setUpListToolbar(toolbar, grid, {
		total: files.length,
		show: (filters) => {
			const scope = columns.findIndex((column) => column.dataset.by === by);
			const query = filters.q.trim().toLowerCase();
			const filtering = query !== '' || filters.status !== '';
			const matching = new Set(
				files.filter(
					(row) =>
						row.path.includes(query) &&
						(matchesRow(row.statuses, filters.status, scope) ||
							row.keys.some((key) => matchesRow(key.statuses, filters.status, scope))),
				),
			);

			if (by !== sortedBy) {
				sortedBy = by;
				sort(scope);
			}

			if (`${filters.status} ${scope}` !== dimmedFor) {
				dimmedFor = `${filters.status} ${scope}`;
				for (const row of files.flatMap((file) => [file, ...file.keys])) {
					for (const [column, cell] of row.cells.entries()) {
						cell.classList.toggle(
							'ln-mx-dim',
							filters.status !== '' &&
								cell.dataset.s !== undefined &&
								(cell.dataset.s !== filters.status || (scope >= 0 && column !== scope)),
						);
					}
				}
			}

			for (const [name, rows] of groups) {
				const folderMatching = rows.filter((row) => matching.has(row));
				const folderCount = folderCounts.get(name);

				const limit = folders.show(name, folderMatching.length, filters, filtering);
				const shown = new Set(folderMatching.slice(0, limit));

				for (const row of rows) {
					const visible = shown.has(row);
					const open = openDictionaries.has(row.dictionary);
					const keysVisible = row.keys.map(
						(key) => visible && open && matchesRow(key.statuses, filters.status, scope),
					);

					row.element.style.display = visible ? '' : 'none';
					row.disclosure?.setAttribute('aria-expanded', String(open));

					for (const [index, key] of row.keys.entries()) {
						key.element.style.display = keysVisible[index] ? '' : 'none';
					}

					if (row.noKeys) {
						row.noKeys.style.display = visible && open && !keysVisible.includes(true) ? '' : 'none';
					}
				}

				if (folderCount?.meta) {
					folderCount.meta.textContent = filtering
						? formatText(toolbar.dataset.countOf, {
								count: folderMatching.length,
								total: rows.length,
							})
						: folderCount.text;
				}
			}

			// Keep the Tab stop on a visible cell.
			if (!active || active.closest<HTMLElement>('[role="row"]')?.style.display === 'none') {
				if (active) active.tabIndex = -1;
				active = grid.querySelector<HTMLElement>('[data-c]');
				if (active) active.tabIndex = 0;
			}

			return matching.size;
		},
		setting: {
			isSet: () => by !== 'name',
			clear: () => {
				by = 'name';
			},
			write: (params) => {
				params.delete('by');
				if (by !== 'name') params.set('by', by);
			},
		},
	});

	grid.addEventListener('click', (event) => {
		const target = event.target as Element;
		const column = target.closest<HTMLElement>('[data-by]');
		const dictionary = target.closest('.ln-disclosure')?.closest<HTMLElement>('[data-dictionary]')
			?.dataset.dictionary;
		const changes = folders.click(target, list.filters);

		if (column) by = by === column.dataset.by ? 'name' : (column.dataset.by ?? 'name');
		else if (fileSort?.contains(target)) by = by === 'outdated' ? 'name' : 'outdated';
		else if (dictionary !== undefined) {
			if (!openDictionaries.delete(dictionary)) openDictionaries.add(dictionary);
		} else if (!changes) return;

		list.update(changes ?? {});
	});

	// A locale link in the table above shows its outdated files here.
	document.querySelector('.ln-lt')?.addEventListener('click', (event) => {
		const lang = (event.target as Element)
			.closest('a[href="#files-h"]')
			?.closest<HTMLElement>('[data-lang]')?.dataset.lang;
		if (lang === undefined) return;

		by = lang;
		list.update({ q: '', status: 'outdated' });
	});

	// The grid is one Tab stop, and the arrow keys move between its cells.
	for (const cell of grid.querySelectorAll<HTMLElement>('[data-c]')) {
		cell.tabIndex = cell === active ? 0 : -1;
	}

	grid.addEventListener('focusin', (event) => {
		const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-c]');
		if (!cell) return;

		if (active) active.tabIndex = -1;
		active = cell;
		active.tabIndex = 0;
	});

	grid.addEventListener('keydown', (event) => {
		const here = (event.target as HTMLElement).closest<HTMLElement>('[data-c]');
		if (!here) return;

		const gridRows = [...grid.querySelectorAll<HTMLElement>(':scope > [role="row"]')].filter(
			(row) => row.style.display !== 'none',
		);

		const cells = gridRows.flatMap((row, index) =>
			[...row.querySelectorAll<HTMLElement>('[data-c]')].map((element) => ({
				element,
				row: index,
				col: Number(element.dataset.c),
			})),
		);

		// Moving up or down keeps the column, even through rows that don't have it.
		const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
		if (!vertical) wantedCol = Number(here.dataset.c);

		const from = cells.findIndex((cell) => cell.element === here);
		const targetIndex = nextCell(cells, from, event.key, wantedCol, rtl);
		const target = targetIndex === undefined ? undefined : cells[targetIndex];
		if (!target) return;

		event.preventDefault();
		target.element.focus();
		if (!vertical) wantedCol = target.col;
	});
}
