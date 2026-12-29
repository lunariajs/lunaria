import { posix } from 'node:path';
import { parse } from '@babel/parser';
import type { Node } from '@babel/types';
import type { Change, NodeOf, ParsedConfig, Project } from './types.ts';

type SourceFile = { program: NodeOf<'Program'>; path: string };

/** Keeps the text to edit it by position, so the rest of the file stays the same. */
export function readConfig(project: Project, paths: string[]): ParsedConfig | undefined {
	const path = paths.find((path) => project.readFile(path) !== undefined);
	const source = path && project.readFile(path);
	if (!source) return undefined;

	const eol = source.includes('\r\n') ? '\r\n' : '\n';
	const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
	const code = source.slice(bom.length).replaceAll('\r\n', '\n');

	try {
		const program = parseModule(code);
		const exported = program.body.find((node) => node.type === 'ExportDefaultDeclaration');
		const options = findOptions(program, exported?.declaration);

		return options && { path, source, code, eol, bom, program, options };
	} catch {
		return undefined;
	}
}

/** Throws if the option isn't a plain value. */
export function readOption(
	project: Project,
	config: ParsedConfig,
	object: NodeOf<'ObjectExpression'>,
	key: string,
) {
	const property = findProperty(object, key);

	return property && readValue(project, config, property.value);
}

export function findProperty(
	object: NodeOf<'ObjectExpression'>,
	key: string,
): NodeOf<'ObjectProperty'> | undefined {
	return object.properties.find(
		(property): property is NodeOf<'ObjectProperty'> =>
			property.type === 'ObjectProperty' &&
			!property.computed &&
			((property.key.type === 'Identifier' && property.key.name === key) ||
				(property.key.type === 'StringLiteral' && property.key.value === key)),
	);
}

export function defaultImport(imports: Array<NodeOf<'ImportDeclaration'>>, source: string) {
	return imports
		.find((node) => node.source.value === source)
		?.specifiers.find((specifier) => specifier.type === 'ImportDefaultSpecifier')?.local.name;
}

export function isCallTo(
	node: Node | null,
	name: string | undefined,
): node is NodeOf<'CallExpression'> {
	return (
		node?.type === 'CallExpression' &&
		node.callee.type === 'Identifier' &&
		node.callee.name === name
	);
}

/** Returns `undefined` if the result isn't valid, like for a name that is already used. */
export function applyChanges({ source, code, eol, bom }: ParsedConfig, changes: Change[]) {
	if (changes.length === 0) return source;

	const changed = changes
		.sort((a, b) => b.start - a.start)
		.reduce(
			(text, change) => text.slice(0, change.start) + change.text + text.slice(change.end),
			code,
		);

	try {
		parseModule(changed);
	} catch {
		return undefined;
	}

	return bom + changed.replaceAll('\n', eol);
}

/** Adds a default import, with the same quotes as the others. */
export function addImport(
	code: string,
	imports: Array<NodeOf<'ImportDeclaration'>>,
	name: string,
	packageName: string,
): Change {
	const lastImport = imports.at(-1);
	const quote = lastImport ? code[start(lastImport.source)] : "'";
	const line = `import ${name} from ${quote}${packageName}${quote};`;

	return lastImport
		? { start: end(lastImport), end: end(lastImport), text: `\n${line}` }
		: { start: 0, end: 0, text: `${line}\n\n` };
}

/** Adds an item to an array or object, following its line breaks. */
export function append(
	code: string,
	container: NodeOf<'ArrayExpression'> | NodeOf<'ObjectExpression'>,
	text: string,
): Change {
	const items = container.type === 'ArrayExpression' ? container.elements : container.properties;
	const last = items.at(-1);

	if (!last) {
		const contents = code.slice(start(container) + 1, end(container) - 1);

		return {
			start: start(container) + 1,
			// Keeps the comments of an empty list.
			end: contents.trim() ? start(container) + 1 : end(container) - 1,
			text: container.type === 'ObjectExpression' ? ` ${text} ` : text,
		};
	}

	const comma = code.slice(end(last)).match(/^\s*,/)?.[0];
	if (!code.slice(start(container), start(last)).includes('\n')) {
		return { start: end(last), end: end(last), text: `, ${text}` };
	}

	const indent = indentOf(code, last);

	return comma
		? {
				start: end(last) + comma.length,
				end: end(last) + comma.length,
				text: `\n${indent}${text},`,
			}
		: { start: end(last), end: end(last), text: `,\n${indent}${text}` };
}

/** Follows constants and calls like `defineConfig()`. */
function findOptions(
	program: NodeOf<'Program'>,
	node: Node | null | undefined,
): NodeOf<'ObjectExpression'> | undefined {
	switch (node?.type) {
		case 'ObjectExpression':
			return node;
		case 'CallExpression':
			return findOptions(program, node.arguments[0]);
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
			return findOptions(program, node.expression);
		case 'Identifier':
			return findOptions(program, findConstant(program, node.name)?.init);
		default:
			return undefined;
	}
}

function findConstant(program: NodeOf<'Program'>, name: string) {
	return program.body
		.map((node) => (node.type === 'ExportNamedDeclaration' ? node.declaration : node))
		.flatMap((node) =>
			node?.type === 'VariableDeclaration' && node.kind === 'const' ? node.declarations : [],
		)
		.find(({ id }) => id.type === 'Identifier' && id.name === name);
}

function readValue(project: Project, file: SourceFile, node: Node | null | undefined): unknown {
	switch (node?.type) {
		case 'StringLiteral':
		case 'NumericLiteral':
		case 'BooleanLiteral':
			return node.value;
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
			return readValue(project, file, node.expression);
		case 'ArrayExpression':
			return node.elements.map((element) => readValue(project, file, element));
		case 'ObjectExpression':
			return Object.fromEntries(
				node.properties.map((property) => {
					if (property.type !== 'ObjectProperty' || property.computed) throw new Error();

					const { key, value } = property;
					if (key.type !== 'Identifier' && key.type !== 'StringLiteral') throw new Error();

					return [
						key.type === 'Identifier' ? key.name : key.value,
						readValue(project, file, value),
					];
				}),
			);
		case 'Identifier':
			return node.name === 'undefined' ? undefined : readName(project, file, node.name);
		default:
			throw new Error();
	}
}

/** Follows constants and relative imports. */
function readName(project: Project, file: SourceFile, name: string): unknown {
	const { program, path } = file;

	const constant = findConstant(program, name);
	if (constant) return readValue(project, file, constant.init);

	const declaration = program.body
		.filter((node) => node.type === 'ImportDeclaration')
		.find(({ specifiers }) => specifiers.some(({ local }) => local.name === name));
	const specifier = declaration?.specifiers.find(({ local }) => local.name === name);
	if (!declaration || !/^\.\.?\//.test(declaration.source.value)) throw new Error();

	const target = posix.join(posix.dirname(path), declaration.source.value);
	const importedPath = ['', '.ts', '.js', '.mjs', '.mts']
		.map((extension) => `${target}${extension}`)
		.find((path) => project.readFile(path) !== undefined);
	const contents = importedPath && project.readFile(importedPath);
	if (!contents) throw new Error();

	if (importedPath.endsWith('.json')) return JSON.parse(contents);

	const importedFile = { program: parseModule(contents), path: importedPath };

	if (specifier?.type === 'ImportSpecifier') {
		const { imported } = specifier;
		return readName(
			project,
			importedFile,
			imported.type === 'Identifier' ? imported.name : imported.value,
		);
	}

	const exported = importedFile.program.body.find(
		(node) => node.type === 'ExportDefaultDeclaration',
	);
	return readValue(project, importedFile, exported?.declaration);
}

function parseModule(code: string) {
	return parse(code, { sourceType: 'module', plugins: ['typescript'] }).program;
}

function indentOf(code: string, node: Node) {
	return code.slice(code.lastIndexOf('\n', start(node)) + 1).match(/^[ \t]*/)?.[0] ?? '';
}

// Babel always sets these.
function start(node: Node) {
	return node.start ?? 0;
}

function end(node: Node) {
	return node.end ?? 0;
}
