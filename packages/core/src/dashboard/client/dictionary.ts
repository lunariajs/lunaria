import type { DictionaryFormat } from '../../dictionaries/types.ts';
import { setUpActionBar } from './actionbar.ts';
import { formatKeys, nestTexts } from './draft.ts';
import { matchesFilters, setUpListToolbar } from './filters.ts';

const section = document.querySelector<HTMLElement>('[data-file]');
const toolbar = section?.querySelector<HTMLElement>('.ln-toolbar');
const table = section?.querySelector<HTMLElement>('.ln-kt');
const bar = section?.querySelector<HTMLElement>('.ln-actionbar');

if (section && toolbar && table && bar) {
	const keys = [...table.querySelectorAll<HTMLTextAreaElement>('.ln-field')].map((field) => {
		const row = field.closest<HTMLElement>('[role="row"]');

		return {
			field,
			row,
			id: field.dataset.key ?? '[]',
			// With `\n` line breaks, like the field's value.
			opening: field.defaultValue.replace(/\r\n?/g, '\n'),
			status: row?.dataset.status,
			path: row?.dataset.path,
			group: row?.dataset.in,
			note: row?.querySelector<HTMLElement>('.ln-warn'),
			tag: row?.querySelector<HTMLElement>('.ln-draft'),
			placeholders: [...(row?.querySelectorAll('[data-source] .ln-ph') ?? [])].map(
				(placeholder) => placeholder.textContent ?? '',
			),
		};
	});

	const groups = [...table.querySelectorAll<HTMLElement>('[data-group]')].map((element) => ({
		element,
		keys: keys.filter((key) => key.group === element.dataset.group),
	}));

	const copyText = section.querySelector<HTMLTextAreaElement>('[data-copy-text]');
	const edited = () => keys.filter((key) => key.field.value !== key.opening);
	const contents = section.querySelector('#ln-dictionary')?.textContent;
	const source = section.querySelector('#ln-source')?.textContent;
	const extraTexts = section.querySelector('#ln-extra')?.textContent;
	let serialize: DictionaryFormat['serialize'];
	try {
		if (section.dataset.format) serialize = (await import(section.dataset.format)).default;
	} catch {}

	const draftText = () => {
		const toText = (key: (typeof keys)[number]) => ({
			key: JSON.parse(key.id),
			text: key.field.value,
			hasEmpty: key.field.dataset.hasEmpty !== undefined,
		});

		if (serialize) {
			// Fails for a writer that uses something outside its own body, which only runs in Node.
			try {
				return serialize({
					path: section.dataset.file ?? '',
					lang: section.dataset.lang ?? '',
					dictionary: nestTexts([
						// An empty text only counts when the file already has it.
						...keys.map(toText).filter(({ text, hasEmpty }) => text !== '' || hasEmpty),
						...(extraTexts ? JSON.parse(extraTexts) : []),
					]),
					contents: contents ? JSON.parse(contents) : undefined,
					source: source ? JSON.parse(source) : '',
				});
			} catch {}
		}

		return formatKeys(edited().map(toText));
	};

	// The text each edited key started from, to tell when the file changed since.
	let draftFrom: Record<string, string> = {};

	const actionBar = setUpActionBar(bar, {
		text: draftText,
		select: () => {
			if (!copyText) return;
			copyText.value = draftText();
			copyText.style.display = '';
			copyText.focus();
			copyText.select();
		},
		discard: () => {
			for (const key of keys) {
				key.field.value = key.field.defaultValue;
				showKey(key);
			}
			draftFrom = {};
			showDraft(edited());
			keys[0]?.field.focus();
		},
	});

	const showKey = ({ field, opening, note, tag, placeholders }: (typeof keys)[number]) => {
		const lacking = placeholders.find(
			(placeholder) => field.value !== '' && !field.value.includes(placeholder),
		);

		if (tag) tag.style.display = field.value !== opening ? '' : 'none';
		if (note) {
			note.style.display = lacking ? '' : 'none';
			note.querySelector('.ln-ph')?.replaceChildren(lacking ?? '');
			if (lacking) field.setAttribute('aria-describedby', note.id);
			else field.removeAttribute('aria-describedby');
		}
	};

	const showDraft = (editedKeys: typeof keys) => {
		if (copyText) copyText.style.display = 'none';
		actionBar?.update({
			dirty: editedKeys.length > 0,
			canSend: editedKeys.length > 0,
			stale: editedKeys.some((key) => (draftFrom[key.id] ?? key.opening) !== key.opening),
		});
	};

	const stored = actionBar?.load();

	for (const key of keys) {
		const text = stored?.keys?.[key.id];
		if (typeof text === 'string') key.field.value = text;
		showKey(key);
	}

	if (typeof stored?.from === 'object' && stored.from !== null) draftFrom = stored.from;

	// The draft was merged.
	if (edited().length === 0) actionBar?.save(undefined);

	setUpListToolbar(toolbar, table, {
		total: keys.length,
		show: (filters) => {
			const matches = keys.map((key) =>
				matchesFilters(
					{ status: key.status, path: `${key.path} ${key.field.value.toLowerCase()}` },
					filters,
				),
			);

			for (const [index, { row }] of keys.entries()) {
				if (row) row.style.display = matches[index] ? '' : 'none';
			}

			for (const group of groups) {
				group.element.style.display = group.keys.some((key) => key.row?.style.display !== 'none')
					? ''
					: 'none';
			}

			return matches.filter(Boolean).length;
		},
	});

	// We don't filter again, so a key doesn't disappear while it's edited.
	table.addEventListener('input', (event) => {
		const key = keys.find(({ field }) => field === event.target);
		if (!key) return;

		const editedKeys = edited();

		draftFrom = Object.fromEntries(
			editedKeys.map(({ id, opening }) => [id, draftFrom[id] ?? opening]),
		);

		actionBar?.save(
			editedKeys.length === 0
				? undefined
				: {
						keys: Object.fromEntries(editedKeys.map(({ id, field }) => [id, field.value])),
						from: draftFrom,
					},
		);

		showKey(key);
		showDraft(editedKeys);
	});

	table.addEventListener('keydown', (event) => {
		if ((event.target as Element).matches('.ln-field')) actionBar?.sendOnKey(event);
	});

	showDraft(edited());
}
