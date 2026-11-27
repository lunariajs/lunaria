import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJiti } from 'jiti';
import type { z } from 'zod';
import { ConfigNotFound, ConfigValidationError } from '../errors/errors.ts';
import { errorMap } from '../errors/zod-map.ts';
import type { CompleteLunariaUserConfig } from '../integrations/types.ts';
import { exists } from '../utils/utils.ts';
import { LunariaConfigSchema, LunariaPreSetupSchema } from './schema.ts';
import type { LunariaUserConfig } from './types.ts';

// Sorted by how likely they're to appear.
const configPaths = Object.freeze([
	'lunaria.config.mjs',
	'lunaria.config.js',
	'lunaria.config.ts',
	'lunaria.config.mts',
	'lunaria.config.cjs',
	'lunaria.config.cts',
]);

export async function findConfigPath(customPath?: string) {
	for (const path of customPath ? [customPath] : configPaths) {
		const resolvedPath = resolve(path);
		if (await exists(resolvedPath)) {
			return resolvedPath;
		}
	}

	return undefined;
}

export function isDefaultConfigPath(path: string) {
	return configPaths.some((configPath) => resolve(configPath) === resolve(path));
}

export async function loadConfig(customPath?: string) {
	const path = await findConfigPath(customPath);
	if (!path) {
		throw new Error(ConfigNotFound(customPath));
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

export function validateInitialConfig(config: LunariaUserConfig) {
	return parseWithFriendlyErrors(LunariaPreSetupSchema, config);
}

export function validateFinalConfig(config: CompleteLunariaUserConfig) {
	return parseWithFriendlyErrors(LunariaConfigSchema, config);
}

function parseWithFriendlyErrors<T extends z.ZodType>(schema: T, input: z.input<T>): z.output<T> {
	const parsedConfig = schema.safeParse(input, { error: errorMap, reportInput: true });

	if (!parsedConfig.success) {
		const issues = parsedConfig.error.issues.map((i) => `- ${i.message}`).join('\n');
		throw new Error(ConfigValidationError(issues));
	}

	return parsedConfig.data;
}
