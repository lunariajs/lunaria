import { sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StarlightPlugin } from '@astrojs/starlight/types';
import lunariaAstro, { type LunariaAstroOptions } from '@lunariajs/astro';

export interface LunariaStarlightOptions {
	notice?: LunariaAstroOptions['notice'] | false;
	route?: LunariaAstroOptions['route'];
}

/** Adds Lunaria to your Starlight site. */
export default function lunaria(options: LunariaStarlightOptions = {}): StarlightPlugin {
	const { notice, route } = options;

	return {
		name: '@lunariajs/starlight',
		hooks: {
			'config:setup'({ config, updateConfig, addIntegration, useTranslations, logger }) {
				if (notice !== false) {
					if (config.components?.PageTitle) {
						logger.warn(
							'Your Starlight configuration overrides `PageTitle`, so Lunaria leaves it as it is. Render `@lunariajs/starlight/components/StarlightNotice.astro` in your override, with the `filePath` and `lang` of its page, to show the notice of outdated pages.',
						);
					} else {
						updateConfig({
							components: {
								...config.components,
								// Imported by path, so sites don't need this package.
								PageTitle: fileURLToPath(
									new URL('../src/components/PageTitle.astro', import.meta.url),
								)
									.split(sep)
									.join('/'),
							},
						});
					}
				}

				const uiStrings: Record<string, string> = {};
				for (const [key, locale] of Object.entries(config.locales ?? {})) {
					const lang = locale?.lang || key;
					const strings = useTranslations(lang).all() as Record<string, string | undefined>;
					const uiString = strings['lunaria.notice'];

					if (uiString !== undefined) uiStrings[lang] = uiString;
				}

				addIntegration(
					lunariaAstro({
						notice: typeof notice === 'string' ? notice : { ...uiStrings, ...notice },
						route,
					}),
				);
			},
		},
	};
}
