import type { Dictionary, DictionaryFormat } from '@lunariajs/core';

/**
 * Only writes the texts that changed, and keeps the rest of the file as it is. A new file starts as
 * its source.
 * The dashboard runs this function in the browser from its source alone, so it has its own copy of
 * `readEntries()` and `fieldText()` from `entries.ts`, which it can't import. Keep them the same.
 */
export function serialize({
	dictionary,
	contents,
	source,
}: Parameters<NonNullable<DictionaryFormat['serialize']>>[0]) {
	const isNew = contents === undefined;
	const file = contents ?? source;
	const lines = file.split(/\r?\n/);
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

			// The other plural forms are kept, unless they are empty or the file is new.
			if (name.startsWith('msgstr') && (isFirst || isNew || (text && !fieldText(translation)))) {
				changes.push({
					from: translation.at,
					to: translation.at + translation.lines.length,
					lines: field(name, text ?? ''),
				});
			}
		}

		// An edited text is no longer fuzzy, so its old message (`#|`) goes too.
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

		// A new message goes after the one before it in the source.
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
		const at = anchor ? anchor.end + 1 : lines.at(-1) === '' ? lines.length - 1 : lines.length;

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

	// From the end, so the line numbers of the other changes still hold.
	for (const { from, to, lines: added } of changes
		.sort((a, b) => a.from - b.from || a.to - b.to)
		.reverse()) {
		lines.splice(from, to - from, ...added);
	}

	return lines.join(file.includes('\r\n') ? '\r\n' : '\n');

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

	/** Splits a text at its line breaks, as gettext does. */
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

		// Trimming also takes out the carriage returns of Windows line endings.
		for (const [index, line] of contents
			.split('\n')
			.map((line) => line.trim())
			.entries()) {
			// Only the lines of fields start with "m". The others skip the pattern, which is slow.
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
