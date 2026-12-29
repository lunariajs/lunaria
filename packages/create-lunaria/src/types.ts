import type { Node } from '@babel/types';

export type Hosting = 'github' | 'gitlab';

export type Project = {
	dependencies: Record<string, string>;
	getVersion(packageName: string): string | undefined;
	readFile(path: string): string | undefined;
};

export type ProjectType = {
	name: string;
	detect(project: Project): boolean;
	readLocalization(project: Project): Localization | undefined;
	integration?: Integration;
};

export type Integration = {
	package: string;
	requires: { package: string; version: string };
	addTo(project: Project): { path: string; contents: string } | undefined;
	instructions: string;
};

export type Localization = {
	sourceLocale: Locale;
	locales: Locale[];
	files?: File[];
	exampleFiles?: File[];
};

export type Locale =
	string | { label?: string | undefined; lang: string; parameters?: Record<string, string> };

export type File = {
	include: string[];
	exclude?: string[];
	pattern: string | { source: string; locales: string };
	type: 'universal' | 'dictionary';
};

export type NodeOf<Type extends Node['type']> = Extract<Node, { type: Type }>;

export type Change = { start: number; end: number; text: string };

export type ParsedConfig = {
	path: string;
	source: string;
	code: string;
	eol: string;
	bom: string;
	program: NodeOf<'Program'>;
	options: NodeOf<'ObjectExpression'>;
};
