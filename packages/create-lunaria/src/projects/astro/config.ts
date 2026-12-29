import {
	addImport,
	append,
	applyChanges,
	defaultImport,
	findProperty,
	isCallTo,
	readConfig,
} from '../../ast.ts';
import type { NodeOf, ParsedConfig, Project } from '../../types.ts';

export function readAstroConfig(project: Project) {
	return readConfig(project, [
		'astro.config.mjs',
		'astro.config.js',
		'astro.config.ts',
		'astro.config.mts',
	]);
}

/** Adds `lunaria()` to a list. Returns `undefined` if it isn't safe to edit. */
export function addLunaria(
	config: ParsedConfig,
	packageName: string,
	container: NodeOf<'ObjectExpression'>,
	listKey: string,
) {
	const { path, code, program } = config;
	const imports = program.body.filter((node) => node.type === 'ImportDeclaration');

	const lunariaImport = defaultImport(imports, packageName);
	const lunaria = lunariaImport ?? 'lunaria';
	const names = imports.flatMap(({ specifiers }) => specifiers.map(({ local }) => local.name));
	// Babel allows repeated imports.
	if (!lunariaImport && names.includes('lunaria')) return undefined;

	const list = findProperty(container, listKey)?.value;
	if (list && list.type !== 'ArrayExpression') return undefined;
	// A new list would replace the one from a spread, and empty or parenthesized items would break.
	if (!list && container.properties.some((property) => property.type === 'SpreadElement')) {
		return undefined;
	}
	if (list?.elements.some((element) => !element || element.extra?.parenthesized)) return undefined;

	const changes = lunariaImport ? [] : [addImport(code, imports, 'lunaria', packageName)];

	if (!list) {
		changes.push(append(code, container, `${listKey}: [${lunaria}()]`));
	} else if (!list.elements.some((element) => isCallTo(element, lunaria))) {
		changes.push(append(code, list, `${lunaria}()`));
	}

	const contents = applyChanges(config, changes);

	return contents ? { path, contents } : undefined;
}
