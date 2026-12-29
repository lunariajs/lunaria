import { setUpSort } from './sort.ts';

const table = document.querySelector('.ln-lt');

if (table) {
	const [, ...rows] = table.querySelectorAll<HTMLElement>(':scope > [role="row"]');
	setUpSort(table, (sorted) => table.append(...sorted(rows)));
}
