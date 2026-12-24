import type { Dictionary, DictionaryFormat } from '@lunariajs/core';

/**
 * Only changes the edited texts. New files start as a copy of the source.
 * Runs in the browser, so it has a copy of `readEntries()` and `fieldText()`. Keep them the same.
 */
export function serialize({
	dictionary,
	contents,
	source,
}: Parameters<NonNullable<DictionaryFormat['serialize']>>[0]) {
	const isNew = contents === undefined;
	const file = contents ?? source;
	const lines = file.split('\n');
	const entries = readEntries(file);
	const sourceEntries = readEntries(source);
	const sourceKeys = sourceEntries.map(keyOf);
	const entriesByKey = new Map(entries.map((entry) => [keyOf(entry), entry] as const).reverse());
	const texts = new Map<string, string>();
	addTexts(dictionary, []);
	const found = new Set<string>();
	const changes: { from: number; to: number; lines: string[] }[] = [];
	const pluralCount = Number(/nplurals\s*=\s*(\d+)/.exec(file)?.[1]);

	for (const entry of entries) {
		const key = keyOf(entry);
		if (!key) continue;

		found.add(key);
		const text = texts.get(key);
		const forms = [...entry.fields].flatMap(([name, field]) =>
			name.startsWith('msgstr') ? [fieldText(field)] : [],
		);
		const isFuzzy = entry.comments.some(
			({ text }) => text.startsWith('#,') && text.split(/[\s,]+/).includes('fuzzy'),
		);
		const current =
			isFuzzy || forms.length === 0 || forms.includes('') ? undefined : (forms[0] ?? '');

		if (!isNew && text === current) continue;

		for (const [name, translation] of entry.fields) {
			const isFirst = name === 'msgstr' || name === 'msgstr[0]';

			// Other plural forms are kept, unless they're empty or the file is new.
			if (name.startsWith('msgstr') && (isFirst || isNew || (text && !fieldText(translation)))) {
				changes.push({
					from: translation.at,
					to: translation.at + translation.lines.length,
					lines: field(name, text ?? ''),
				});
			}
		}

		// Edited texts are no longer fuzzy.
		if (!text) continue;

		for (const { at, text: comment } of entry.comments) {
			const flags = withoutFuzzy(comment);

			if (comment.startsWith('#|') || flags !== comment) {
				changes.push({
					from: at,
					to: at + 1,
					lines: flags && !comment.startsWith('#|') ? [flags] : [],
				});
			}
		}
	}

	for (const [id, text] of texts) {
		if (!text || found.has(id)) continue;

		const key: string[] = JSON.parse(id);

		// New messages follow the order of the source.
		const index = sourceKeys.indexOf(id);
		const model = sourceEntries[index];
		const anchor =
			sourceKeys
				.slice(0, Math.max(index, 0))
				.reverse()
				.map((before) => entriesByKey.get(before))
				.find(Boolean) ?? entries.at(-1);

		const [context, message = ''] = key.length > 1 ? key : [undefined, key[0]];
		const plural = model?.fields.get('msgid_plural');
		const forms =
			pluralCount ||
			[...(model?.fields.keys() ?? [])].filter((name) => name.startsWith('msgstr[')).length ||
			2;
		const endOfFile = lines.at(-1) === '' ? lines.length - 1 : lines.length;
		const at = anchor ? anchor.end + 1 : endOfFile;

		changes.push({
			from: at,
			to: at,
			lines: [
				'',
				...(model?.comments ?? []).flatMap(({ text: comment }) => {
					const flags = /^#[.:,]/.test(comment) ? withoutFuzzy(comment) : undefined;
					return flags ? [flags] : [];
				}),
				...(context === undefined ? [] : field('msgctxt', context)),
				...field('msgid', message),
				...(plural
					? [
							...plural.lines,
							...Array.from({ length: forms }, (_, form) => field(`msgstr[${form}]`, text)).flat(),
						]
					: field('msgstr', text)),
			],
		});
	}

	// Starting from the end keeps the line numbers correct.
	for (const { from, to, lines: added } of changes
		.sort((a, b) => a.from - b.from || a.to - b.to)
		.reverse()) {
		lines.splice(from, to - from, ...added);
	}

	return lines.join('\n');

	function addTexts(group: Dictionary, parents: string[]) {
		for (const [name, value] of Object.entries(group)) {
			if (typeof value === 'string') texts.set(JSON.stringify([...parents, name]), value);
			else addTexts(value, [...parents, name]);
		}
	}

	function keyOf(entry: ReturnType<typeof readEntries>[number]) {
		const message = fieldText(entry.fields.get('msgid'));
		const context = fieldText(entry.fields.get('msgctxt'));

		if (!message) return undefined;

		return JSON.stringify(context ? [context, message] : [message]);
	}

	/** Splits a text at its line breaks, like gettext does. */
	function field(name: string, text: string) {
		const quote = (part: string) =>
			`"${part
				.replace(/[\\"]/g, '\\$&')
				.replaceAll('\n', '\\n')
				.replaceAll('\r', '\\r')
				.replaceAll('\t', '\\t')}"`;
		const parts = text.split(/(?<=\n)(?=.)/s);

		return parts.length > 1 ? [`${name} ""`, ...parts.map(quote)] : [`${name} ${quote(text)}`];
	}

	function withoutFuzzy(comment: string) {
		if (!comment.startsWith('#,')) return comment;

		const flags = comment
			.slice(2)
			.split(',')
			.map((flag) => flag.trim())
			.filter((flag) => flag && flag !== 'fuzzy');

		return flags.length > 0 ? `#, ${flags.join(', ')}` : undefined;
	}

	function readEntries(contents: string) {
		const entries: {
			comments: { at: number; text: string }[];
			fields: Map<string, { at: number; lines: string[] }>;
			end: number;
		}[] = [];
		let entry: (typeof entries)[number] | undefined;
		let field: string[] | undefined;

		// Also removes Windows line endings.
		for (const [index, line] of contents
			.split('\n')
			.map((line) => line.trim())
			.entries()) {
			// Only fields start with "m", and the pattern is slow.
			const name = line.startsWith('m')
				? /^(msgctxt|msgid|msgid_plural|msgstr(?:\[\d+\])?)\s+"/.exec(line)?.[1]
				: undefined;
			const isTranslated = entry?.fields.has('msgstr') || entry?.fields.has('msgstr[0]');

			if (
				line === '' ||
				(isTranslated && (line.startsWith('#') || name === 'msgctxt' || name === 'msgid'))
			) {
				entry = undefined;
				field = undefined;
			}
			if (line === '') continue;

			if (!entry) {
				entry = { comments: [], fields: new Map(), end: 0 };
				entries.push(entry);
			}

			entry.end = index;

			if (name) {
				field = [line];
				entry.fields.set(name, { at: index, lines: field });
			} else if (line.startsWith('"')) {
				field?.push(line);
			} else {
				entry.comments.push({ at: index, text: line });
				field = undefined;
			}
		}

		return entries;
	}

	function fieldText(field: { lines: string[] } | undefined) {
		if (!field) return undefined;

		const text = field.lines
			.map((line) => line.slice(line.indexOf('"') + 1, line.lastIndexOf('"')))
			.join('');

		if (!text.includes('\\')) return text;

		const escapes: Record<string, string> = {
			a: '\x07',
			b: '\b',
			f: '\f',
			n: '\n',
			r: '\r',
			t: '\t',
			v: '\v',
		};

		return text.replace(
			/(?:\\(?:[0-7]{1,3}|x[\da-fA-F]{1,2}))+|\\(.)/g,
			(bytes, character?: string) => {
				if (character !== undefined) return escapes[character] ?? character;

				const values = bytes
					.split('\\')
					.slice(1)
					.map((byte) =>
						byte.startsWith('x') ? Number.parseInt(byte.slice(1), 16) : Number.parseInt(byte, 8),
					);

				return new TextDecoder().decode(new Uint8Array(values));
			},
		);
	}
}
