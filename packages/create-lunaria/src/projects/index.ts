import type { Project, ProjectType } from '../types.ts';
import { astro } from './astro/astro.ts';
import { starlight } from './astro/starlight.ts';

// The first match is used. Starlight sites also use Astro.
const projectTypes: ProjectType[] = [starlight, astro];

export function findProjectType(project: Project) {
	return projectTypes.find((type) => type.detect(project));
}

export function readLocalization(project: Project, projectType: ProjectType) {
	try {
		return projectType.readLocalization(project);
	} catch {
		// Not all values can be read without running the code.
		return undefined;
	}
}
