import { posix } from 'node:path';
import { defaultImport, findProperty, isCallTo, readOption } from '../../ast.ts';
import { describeLocales } from '../../localization.ts';
import type { File, NodeOf, ParsedConfig, ProjectType } from '../../types.ts';
import { addLunaria, readAstroConfig } from './config.ts';

type StarlightLocales = Record<string, { label: string; lang?: string }>;

export const starlight: ProjectType = {
	name: 'Starlight',
	detect: ({ dependencies }) => '@astrojs/starlight' in dependencies,
	readLocalization(project) {
		const config = readAstroConfig(project);
		const starlightOptions = config && findStarlightOptions(config);
		if (!starlightOptions) return undefined;

		const options = (readOption(project, config, starlightOptions, 'locales') ??
			{}) as StarlightLocales;
		const defaultLocale = (readOption(project, config, starlightOptions, 'defaultLocale') ??
			'root') as string;
		const srcDir = (readOption(project, config, config.options, 'srcDir') ?? 'src') as string;

		const sourceFolder = defaultLocale === 'root' ? '' : defaultLocale;
		// The source files would be inside the folder of another locale.
		if (sourceFolder && 'root' in options) return undefined;

		const locales = Object.entries(options).map(([key, { label, lang }]) => ({
			folder: key === 'root' ? '' : key,
			// Starlight uses the key if `lang` is empty.
			lang: lang || key,
			label,
		}));

		const described = describeLocales(locales, sourceFolder);
		if (!described) return undefined;

		const { placeholder, ...localization } = described;
		const folders = locales.map(({ folder }) => folder).filter((folder) => folder !== sourceFolder);
		const content = posix.join(srcDir, 'content');
		const docs = `${content}/docs`;
		const files: File[] = [
			sourceFolder
				? {
						include: [`${docs}/${sourceFolder}/**/*.{md,mdx}`],
						pattern: `${docs}/${placeholder}/@path`,
						type: 'universal',
					}
				: {
						include: [`${docs}/**/*.{md,mdx}`],
						exclude: [`${docs}/${folders.length > 1 ? `{${folders.join(',')}}` : folders[0]}/**`],
						pattern: { source: `${docs}/@path`, locales: `${docs}/${placeholder}/@path` },
						type: 'universal',
					},
		];

		const sourceLang = locales.find(({ folder }) => folder === sourceFolder)?.lang;
		for (const extension of ['json', 'yml', 'yaml']) {
			const path = `${content}/i18n/${sourceLang}.${extension}`;
			if (project.readFile(path) === undefined) continue;

			files.push({
				include: [path],
				pattern: `${content}/i18n/@lang.${extension}`,
				type: 'dictionary',
			});
		}

		return { ...localization, files };
	},
	integration: {
		package: '@lunariajs/starlight',
		requires: { package: '@astrojs/starlight', version: '0.42' },
		addTo(project) {
			const config = readAstroConfig(project);
			const options = config && findStarlightOptions(config);

			return options && addLunaria(config, '@lunariajs/starlight', options, 'plugins');
		},
		instructions: `import lunaria from '@lunariajs/starlight';

starlight({
  plugins: [lunaria()],
}),`,
	},
};

function findStarlightOptions({
	program,
	options,
}: ParsedConfig): NodeOf<'ObjectExpression'> | undefined {
	const imports = program.body.filter((node) => node.type === 'ImportDeclaration');
	const starlight = defaultImport(imports, '@astrojs/starlight');
	const integrations = findProperty(options, 'integrations')?.value;
	if (integrations?.type !== 'ArrayExpression') return undefined;

	const argument = integrations.elements.find((element) => isCallTo(element, starlight))
		?.arguments[0];

	return argument?.type === 'ObjectExpression' ? argument : undefined;
}
