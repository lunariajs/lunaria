import type { Dictionary, DictionaryFormat } from '@lunariajs/core';
import { fieldText, readEntries } from './entries.ts';
import { serialize } from './serialize.ts';

/** Reads gettext PO and POT files as Lunaria dictionaries. */
export default function gettext(): DictionaryFormat {
	return {
		name: 'gettext',
		extensions: ['.po', '.pot'],
		parse: (contents, path) => {
			// A template has no translations, so its texts are the messages themselves.
			const isTemplate = path.endsWith('.pot');
			const dictionary: Dictionary = {};
			// Only its own names, since every object also has some, like `constructor`.
			const existing = (name: string) =>
				Object.hasOwn(dictionary, name) ? dictionary[name] : undefined;
			// A message with a context is nested under it, so a message without one can't share its name.
			const clash = (name: string) =>
				`The gettext file \`${path}\` has a message \`${name}\` without a context and a context with the same name, which Lunaria can't tell apart. Rename one of them.`;

			for (const { comments, fields } of readEntries(contents)) {
				const msgid = fieldText(fields.get('msgid'));
				// The entry with no message is the header of the file, and one with no `msgid` only has
				// comments, like an obsolete message.
				if (!msgid) continue;

				const forms = [...fields].flatMap(([name, field]) =>
					name.startsWith('msgstr') ? [fieldText(field)] : [],
				);
				const isFuzzy = comments.some(
					({ text }) => text.startsWith('#,') && text.split(/[\s,]+/).includes('fuzzy'),
				);

				// A message that is fuzzy, or that lacks one of its plural forms, is yet to be translated.
				if (!isTemplate && (isFuzzy || forms.length === 0 || forms.includes(''))) continue;

				const text = isTemplate
					? msgid
					: (fieldText(fields.get('msgstr') ?? fields.get('msgstr[0]')) ?? '');
				const context = fieldText(fields.get('msgctxt')) ?? '';

				if (context === '') {
					if (typeof existing(msgid) === 'object') throw new Error(clash(msgid));

					dictionary[msgid] = text;
					continue;
				}

				const group = existing(context) ?? {};
				if (typeof group === 'string') throw new Error(clash(context));

				group[msgid] = text;
				dictionary[context] = group;
			}

			return dictionary;
		},
		serialize,
	};
}
