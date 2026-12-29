import type { Dictionary } from '../../dictionaries/types.ts';

/** Counts the source paragraphs that are still in a draft. */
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
			// Components, comments and tables don't need localization.
			!/^[<{|]/.test(paragraph) &&
			(paragraph.replace(/`[^`]*`|<[^>]*>|\{[^}]*\}/g, ' ').match(/\p{L}{3,}/gu) ?? []).length >= 2,
	);

	return (draft: string) => {
		const flatDraft = draft.replace(/\s+/g, ' ');
		return prose.filter((paragraph) => flatDraft.includes(paragraph)).length;
	};
}

/** Used if the format can't write files. */
export function formatKeys(edits: { key: string[]; text: string }[]) {
	return `${JSON.stringify(nestTexts(edits), null, 2)}\n`;
}

/** If a name is both a text and a group, the first one is kept. */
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
