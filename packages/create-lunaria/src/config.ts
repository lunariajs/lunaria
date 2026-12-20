import type { File, Hosting, Localization } from './types.ts';

const exampleFiles: File[] = [
	{
		include: ['src/content/docs/**/*.mdx'],
		pattern: 'src/content/docs/@lang/@path',
		type: 'universal',
	},
];

export function createConfigFile({
	hosting,
	name,
	branch,
	rootDir,
	formats,
	localization,
}: {
	hosting: Hosting;
	name: string;
	branch: string;
	rootDir: string;
	formats: Array<{ name: string; package: string }>;
	localization: Localization | undefined;
}) {
	return [
		'import { defineConfig } from "@lunariajs/core/config";',
		...formats.map((format) => `import ${format.name} from ${JSON.stringify(format.package)};`),
		'',
		'export default defineConfig({',
		'\trepository: {',
		`\t\tname: ${JSON.stringify(name)},`,
		...(branch !== 'main' ? [`\t\tbranch: ${JSON.stringify(branch)},`] : []),
		...(rootDir ? [`\t\trootDir: ${JSON.stringify(rootDir)},`] : []),
		...(hosting !== 'github' ? [`\t\thosting: ${JSON.stringify(hosting)},`] : []),
		'\t},',
		...(localization
			? [
					`\tsourceLocale: ${toCode(localization.sourceLocale)},`,
					`\tlocales: ${toCode(localization.locales)},`,
				]
			: []),
		...(localization?.files ? [`\tfiles: ${toCode(localization.files)},`] : []),
		...(formats.length > 0
			? [
					'\tdictionary: {',
					`\t\tformats: [${formats.map((format) => `${format.name}()`).join(', ')}],`,
					'\t},',
				]
			: []),
		...(!localization?.files
			? [
					`// Complete your configuration with your ${localization ? '' : 'source locale, localized locales, and '}tracked files.`,
					'// Read the configuration reference: https://lunaria.dev/reference/configuration/',
					'//',
					...(localization
						? []
						: [
								'// sourceLocale: { label: "English", lang: "en" },',
								'// locales: [{ label: "Português", lang: "pt" }],',
							]),
					...`files: ${toCode(localization?.exampleFiles ?? exampleFiles, '')},`
						.split('\n')
						.map((line) => `// ${line}`),
				].map((line) => `\t${line}`)
			: []),
		'});',
		'',
	].join('\n');
}

/** Writes short values on one line. */
function toCode(value: unknown, indent = '\t'): string {
	if (typeof value !== 'object' || value === null) return JSON.stringify(value);

	const isArray = Array.isArray(value);
	const items = isArray
		? value.map((item) => toCode(item, `${indent}\t`))
		: Object.entries(value).map(([key, item]) => `${key}: ${toCode(item, `${indent}\t`)}`);

	const line = isArray ? `[${items.join(', ')}]` : `{ ${items.join(', ')} }`;
	if (line.length <= 80 && !line.includes('\n')) return line;

	const [open, close] = isArray ? '[]' : '{}';
	return [open, ...items.map((item) => `${indent}\t${item},`), `${indent}${close}`].join('\n');
}
