import type { LunariaStatus } from './types.ts';

/** The status as written to `status.json`, without the contents of the files. */
export function serializeStatus(status: LunariaStatus) {
	return status.map(({ source, localizations, ...entry }) => {
		const { contents: _sourceContents, ...serializedSource } = source;

		return {
			...entry,
			source: serializedSource,
			localizations: localizations.map((localization) => {
				if (localization.status === 'missing') return localization;

				const { contents: _localizationContents, ...serializedLocalization } = localization;
				return serializedLocalization;
			}),
		};
	});
}
