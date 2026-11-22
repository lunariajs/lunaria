/**
 * Writes edited texts back as entries of a PO file. Only the edited entries are written, since a PO
 * file can't be written back whole without losing its comments and its header.
 *
 * The dashboard runs this function in the browser from its source alone, so it has its own copy of
 * `readEntries()` and `fieldText()` from `entries.ts`, which it can't import. Keep them the same.
 */
export function serialize({
	contents,
	edits,
}: {
	contents: string | undefined;
	edits: { key: string[]; text: string }[];
}) {
	const entries = readEntries(contents ?? '');

	return {
		whole: false,
		text: edits
			.map(({ key, text }) => {
				const context = key.length > 1 ? key[0] : undefined;
				const id = key.at(-1) ?? '';
				const fields =
					entries.find(
						({ fields }) =>
							fieldText(fields.get('msgid')) === id && fieldText(fields.get('msgctxt')) === context,
					)?.fields ?? new Map<string, string[]>();

				// A plural message keeps `msgid_plural` and its other forms, and the text becomes its
				// first form.
				const plural = fields.get('msgid_plural');
				const forms = [...fields].flatMap(([name, lines]) =>
					/^msgstr\[[1-9]\d*\]$/.test(name) ? lines : [],
				);

				return [
					...(context === undefined ? [] : [`msgctxt ${JSON.stringify(context)}`]),
					`msgid ${JSON.stringify(id)}`,
					...(plural
						? [...plural, `msgstr[0] ${JSON.stringify(text)}`, ...forms]
						: [`msgstr ${JSON.stringify(text)}`]),
					'',
				].join('\n');
			})
			.join('\n'),
	};

	function readEntries(contents: string) {
		const entries: { comments: string[]; fields: Map<string, string[]> }[] = [];
		let entry: (typeof entries)[number] | undefined;
		let field: string[] | undefined;

		for (const line of contents.split(/\r?\n/).map((line) => line.trim())) {
			const [, name] = /^(msgctxt|msgid|msgid_plural|msgstr(?:\[\d+\])?)\s+"/.exec(line) ?? [];
			const isTranslated = [...(entry?.fields.keys() ?? [])].some((key) =>
				key.startsWith('msgstr'),
			);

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

	function fieldText(lines: string[] | undefined) {
		const escapes: Record<string, string> = {
			a: '\x07',
			b: '\b',
			f: '\f',
			n: '\n',
			r: '\r',
			t: '\t',
			v: '\v',
		};

		return lines
			?.map((line) => line.slice(line.indexOf('"') + 1, line.lastIndexOf('"')))
			.join('')
			.replace(/(?:\\(?:[0-7]{1,3}|x[\da-fA-F]{1,2}))+|\\(.)/g, (bytes, character?: string) => {
				if (character !== undefined) return escapes[character] ?? character;

				const values = bytes
					.split('\\')
					.slice(1)
					.map((byte) =>
						byte.startsWith('x') ? Number.parseInt(byte.slice(1), 16) : Number.parseInt(byte, 8),
					);

				return new TextDecoder().decode(new Uint8Array(values));
			});
	}
}
