export const ConfigNotFound = (path?: string) =>
	path
		? `Could not find a configuration file at \`${path}\`. Verify there are no typos in the path.`
		: 'Could not find a valid JavaScript or TypeScript `lunaria.config` file. Have you created one yet?';

export const ConfigValidationError = (errors: string) =>
	`The configuration file does not match the expected schema. Found issues: \n${errors}`;

export const InvalidFilesPattern = (pattern: string) =>
	`The file pattern \`${pattern}\` is missing a valid path parameter. Be sure to add at least one to your pattern string.`;

export const InvalidPatternSyntax = (pattern: string, reason: string, index?: number) => {
	const pointer = index === undefined ? '' : `\n\n  ${pattern}\n  ${' '.repeat(index)}^`;
	return `The file pattern \`${pattern}\` is invalid: ${reason}.${pointer}`;
};

export const MismatchedPatternParameters = (
	source: string,
	locales: string,
	parameter: string,
	where: string,
) =>
	`The \`source\` pattern \`${source}\` and the \`locales\` pattern \`${locales}\` must use the same parameters, but the ${parameter} is only used in the \`${where}\` pattern.`;

export const PathNotMatched = (path: string, pattern: string) =>
	`The path \`${path}\` does not match the file pattern \`${pattern}\`. Verify the \`pattern\` of the corresponding files' entry.`;

export const FileNotFound = (path: string) =>
	`The file at \`${path}\` does not exist. Verify there are no typos in the path or in the corresponding files' entry configuration.`;

export const FilesEntryNotFound = (path: string) =>
	`The file \`${path}\` does not match any of the existing \`files\` entries. Verify that the path is correct and a corresponding \`files\` entry is properly set in your Lunaria configuration file.`;

export const StatusEntryNotRead = (path: string) =>
	`The entry of the source \`${path}\` has no contents, as one read from \`status.json\`. Pass an entry of \`getFullStatus()\` or \`getFileStatus()\` instead, which have the contents of the files and the dates of their commits.`;

export const InvalidDictionaryStructure = (path: string) =>
	`The \`type: "dictionary"\` file \`${path}\` has an invalid structure. Dictionaries are expected to be a recursive Record of string keys and values. Alternatively, you can track this file without key completion checking by setting it to \`type: "universal"\` instead.`;

export const DictionaryNotRead = (path: string, format: string, cause: string) =>
	`Could not read the dictionary \`${path}\` as \`${format}\`: ${cause}`;

export const UnsupportedDictionaryFileFormat = (file: string) =>
	`The file \`${file}\` has an unsupported file format. Dictionaries can be JSON, YAML, or JavaScript/TypeScript modules, and other formats can be added in \`dictionary.formats\`, like gettext PO/POT files with \`@lunariajs/gettext\`. Use one of these file formats or instead track this file without key completion checking by setting it to \`type: "universal"\` instead.`;

export const AssetNotFound = (path: string) =>
	`Could not find the asset file at \`${path}\`. Verify the paths in your \`dashboard\` configuration point to existing files.`;

export const DashboardComponentFailed = (kind: string, name: string, page: string, cause: string) =>
	`The \`${name}\` ${kind} of the dashboard failed on the page \`${page}\`: ${cause}`;

export const DashboardTurnedOff =
	'There is nothing to preview while `dashboard` is `false` in your configuration, as no dashboard is built.';

export const DashboardNotFound = (path: string) =>
	`Could not find a dashboard to preview at \`${path}\`. Run \`lunaria build\` to build one first.`;

export const ShallowRepositoryFound =
	'The repository is a shallow clone, which hides the git history necessary to compute an accurate status. Ensure the full history is available before running Lunaria, e.g. by setting `fetch-depth: 0` in `actions/checkout` or by running `git fetch --unshallow`.';

export const OutDirContainsProject = (path: string) =>
	`\`lunaria build\` empties the output directory before building, and \`${path}\` contains the directory Lunaria is running in. Set \`outDir\` to a directory of its own, like \`./dist/lunaria\`.`;

export const OutDirContainsTrackedFile = (path: string, file: string) =>
	`\`lunaria build\` empties the output directory before building, and \`${path}\` contains the tracked file \`${file}\`. Set \`outDir\` to a directory of its own, like \`./dist/lunaria\`.`;

export const RootDirNotFound = (rootDir: string, clonePath: string) =>
	`Could not find the \`repository.rootDir\` directory \`${rootDir}\` in the clone of your external repository at \`${clonePath}\`. Verify that it is the path of a directory in the repository.`;

export const CloneNotARepository = (clonePath: string) =>
	`The clone of your external repository at \`${clonePath}\` is not a Git repository of its own. Remove the directory so that Lunaria can clone the repository again.`;

export const UnsupportedIntegrationSelfUpdate = (name: string) =>
	`The integration \`${name}\` attempted to update the \`integrations\` field, which is not supported.`;
