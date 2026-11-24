/**
 * A new file starts as a copy of its source. Counts the source's paragraphs of prose that a draft
 * still has word for word.
 */
export function countUnlocalized(source: string) {
	const paragraphs: string[] = [];
	const lines: string[] = [];
	let inFrontmatter = false;
	let inCode = false;

	for (const [index, line] of [...source.split('\n'), ''].entries()) {
		const text = line.trim();

		if (text === '---' && (index === 0 || inFrontmatter)) {
			inFrontmatter = !inFrontmatter;
			continue;
		}

		if (inFrontmatter) continue;
		if (text.startsWith('```')) inCode = !inCode;

		if (
			inCode ||
			text === '' ||
			text.startsWith('```') ||
			text.startsWith(':::') ||
			/^import\s/.test(text)
		) {
			if (lines.length > 0) paragraphs.push(lines.splice(0).join(' ').replace(/\s+/g, ' '));
		} else {
			lines.push(text);
		}
	}

	const prose = paragraphs.filter(
		(paragraph) =>
			// Component tags, comments, tables and code don't need localizing.
			!/^[<{|]/.test(paragraph) &&
			(paragraph.replace(/`[^`]*`|<[^>]*>|\{[^}]*\}/g, ' ').match(/\p{L}{3,}/gu) ?? []).length >= 2,
	);

	return (draft: string) => {
		const flatDraft = draft.replace(/\s+/g, ' ');
		return prose.filter((paragraph) => flatDraft.includes(paragraph)).length;
	};
}

/**
 * A JSON dictionary is sent whole, with the edited keys in place. Other formats would lose their
 * comments or code, so only the edited keys are sent, as JSON, unless the format has a serializer.
 */
export function formatKeys({
	path,
	contents,
	edits,
}: {
	path: string;
	contents: string | undefined;
	edits: { key: string[]; text: string }[];
}) {
	const whole = path.endsWith('.json');
	const dictionary = whole && contents !== undefined ? JSON.parse(contents) : {};
	const indent = (whole && contents?.match(/\n([ \t]+)"/)?.[1]) || '  ';

	for (const { key, text } of edits) {
		const keyName = key.at(-1) ?? '';
		const parent = key.slice(0, -1).reduce((object, name) => {
			if (typeof object[name] !== 'object' || object[name] === null) object[name] = {};
			return object[name];
		}, dictionary);

		// Emptying a text removes its key from the file.
		if (whole && text === '') delete parent[keyName];
		else parent[keyName] = text;
	}

	return { whole, text: `${JSON.stringify(dictionary, null, indent)}\n` };
}
