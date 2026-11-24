import { setUpActionBar } from './actionbar.ts';
import { countUnlocalized } from './draft.ts';
import { formatText } from './text.ts';

const source = document.querySelector<HTMLElement>('.ln-src');
const copySource = document.querySelector<HTMLElement>('[data-copy]');

if (source) {
	// A run of added and removed lines is one change.
	const changes = [...source.querySelectorAll<HTMLElement>('.ln-add, .ln-del')].filter(
		(line) => !line.previousElementSibling?.matches('.ln-add, .ln-del'),
	);
	const position = document.querySelector<HTMLElement>('[data-of]');
	let current = 0;

	const showChange = (behavior: ScrollBehavior) => {
		const line = changes[current];
		if (!line) return;

		source.scrollTo({
			top:
				line.getBoundingClientRect().top -
				source.getBoundingClientRect().top +
				source.scrollTop -
				24,
			behavior,
		});

		if (position) {
			position.textContent = formatText(position.dataset.of, {
				current: current + 1,
				total: changes.length,
			});
		}
	};

	// An outdated file opens at its first change.
	showChange('auto');

	for (const button of document.querySelectorAll<HTMLElement>('[data-step]')) {
		button.style.display = '';
		button.addEventListener('click', () => {
			current = (current + Number(button.dataset.step) + changes.length) % changes.length;
			showChange(matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
		});
	}

	if (copySource && navigator.clipboard) {
		const icon = copySource.querySelector('use');
		const label = copySource.title;

		const show = (name: string, text: string) => {
			// Only the name of the icon in the sprite changes.
			icon?.setAttribute(
				'href',
				(icon.getAttribute('href') ?? '').replace(/#.*/, `#ln-icon-${name}`),
			);
			copySource.title = text;
			copySource.setAttribute('aria-label', text);
		};

		copySource.style.display = '';
		copySource.addEventListener('click', async () => {
			try {
				await navigator.clipboard.writeText(sourceText(source));
				show('check', copySource.dataset.copy ?? '');
				setTimeout(() => show('copy', label), 2000);
			} catch {
				// The page may not be allowed to write to the clipboard.
			}
		});
	}
}

const editor = document.querySelector<HTMLTextAreaElement>('#tr-editor');
const bar = document.querySelector<HTMLElement>('.ln-actionbar');

if (editor && source && editor.dataset.fromSource !== undefined) {
	editor.defaultValue = `${sourceText(source)}${editor.dataset.fromSource ? '\n' : ''}`;
}

if (editor && bar) {
	// With `\n` line breaks, like the editor's value.
	const opening = editor.defaultValue.replace(/\r\n?/g, '\n');
	const unlocalized = bar.dataset.new === undefined ? undefined : countUnlocalized(opening);
	const still = bar.querySelector<HTMLElement>('[data-still]');

	// Only for phones whose browser doesn't support `field-sizing`.
	const growsByHand = CSS.supports('field-sizing', 'content')
		? undefined
		: matchMedia('(max-width: 600px), (max-height: 500px) and (pointer: coarse)');

	// The text the draft started from, to tell when the file changed since.
	let draftFrom = opening;

	const actionBar = setUpActionBar(bar, {
		text: () => editor.value,
		select: () => {
			editor.focus();
			editor.select();
		},
		discard: () => {
			editor.value = opening;
			draftFrom = opening;
			render();
			editor.focus();
		},
	});

	const render = () => {
		const draft = editor.value;
		const stillCount = unlocalized?.(draft) ?? 0;

		actionBar?.update({
			dirty: draft !== opening,
			canSend:
				draft.trim() !== '' &&
				// A new file starts as the source's text, which isn't a localization yet.
				(bar.dataset.new === undefined
					? draft !== opening
					: draft.replace(/\s+/g, ' ').trim() !== opening.replace(/\s+/g, ' ').trim()),
			stale: draftFrom !== opening,
		});

		if (still?.firstElementChild) {
			still.style.display = stillCount > 0 ? '' : 'none';
			still.firstElementChild.textContent = formatText(still.dataset.still, { count: stillCount });
		}

		if (growsByHand?.matches) {
			editor.style.height = 'auto';
			editor.style.height = `${editor.scrollHeight}px`;
		}
	};

	const stored = actionBar?.load();
	if (typeof stored?.text === 'string') {
		editor.value = stored.text;
		if (typeof stored.from === 'string') draftFrom = stored.from;
	}

	// The draft was merged.
	if (editor.value === opening) {
		draftFrom = opening;
		actionBar?.save(undefined);
	}

	editor.addEventListener('input', () => {
		if (editor.value === opening) draftFrom = opening;
		actionBar?.save(editor.value === opening ? undefined : { text: editor.value, from: draftFrom });
		render();
	});

	editor.addEventListener('keydown', (event) => actionBar?.sendOnKey(event));
	render();
}

// Leaves out removed lines and the text for screen readers.
function sourceText(lines: HTMLElement) {
	return [...lines.querySelectorAll(':scope > :not(.ln-del)')]
		.map((line) =>
			[...line.childNodes]
				.filter((node) => !(node instanceof Element && node.matches('.ln-sr')))
				.map((node) => node.textContent)
				.join(''),
		)
		.join('\n');
}
