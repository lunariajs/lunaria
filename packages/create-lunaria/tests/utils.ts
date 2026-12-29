import type { Project } from '../src/types.ts';

export function testProject(files: Record<string, string>): Project {
	return { dependencies: {}, getVersion: () => undefined, readFile: (path) => files[path] };
}
