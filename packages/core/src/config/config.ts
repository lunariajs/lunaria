import { existsSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJiti } from 'jiti';
import type { z } from 'zod';
import { ConfigNotFound, ConfigValidationError } from '../errors/errors.ts';
import { errorMap } from '../errors/zod-map.ts';
import { LunariaConfigSchema, LunariaPreSetupSchema } from './schema.ts';
import type { LunariaUserConfig } from './types.ts';

// Sorted by how common they are.
const configPaths = [
	'lunaria.config.mjs',
	'lunaria.config.js',
	'lunaria.config.ts',
	'lunaria.config.mts',
];

/**
 * Read the full Lunaria configuration reference at
 * https://lunaria.dev/reference/configuration/
 */
export function defineConfig(config: LunariaUserConfig): LunariaUserConfig {
	return config;
}

export function findConfigPath(customPath?: string) {
	const paths = customPath ? [customPath] : configPaths;

	return paths.map((path) => resolve(path)).find((path) => existsSync(path));
}

export async function loadConfig(customPath?: string) {
	const path = findConfigPath(customPath);
	if (!path) {
		throw new Error(ConfigNotFound(customPath));
	}

	const jiti = createJiti(import.meta.url, {
		// Bun would use its own JSX settings.
		tryNative: false,
		// Dev servers load the configuration again after a change.
		moduleCache: false,
		jsx: { runtime: 'automatic', importSource: '@lunariajs/core', throwIfNamespace: false },
		alias: {
			'@lunariajs/core/jsx-runtime': fileURLToPath(
				new URL(`../jsx/jsx-runtime${extname(import.meta.url)}`, import.meta.url),
			),
		},
	});

	return validateInitialConfig(await jiti.import(path, { default: true }));
}

export function validateInitialConfig(config: unknown) {
	return parseWithFriendlyErrors(LunariaPreSetupSchema, config);
}

export function validateFinalConfig(config: unknown) {
	return parseWithFriendlyErrors(LunariaConfigSchema, config);
}

function parseWithFriendlyErrors<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
	const parsedConfig = schema.safeParse(input, { error: errorMap, reportInput: true });

	if (!parsedConfig.success) {
		const issues = parsedConfig.error.issues.map((i) => `- ${i.message}`).join('\n');
		throw new Error(ConfigValidationError(issues));
	}

	return parsedConfig.data;
}
