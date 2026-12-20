import { existsSync } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { LunariaConfig } from '../config/types.ts';
import { CloneNotARepository, RootDirNotFound } from '../errors/errors.ts';
import type { LunariaLogger } from '../logger/types.ts';
import { createGitHostingLinks } from '../utils/utils.ts';
import type { LunariaGitInstance } from './git.ts';

/** Clones an external repository, or updates its clone, and has Git run in its `rootDir`. */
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

		// Git would otherwise update the repository around the folder, like the project's.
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
		// We move it once done, so that a clone that stops halfway isn't taken for a finished one.
		const partialPath = `${clonePath}.partial`;

		await rm(partialPath, { recursive: true, force: true });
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

	// Running in a missing folder fails as if Git itself were missing.
	if (!existsSync(rootPath)) {
		throw new Error(RootDirNotFound(repository.rootDir, clonePath));
	}

	git.cwd = rootPath;
}
