import { validateFinalConfig, validateInitialConfig } from '../config/config.ts';
import type { LunariaUserConfig } from '../config/types.ts';
import { UnsupportedIntegrationSelfUpdate } from '../errors/errors.ts';
import type { LunariaLogger } from '../logger/types.ts';
import type { CompleteLunariaUserConfig, LunariaSetupConfig } from './types.ts';

export async function runSetupHook(config: LunariaSetupConfig, logger: LunariaLogger) {
	let lunariaConfig = config;

	for (const integration of config.integrations ?? []) {
		const {
			name,
			hooks: { setup },
		} = integration;

		if (!setup) continue;

		await setup({
			config: lunariaConfig,
			updateConfig: (newConfig: Partial<LunariaUserConfig>) => {
				if ('integrations' in newConfig) {
					throw new Error(UnsupportedIntegrationSelfUpdate(name));
				}

				// Not all integrations will add the missing fields, so we need to parse
				// for a final Lunaria config only at the end.
				lunariaConfig = validateInitialConfig({
					...lunariaConfig,
					...newConfig,
				});
			},
			logger: logger.fork(name),
		});
	}

	return validateFinalConfig(lunariaConfig as CompleteLunariaUserConfig);
}
