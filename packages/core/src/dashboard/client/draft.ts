import type { Dictionary } from '../../dictionaries/types.ts';

/** Counts the source's paragraphs of prose that a draft still has word for word. */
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

/** For a format that can't write its file. */
export function formatKeys(edits: { key: string[]; text: string }[]) {
	return `${JSON.stringify(nestTexts(edits), null, 2)}\n`;
}

/** A name can't be both a text and a group, so the first one to use it keeps it. */
export function nestTexts(texts: { key: string[]; text: string }[]) {
	const dictionary: Dictionary = {};

	for (const { key, text } of texts) {
		const name = key.at(-1) ?? '';
		const group = key.slice(0, -1).reduce<Dictionary | undefined>((group, name) => {
			const nested = group?.[name];
			if (!group || typeof nested === 'string') return undefined;
			if (typeof nested === 'object') return nested;

			const created: Dictionary = {};
			group[name] = created;
			return created;
		}, dictionary);

		if (group && typeof group[name] !== 'object') group[name] = text;
	}

	return dictionary;
}
