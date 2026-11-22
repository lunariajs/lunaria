/**
 * Returns the entries of a PO file, each with its comments and its fields. A field keeps the lines
 * of its string, which can go on over several lines. Entries are mostly separated by blank lines,
 * but a comment, a context or a message after a translation also starts the next one.
 */
export function readEntries(contents: string) {
	const entries: { comments: string[]; fields: Map<string, string[]> }[] = [];
	let entry: (typeof entries)[number] | undefined;
	let field: string[] | undefined;

	// Trimming also takes out the carriage returns of Windows line endings.
	for (const line of contents.split('\n').map((line) => line.trim())) {
		// Only a field's line starts with "m", so the others skip the pattern.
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
			entry = { comments: [], fields: new Map() };
			entries.push(entry);
		}

		if (name) {
			field = [line];
			entry.fields.set(name, field);
		} else if (line.startsWith('"')) {
			field?.push(line);
		} else {
			entry.comments.push(line);
			field = undefined;
		}
	}

	return entries;
}

/**
 * Returns the text of a field, joined across its lines, with its C escapes like `\n` read. Escaped
 * bytes, like `\303\251`, are read together as UTF-8.
 */
export function fieldText(lines: string[] | undefined) {
	if (!lines) return undefined;

	const text = lines
		.map((line) => line.slice(line.indexOf('"') + 1, line.lastIndexOf('"')))
		.join('');

	// Most texts have no escapes, so they skip the pattern.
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
