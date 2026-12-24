import { existsSync } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { LunariaConfig } from '../config/types.ts';
import { CloneNotARepository, RootDirNotFound } from '../errors/errors.ts';
import type { LunariaLogger } from '../logger/types.ts';
import type { LunariaGitInstance } from './git.ts';
import { createGitHostingLinks } from './links.ts';

/** Clones or updates the external repository. */
export async function cloneRepository(
	git: LunariaGitInstance,
	config: LunariaConfig,
	logger: LunariaLogger,
) {
	const { cloneDir, repository } = config;
	const clonePath = resolve(cloneDir, repository.name.replace('/', '-'));
	const rootPath = join(clonePath, repository.rootDir);
	const url = createGitHostingLinks(repository).clone();

	if (existsSync(clonePath)) {
		git.cwd = clonePath;

		// Otherwise, Git would update the repository around this directory.
		const isRepository = await git.run(['rev-parse', '--show-cdup']).then(
			(cdup) => cdup.trim() === '',
			() => false,
		);
		if (!isRepository) throw new Error(CloneNotARepository(clonePath));

		// This also works after a force push, or if a tag has the name of the branch.
		// `origin` can be an SSH URL for private repositories.
		await git.run(['fetch', '--no-tags', '--', 'origin', `refs/heads/${repository.branch}`]);
		await git.run(['checkout', '--force', '-B', repository.branch, 'FETCH_HEAD']);
		await git.run(['clean', '-fdx']);
	} else {
		logger.info("External repository is enabled. Cloning repository's contents...");
		// Renamed at the end, so an incomplete clone is never used.
		const partialPath = `${clonePath}.partial`;

		await rm(partialPath, { recursive: true, force: true });
		// The status needs the full history and file contents.
		await git.run([
			'clone',
			'--branch',
			repository.branch,
			'--single-branch',
			'--no-tags',
			'--',
			url,
			partialPath,
		]);
		await rename(partialPath, clonePath);
	}

	// Git would fail with a confusing error.
	if (!existsSync(rootPath)) {
		throw new Error(RootDirNotFound(repository.rootDir, clonePath));
	}

	git.cwd = rootPath;
}
