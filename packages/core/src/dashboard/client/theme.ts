const select = document.querySelector<HTMLSelectElement>('.ln-menu select');

if (select) {
	const system = matchMedia('(prefers-color-scheme: dark)');

	// The stylesheet only reads `data-theme`.
	const apply = () => {
		const systemTheme = system.matches ? 'dark' : 'light';

		document.documentElement.dataset.theme = select.value === 'system' ? systemTheme : select.value;
	};

	// The theme can change before this script loads.
	apply();

	select.addEventListener('change', () => {
		// Storage can be blocked.
		try {
			localStorage.setItem('lunaria-theme', select.value);
		} catch {}
		apply();
	});

	system.addEventListener('change', apply);
}
