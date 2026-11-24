const select = document.querySelector<HTMLSelectElement>('.ln-menu select');

if (select) {
	const system = matchMedia('(prefers-color-scheme: dark)');

	// The stylesheet only reads `data-theme`, so "System" sets it from the system's preference.
	const apply = () => {
		document.documentElement.dataset.theme =
			select.value === 'system' ? (system.matches ? 'dark' : 'light') : select.value;
	};

	// Another theme can be picked before this script loads.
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
