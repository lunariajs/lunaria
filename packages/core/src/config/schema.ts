import { isAbsolute, relative, resolve, sep } from 'node:path';
import { z } from 'zod';
import { DashboardOptionsSchema } from '../dashboard/schema.ts';
import type { DictionaryFormat } from '../dictionaries/types.ts';
import type { LunariaIntegration } from '../integrations/types.ts';
import { getLanguageName, isRelative, stripTrailingSlash } from '../utils/utils.ts';
import type { Locale, OptionalKeys } from './types.ts';

const RepositorySchema = z.strictObject({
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

const BaseFileSchema = z.strictObject({
	include: z.array(z.string()).nonempty(),
	exclude: z.array(z.string()).default(['**/node_modules']),
	pattern: z.union([
		z.string(),
		z.strictObject({
			source: z.string(),
			locales: z.string(),
		}),
	]),
});

const OptionalKeysSchema: z.ZodType<OptionalKeys> = z.lazy(() =>
	z.record(z.string(), z.union([z.boolean(), OptionalKeysSchema])),
);

const FileSchema = z.discriminatedUnion('type', [
	BaseFileSchema.extend({ type: z.literal('universal') }),
	BaseFileSchema.extend({
		type: z.literal('dictionary'),
		merge: z.record(z.string(), z.array(z.string()).nonempty()).optional(),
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

const LocaleSchema = z.preprocess(
	(locale) => (typeof locale === 'string' ? { lang: locale } : locale),
	z
		.strictObject(
			{
				label: z.string().optional(),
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
			},
			{
				error: ({ code, input, path }) =>
					code === 'invalid_type' && input !== undefined
						? `${path?.join('.')}: Expected a language, like \`"es"\`, or an object with its \`lang\``
						: undefined,
			},
		)
		.transform(({ label, ...locale }) => ({
			label: label ?? getLanguageName(locale.lang),
			...locale,
		})),
);

const BaseLunariaConfigSchema = z.strictObject({
	repository: RepositorySchema,
	sourceLocale: LocaleSchema,
	locales: z.array(LocaleSchema).nonempty(),
	files: z.array(FileSchema).nonempty(),
	tracking: z
		.strictObject({
			ignoredKeywords: z.array(z.string()).default(['fix typo']),
			localizableProperty: z.string().optional(),
		})
		.prefault({}),
	external: z.boolean().default(false),
	integrations: z.array(LunariaIntegrationSchema).default([]),
	dictionary: z.strictObject({ formats: z.array(DictionaryFormatSchema).default([]) }).prefault({}),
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

/** The config before the setup hooks run, which can still add these. */
export const LunariaPreSetupSchema = BaseLunariaConfigSchema.partial({
	sourceLocale: true,
	locales: true,
	files: true,
});

export const LunariaConfigSchema = BaseLunariaConfigSchema.superRefine((config, ctx) => {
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

	const parameterKeys = ({ parameters }: Locale) =>
		Object.keys(parameters ?? {})
			.sort()
			.join();

	for (const locale of config.locales) {
		if (parameterKeys(locale) !== parameterKeys(config.sourceLocale)) {
			ctx.addIssue({
				code: 'custom',
				message: `All locales must have the same \`parameters\` keys as the source locale, and \`${locale.lang}\` does not`,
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
