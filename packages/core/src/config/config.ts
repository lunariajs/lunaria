import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJiti } from 'jiti';
import { ConfigNotFound, ConfigValidationError } from '../errors/errors.ts';
import { LunariaPreSetupSchema } from '../integrations/schema.ts';
import type { CompleteLunariaUserConfig } from '../integrations/types.ts';
import { exists, parseWithFriendlyErrors } from '../utils/utils.ts';
import { LunariaConfigSchema } from './schema.ts';
import type { LunariaUserConfig } from './types.ts';

/**
 * Paths to search for the Lunaria config file,
 * sorted by how likely they're to appear.
 */
const configPaths = Object.freeze([
	'lunaria.config.mjs',
	'lunaria.config.js',
	'lunaria.config.ts',
	'lunaria.config.mts',
	'lunaria.config.cjs',
	'lunaria.config.cts',
]);

/**
 * Finds the first `lunaria.config.*` file in the current working directory and returns its path.
 * When a custom path is specified, it is used instead as long as the file exists.
 */
export async function findConfigPath(customPath?: string) {
	for (const path of customPath ? [customPath] : configPaths) {
		const resolvedPath = resolve(path);
		if (await exists(resolvedPath)) {
			return resolvedPath;
		}
	}

	return undefined;
}

/** Checks if a path is one of the `lunaria.config.*` files found automatically in the current working directory. */
export function isDefaultConfigPath(path: string) {
	return configPaths.some((configPath) => resolve(configPath) === resolve(path));
}

/**
 * Loads a CJS/ESM `lunaria.config.*` file from the root of the current working directory,
 * or from the specified path.
 */
export async function loadConfig(customPath?: string) {
	const path = await findConfigPath(customPath);
	if (!path) {
		throw new Error(customPath ? ConfigNotFound.message(customPath) : ConfigNotFound.message());
	}

	const jiti = createJiti(import.meta.url, {
		// Bun would load components with its own JSX settings, often React's.
		tryNative: false,
		// A dev server loads the config again after a change.
		moduleCache: false,
		jsx: { runtime: 'automatic', importSource: '@lunariajs/core', throwIfNamespace: false },
		alias: {
			'@lunariajs/core/jsx-runtime': fileURLToPath(
				new URL(`../jsx/jsx-runtime${extname(import.meta.url)}`, import.meta.url),
			),
		},
	});
	const mod = await jiti.import(path, { default: true });
	if (mod instanceof Error) {
		throw mod;
	}

	return validateInitialConfig(mod as LunariaUserConfig);
}

/** Validates the Lunaria config before the integrations' setup hook have run. */
export function validateInitialConfig(config: LunariaUserConfig) {
	return parseWithFriendlyErrors(LunariaPreSetupSchema, config, (issues) =>
		ConfigValidationError.message(issues),
	);
}

/** Validates the Lunaria config after all the integrations' setup hook have run. */
export function validateFinalConfig(config: CompleteLunariaUserConfig) {
	return parseWithFriendlyErrors(LunariaConfigSchema, config, (issues) =>
		ConfigValidationError.message(issues),
	);
}
