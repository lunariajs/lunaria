import { isAbsolute, relative, resolve, sep } from 'node:path';
import { z } from 'zod';
import { DashboardOptionsSchema } from '../dashboard/schema.ts';
import type { LunariaIntegration } from '../integrations/types.ts';
import { isRelative, stripTrailingSlash } from '../utils/utils.ts';
import type { DictionaryFormat, File, Locale, OptionalKeys } from './types.ts';

const RepositorySchema = z.object({
	name: z.string().transform((path) => stripTrailingSlash(path)),
	branch: z.string().default('main'),
	rootDir: z
		.string()
		.default('.')
		.refine((path) => !isRelative(path), {
			message:
				'The root directory should not be a relative path, it should follow the example: `examples/vitepress`',
		})
		.transform((path) => stripTrailingSlash(path)),
	hosting: z.enum(['github', 'gitlab']).default('github'),
});

const BaseFileSchema = z.object({
	include: z
		.array(z.string())
		.nonempty()
		.transform((items) => items as [string, ...string[]]),
	exclude: z.array(z.string()).default(['**/node_modules']),
	pattern: z.union([
		z.string(),
		z.object({
			source: z.string(),
			locales: z.string(),
		}),
	]),
});

const OptionalKeysSchema: z.ZodType<OptionalKeys> = z.lazy(() =>
	z.record(z.string(), z.union([z.boolean(), OptionalKeysSchema])),
);

export const FileSchema = z.discriminatedUnion('type', [
	BaseFileSchema.extend({ type: z.literal('universal') }),
	BaseFileSchema.extend({
		type: z.literal('dictionary'),
		merge: z
			.record(
				z.string(),
				z
					.array(z.string())
					.nonempty()
					.transform((items) => items as [string, ...string[]]),
			)
			.optional(),
		optionalKeys: OptionalKeysSchema.optional(),
	}),
]);

const LunariaIntegrationSchema = z.object({
	name: z.string(),
	hooks: z.object({
		setup: z
			.custom<NonNullable<LunariaIntegration['hooks']['setup']>>(
				(value) => typeof value === 'function',
			)
			.optional(),
	}),
});

const DictionaryFormatSchema = z.object({
	name: z.string().min(1),
	extensions: z
		.array(
			z.string().startsWith('.', {
				message: 'An extension of a dictionary format starts with its dot, like `.po`',
			}),
		)
		.nonempty(),
	parse: z.custom<DictionaryFormat['parse']>((value) => typeof value === 'function'),
	serialize: z
		.custom<NonNullable<DictionaryFormat['serialize']>>((value) => typeof value === 'function')
		.optional(),
});

export const LocaleSchema = z.object({
	label: z.string(),
	lang: z.string(),
	parameters: z
		.record(z.string(), z.string())
		// Parameter names are used as pattern parameters, which only accept letters, numbers, and underscores.
		.superRefine((parameters, ctx) => {
			for (const name of Object.keys(parameters)) {
				if (/^[A-Za-z0-9_]+$/.test(name)) continue;
				ctx.addIssue({
					code: 'custom',
					path: [name],
					message: `\`${name}\` is not a valid parameter name. Parameter names can only contain letters, numbers, and underscores`,
				});
			}
		})
		.optional(),
});

// We need both of these schemas so that we can extend the Lunaria config
// e.g. to validate integrations
export const BaseLunariaConfigSchema = z.object({
	repository: RepositorySchema,
	sourceLocale: LocaleSchema,
	locales: z
		.array(LocaleSchema)
		.nonempty()
		.transform((items) => items as [Locale, ...Locale[]]),
	files: z
		.array(FileSchema)
		.nonempty()
		.transform((items) => items as [File, ...File[]]),
	tracking: z
		.object({
			ignoredKeywords: z.array(z.string()).default(['lunaria-ignore', 'fix typo']),
			localizableProperty: z.string().optional(),
		})
		.prefault({}),
	external: z.boolean().default(false),
	integrations: z.array(LunariaIntegrationSchema).default([]),
	dictionary: z.object({ formats: z.array(DictionaryFormatSchema).default([]) }).prefault({}),
	cloneDir: z.string().default('./node_modules/.cache/lunaria/history'),
	dashboard: z
		.unknown()
		.optional()
		.transform((value, ctx) => {
			if (value === false) return false;

			// In a union with `false`, a wrong option would only fail as matching neither.
			const options = DashboardOptionsSchema.safeParse(value ?? {}, { reportInput: true });

			// The error map writes every message but the custom ones.
			for (const { message, ...issue } of options.error?.issues ?? []) {
				ctx.issues.push({
					...issue,
					...(issue.code === 'custom' && { message }),
				} as z.core.$ZodRawIssue);
			}

			return options.data ?? z.NEVER;
		}),
	outDir: z.string().default('./dist/lunaria'),
});

export const LunariaConfigSchema = BaseLunariaConfigSchema.superRefine((config, ctx) => {
	// Adds an validation issue if any locales share the same value.
	const locales = new Set();
	for (const locale of [config.sourceLocale.lang, ...config.locales.map((locale) => locale.lang)]) {
		if (locales.has(locale)) {
			ctx.addIssue({
				code: 'custom',
				message: `Repeated \`locales\` value: \`"${locale}"\``,
			});
		}
		locales.add(locale);
	}

	const sourceParameterKeys = config.sourceLocale.parameters
		? Object.keys(config.sourceLocale.parameters).sort()
		: undefined;

	for (const { parameters, lang } of [config.sourceLocale, ...config.locales]) {
		const parameterKeys = parameters ? Object.keys(parameters).sort() : undefined;

		if (!sourceParameterKeys && parameterKeys) {
			ctx.addIssue({
				code: 'custom',
				message: 'All locales must have the same `parameters` keys',
			});
		}

		if (sourceParameterKeys && !parameterKeys) {
			ctx.addIssue({
				code: 'custom',
				message: `All locales must have the same \`parameters\` keys. Locale ${lang} does not have \`parameters\``,
			});
		}

		if (
			sourceParameterKeys &&
			parameterKeys &&
			(sourceParameterKeys.length !== parameterKeys.length ||
				!sourceParameterKeys.every((parameter, index) => parameter === parameterKeys[index]))
		) {
			ctx.addIssue({
				code: 'custom',
				message: 'All locales must have the same `parameters` keys',
			});
		}
	}

	// The output directory is emptied before each build, which would delete a clone inside it.
	const cloneDirFromOutDir = relative(resolve(config.outDir), resolve(config.cloneDir));
	if (
		config.external &&
		cloneDirFromOutDir !== '..' &&
		!cloneDirFromOutDir.startsWith(`..${sep}`) &&
		!isAbsolute(cloneDirFromOutDir)
	) {
		ctx.addIssue({
			code: 'custom',
			message:
				'`cloneDir` cannot be inside `outDir`, which is emptied before each build. Set `cloneDir` to a directory of its own',
		});
	}

	for (const file of config.files) {
		if (file.type !== 'dictionary' || !file.merge) continue;

		for (const [targetLang, baseLangs] of Object.entries(file.merge)) {
			if (!locales.has(targetLang)) {
				ctx.addIssue({
					code: 'custom',
					message: `\`merge\` key \`"${targetLang}"\` is not a configured locale lang`,
				});
			}
			for (const baseLang of baseLangs) {
				if (!locales.has(baseLang)) {
					ctx.addIssue({
						code: 'custom',
						message: `\`merge\` base lang \`"${baseLang}"\` for target \`"${targetLang}"\` is not a configured locale lang`,
					});
				}
				if (baseLang === targetLang) {
					ctx.addIssue({
						code: 'custom',
						message: `\`merge\` base lang \`"${baseLang}"\` cannot be the same as its target lang`,
					});
				}
			}
		}
	}
});
