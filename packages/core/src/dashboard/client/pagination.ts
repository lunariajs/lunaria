const pager = document.querySelector('.ln-pager');

// Uses the list the file was opened from.
if (pager) {
	try {
		const { search, files } = JSON.parse(localStorage.getItem('lunaria-list') ?? '') as {
			search: string;
			files: { href: string; path: string }[];
		};
		const index = files.findIndex(({ href }) => href === `${location.origin}${location.pathname}`);

		if (index !== -1) {
			const listLink = [...document.querySelectorAll<HTMLAnchorElement>('.ln-crumbs a')].at(-1);
			if (listLink) listLink.search = search;

			for (const link of pager.querySelectorAll('a')) {
				const file = files[link.rel === 'prev' ? index - 1 : index + 1];

				link.style.display = file ? '' : 'none';
				if (file) {
					link.href = file.href;
					link.querySelector('.ln-path bdi')?.replaceChildren(file.path);
				}
			}
		}
	} catch {
		// Without a list, the links stay the same.
	}
}
