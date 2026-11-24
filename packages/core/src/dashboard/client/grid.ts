/** A status filter matches any locale, or only the sorted locale when sorting by one. */
export function matchesRow(statuses: string[], status: string, scope: number) {
	return status === '' || (scope < 0 ? statuses.includes(status) : statuses[scope] === status);
}

export function compareRows(
	by: 'name' | 'outdated' | number,
	a: { path: string; statuses: string[] },
	b: { path: string; statuses: string[] },
) {
	const rank = (statuses: string[]) => {
		if (by === 'name') return 0;
		// The files behind in the most locales come first.
		if (by === 'outdated') return -statuses.filter((status) => status !== 'up-to-date').length;

		return ['outdated', 'missing', 'up-to-date'].indexOf(statuses[by] ?? '');
	};

	return rank(a.statuses) - rank(b.statuses) || a.path.localeCompare(b.path);
}

export function nextCell(
	cells: { row: number; col: number }[],
	from: number,
	key: string,
	wantedCol: number,
	rtl: boolean,
) {
	const here = cells[from];
	if (!here) return undefined;

	if (key === 'ArrowLeft' || key === 'ArrowRight') {
		const col = here.col + ((key === 'ArrowRight') === rtl ? -1 : 1);
		const target = cells.findIndex((cell) => cell.row === here.row && cell.col === col);

		return target < 0 ? undefined : target;
	}

	if (key === 'Home' || key === 'End') {
		const target =
			key === 'Home'
				? cells.findIndex((cell) => cell.row === here.row)
				: cells.map((cell) => cell.row).lastIndexOf(here.row);

		return target === from ? undefined : target;
	}

	if (key === 'ArrowUp' || key === 'ArrowDown') {
		const rows = [...new Set(cells.map((cell) => cell.row))].sort((a, b) => a - b);
		const row = rows[rows.indexOf(here.row) + (key === 'ArrowDown' ? 1 : -1)];
		let target: number | undefined;

		// The cell closest to the column being walked down.
		for (const [index, cell] of cells.entries()) {
			if (cell.row !== row) continue;

			const best = target === undefined ? undefined : cells[target];
			if (!best || Math.abs(cell.col - wantedCol) < Math.abs(best.col - wantedCol)) target = index;
		}

		return target;
	}

	return undefined;
}
