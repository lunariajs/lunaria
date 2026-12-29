import { execFileSync } from 'node:child_process';
import type { Hosting } from './types.ts';

export function parseRemoteUrl(url: string): { hosting: Hosting; name: string } | undefined {
	// The URL can have a protocol, a user and a port.
	const match = url
		.trim()
		.match(
			/^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?(github|gitlab)\.com(?::\d+\/|[:/])([^/]+\/.+?)(?:\.git)?\/?$/,
		);
	if (!match?.[1] || !match[2]) return undefined;

	return { hosting: match[1] as Hosting, name: match[2] };
}

/** Uses Lunaria's defaults for missing values. */
export function readGitDefaults(cwd: string) {
	const remote = parseRemoteUrl(runGit(cwd, ['remote', 'get-url', 'origin']) ?? '');
	// Only set in clones, e.g. `origin/main`.
	const branch = runGit(cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'])?.replace(
		/^origin\//,
		'',
	);

	return {
		hosting: remote?.hosting,
		name: remote?.name,
		branch: branch || 'main',
		rootDir: runGit(cwd, ['rev-parse', '--show-prefix'])?.replace(/\/$/, '') ?? '',
	};
}

function runGit(cwd: string, args: string[]) {
	try {
		return execFileSync('git', args, {
			cwd,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore'],
		}).trim();
	} catch {
		return undefined;
	}
}
