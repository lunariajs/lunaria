export function setUpActionBar(
	bar: HTMLElement,
	page: {
		text: () => string;
		/** For when the text can't be copied. */
		select: () => void;
		discard: () => void;
	},
) {
	const hint = bar.querySelector<HTMLElement>('.ln-hint');
	const send = bar.querySelector<HTMLElement>('[data-role="send"]');
	const openLink = bar.querySelector<HTMLElement>('[data-role="open"]');
	const blockedNote = bar.querySelector<HTMLElement>('[data-blocked]');
	const draftLine = bar.querySelector<HTMLElement>('[data-draft]');
	const saved = bar.querySelector<HTMLElement>('[data-saved]');
	const discard = bar.querySelector<HTMLElement>('[data-role="discard"]');

	if (!hint || !send || !openLink || !blockedNote || !draftLine || !saved || !discard) {
		return undefined;
	}

	const key = `lunaria-draft:${bar.dataset.draftFile}`;
	const hintText = hint.textContent;
	const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
	const { lang } = document.documentElement;
	// English uses 24-hour times too, like most languages already do.
	const hourCycle = lang === 'en' ? 'h23' : undefined;

	const showBlocked = (blocked: boolean) => {
		blockedNote.style.display = blocked ? '' : 'none';
		openLink.style.display = blocked ? '' : 'none';
		send.classList.toggle('ln-btn-primary', !blocked);
	};

	let savedAt: number | undefined = Date.now();
	const save = (draft: object | undefined) => {
		savedAt = Date.now();
		try {
			if (draft) localStorage.setItem(key, JSON.stringify({ ...draft, time: savedAt }));
			else localStorage.removeItem(key);
		} catch {
			// Storage can be full or blocked.
			savedAt = undefined;
		}
	};
	const propose = async () => {
		if (send.getAttribute('aria-disabled') === 'true') return;

		const text = page.text();
		const url = bar.dataset.url ?? '';
		const prefilled = `${url}&value=${encodeURIComponent(text)}`;

		// A new file takes its text from the URL while it's short enough.
		if (bar.dataset.prefill !== undefined && encodeURIComponent(text).length <= 6000) {
			showBlocked(false);
			window.open(prefilled, '_blank', 'noopener');
			return;
		}

		try {
			await navigator.clipboard.writeText(text);
			showBlocked(false);
			window.open(url, '_blank', 'noopener');
		} catch {
			showBlocked(true);
			page.select();
		}
	};

	send.addEventListener('click', propose);
	discard.addEventListener('click', () => {
		save(undefined);
		page.discard();
	});

	send.title = isMac ? '⌘Enter' : 'Ctrl+Enter';
	for (const copyKey of bar.querySelectorAll('[data-copy-key]')) {
		copyKey.textContent = isMac ? '⌘C' : 'Ctrl+C';
	}

	return {
		load() {
			try {
				const stored = JSON.parse(localStorage.getItem(key) ?? 'null');
				savedAt = Number(stored?.time) || savedAt;
				return stored;
			} catch {
				return undefined;
			}
		},
		save,
		update({
			dirty,
			canSend,
			stale,
		}: {
			dirty: boolean;
			canSend: boolean;
			/** Whether the draft started from a different text than the page was built with. */
			stale: boolean;
		}) {
			const staleNote = bar.querySelector<HTMLElement>('[data-stale]');

			showBlocked(false);
			if (staleNote) staleNote.style.display = dirty && stale ? '' : 'none';
			bar.classList.toggle('ln-idle', !dirty);
			hint.textContent = canSend ? '' : hintText;
			send.setAttribute('aria-disabled', String(!canSend));
			draftLine.style.display = dirty ? '' : 'none';

			if (savedAt === undefined) {
				saved.textContent = '';
				return;
			}

			const time = new Date(savedAt);
			saved.textContent = (saved.dataset.saved ?? '').replace(
				'{time}',
				time.toDateString() === new Date().toDateString()
					? time.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', hourCycle })
					: time.toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short', hourCycle }),
			);
		},
		sendOnKey(event: KeyboardEvent) {
			// Not while an input method is composing, where Enter picks a candidate.
			if (
				(event.metaKey || event.ctrlKey) &&
				event.key === 'Enter' &&
				!event.isComposing &&
				event.keyCode !== 229
			) {
				event.preventDefault();
				propose();
			}
		},
	};
}
