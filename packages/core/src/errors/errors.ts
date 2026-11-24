interface ErrorContext {
	name: string;
	title: string;
	message: string | ((...context: string[]) => string);
}

export const ConfigNotFound = {
	name: 'ConfigNotFound',
	title: 'Configuration file not found.',
	message: (path?: string) =>
		path
			? `Could not find a configuration file at \`${path}\`. Verify there are no typos in the path.`
			: 'Could not find a valid JavaScript or TypeScript `lunaria.config` file. Have you created one yet?',
} satisfies ErrorContext;

export const ConfigValidationError = {
	name: 'ConfigValidationError',
	title: 'Configuration file does not match the expected schema.',
	message: (errors: string) =>
		`The configuration file does not match the expected schema. Found issues: \n${errors}`,
} satisfies ErrorContext;

export const InvalidFilesPattern = {
	name: 'InvalidFilesPattern',
	title: 'Invalid `files` pattern was found.',
	message: (pattern: string) =>
		`The file pattern \`${pattern}\` is missing a valid path parameter. Be sure to add at least one to your pattern string.`,
} satisfies ErrorContext;

export const InvalidPatternSyntax = {
	name: 'InvalidPatternSyntax',
	title: 'Invalid `files` pattern syntax was found.',
	message: (pattern: string, reason: string, index?: string) => {
		const pointer = index === undefined ? '' : `\n\n  ${pattern}\n  ${' '.repeat(Number(index))}^`;
		return `The file pattern \`${pattern}\` is invalid: ${reason}.${pointer}`;
	},
} satisfies ErrorContext;

export const MismatchedPatternParameters = {
	name: 'MismatchedPatternParameters',
	title: 'The `source` and `locales` patterns use different parameters.',
	message: (source: string, locales: string, parameter: string, where: string) =>
		`The \`source\` pattern \`${source}\` and the \`locales\` pattern \`${locales}\` must use the same parameters, but the ${parameter} is only used in the \`${where}\` pattern.`,
} satisfies ErrorContext;

export const PathNotMatched = {
	name: 'PathNotMatched',
	title: 'A path does not match its `files` pattern.',
	message: (path: string, pattern: string) =>
		`The path \`${path}\` does not match the file pattern \`${pattern}\`. Verify the \`pattern\` of the corresponding files' entry.`,
} satisfies ErrorContext;

export const FileNotFound = {
	name: 'FileNotFound',
	title: 'File not found.',
	message: (path: string) =>
		`The file at \`${path}\` does not exist. Verify there are no typos in the path or in the corresponding files' entry configuration.`,
} satisfies ErrorContext;

export const FilesEntryNotFound = {
	name: 'FilesEntryNotFound',
	title: 'No corresponding `files` entry was found.',
	message: (path: string) =>
		`The file \`${path}\` does not match any of the existing \`files\` entries. Verify that the path is correct and a corresponding \`files\` entry is properly set in your Lunaria configuration file.`,
} satisfies ErrorContext;

export const UncommittedFileFound = {
	name: 'UncommittedFileFound',
	title: 'An uncommitted file was found.',
	message: (path: string) =>
		`The file \`${path}\` is being tracked but no commits have been found. Ensure all tracked files in your working branch are committed before running Lunaria.`,
} satisfies ErrorContext;

export const StatusEntryNotRead = {
	name: 'StatusEntryNotRead',
	title: 'The entry of the status was not read by Lunaria.',
	message: (path: string) =>
		`The entry of the source \`${path}\` has no contents, as one read from \`status.json\`. Pass an entry of \`getFullStatus()\` or \`getFileStatus()\` instead, which have the contents of the files and the dates of their commits.`,
} satisfies ErrorContext;

export const InvalidDictionaryStructure = {
	name: 'InvalidDictionaryStructure',
	title: 'A file with an invalid dictionary structure was found.',
	message: (path: string) =>
		`The \`type: "dictionary"\` file \`${path}\` has an invalid structure. Dictionaries are expected to be a recursive Record of string keys and values. Alternatively, you can track this file without key completion checking by setting it to \`type: "universal"\` instead.`,
} satisfies ErrorContext;

export const DictionaryNotRead = {
	name: 'DictionaryNotRead',
	title: 'A dictionary could not be read.',
	message: (path: string, format: string, cause: string) =>
		`Could not read the dictionary \`${path}\` as \`${format}\`: ${cause}`,
} satisfies ErrorContext;

export const UnsupportedDictionaryFileFormat = {
	name: 'UnsupportedDictionaryFileFormat',
	title: 'An unsupported file format was found.',
	message: (file: string) =>
		`The file \`${file}\` has an unsupported file format. Dictionaries can be JSON, YAML, or JavaScript/TypeScript modules, and other formats can be added in \`dictionary.formats\`, like gettext PO/POT files with \`@lunariajs/gettext\`. Use one of these file formats or instead track this file without key completion checking by setting it to \`type: "universal"\` instead.`,
} satisfies ErrorContext;

export const AssetNotFound = {
	name: 'AssetNotFound',
	title: 'Dashboard asset not found.',
	message: (path: string) =>
		`Could not find the asset file at \`${path}\`. Verify the paths in your \`dashboard\` configuration point to existing files.`,
} satisfies ErrorContext;

export const DashboardComponentFailed = {
	name: 'DashboardComponentFailed',
	title: 'A slot or an override of the dashboard failed.',
	message: (kind: string, name: string, page: string, cause: string) =>
		`The \`${name}\` ${kind} of the dashboard failed on the page \`${page}\`: ${cause}`,
} satisfies ErrorContext;

export const DashboardTurnedOff = {
	name: 'DashboardTurnedOff',
	title: 'The dashboard is turned off.',
	message:
		'There is nothing to preview while `dashboard` is `false` in your configuration, as no dashboard is built.',
} satisfies ErrorContext;

export const DashboardNotFound = {
	name: 'DashboardNotFound',
	title: 'Dashboard build not found.',
	message: (path: string) =>
		`Could not find a dashboard to preview at \`${path}\`. Run \`lunaria build\` to build one first.`,
} satisfies ErrorContext;

export const ShallowRepositoryFound = {
	name: 'ShallowRepositoryFound',
	title: 'A shallow repository was found.',
	message:
		'The repository is a shallow clone, which hides the git history necessary to compute an accurate status. Ensure the full history is available before running Lunaria, e.g. by setting `fetch-depth: 0` in `actions/checkout` or by running `git fetch --unshallow`.',
} satisfies ErrorContext;

export const OutDirContainsProject = {
	name: 'OutDirContainsProject',
	title: 'The output directory contains the project.',
	message: (path: string) =>
		`\`lunaria build\` empties the output directory before building, and \`${path}\` contains the directory Lunaria is running in. Set \`outDir\` to a directory of its own, like \`./dist/lunaria\`.`,
} satisfies ErrorContext;

export const OutDirContainsTrackedFile = {
	name: 'OutDirContainsTrackedFile',
	title: 'The output directory contains a tracked file.',
	message: (path: string, file: string) =>
		`\`lunaria build\` empties the output directory before building, and \`${path}\` contains the tracked file \`${file}\`. Set \`outDir\` to a directory of its own, like \`./dist/lunaria\`.`,
} satisfies ErrorContext;

export const RootDirNotFound = {
	name: 'RootDirNotFound',
	title: 'The root directory was not found in the external repository.',
	message: (rootDir: string, clonePath: string) =>
		`Could not find the \`repository.rootDir\` directory \`${rootDir}\` in the clone of your external repository at \`${clonePath}\`. Verify that it is the path of a directory in the repository.`,
} satisfies ErrorContext;

export const UnsupportedIntegrationSelfUpdate = {
	name: 'UnsupportedIntegrationSelfUpdate',
	title: "An integration attempted to update the configuration's `integrations` field.",
	message: (name: string) =>
		`The integration \`${name}\` attempted to update the \`integrations\` field, which is not supported.`,
} satisfies ErrorContext;
