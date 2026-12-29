import type { Dictionary, DictionaryFormat } from '@lunariajs/core';
import { fieldText, readEntries } from './entries.ts';
import { serialize } from './serialize.ts';

/** Adds support for gettext PO and POT files. */
export default function gettext(): DictionaryFormat {
	return {
		name: 'gettext',
		extensions: ['.po', '.pot'],
		parse: (contents, path) => {
			const isTemplate = path.endsWith('.pot');
			const dictionary: Dictionary = {};
			// Ignores inherited names like `constructor`.
			const existing = (name: string) =>
				Object.hasOwn(dictionary, name) ? dictionary[name] : undefined;
			const clash = (name: string) =>
				`The gettext file \`${path}\` has a message \`${name}\` without a context and a context with the same name, which Lunaria can't tell apart. Rename one of them.`;

			for (const { comments, fields } of readEntries(contents)) {
				const msgid = fieldText(fields.get('msgid'));
				// Skips the header and obsolete messages.
				if (!msgid) continue;

				const forms = [...fields].flatMap(([name, field]) =>
					name.startsWith('msgstr') ? [fieldText(field)] : [],
				);
				const isFuzzy = comments.some(
					({ text }) => text.startsWith('#,') && text.split(/[\s,]+/).includes('fuzzy'),
				);

				// Fuzzy and incomplete messages still need localization.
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
