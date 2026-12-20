/**
 * Entries are mostly separated by blank lines, but a comment, a context or a message after a
 * translation also starts the next one. Lines are counted from 0.
 */
export function readEntries(contents: string) {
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

/** Escaped bytes, like `\303\251`, are read together as UTF-8. */
export function fieldText(field: { lines: string[] } | undefined) {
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
