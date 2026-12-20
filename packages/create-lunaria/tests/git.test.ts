import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { withTestRepo } from '../../../test-utils/index.ts';
import { parseRemoteUrl, readGitDefaults } from '../src/git.ts';

describe('parseRemoteUrl()', () => {
	it('should read GitHub remotes over HTTPS and SSH', () => {
		for (const url of [
			'https://github.com/lunariajs/lunaria.git',
			'git@github.com:lunariajs/lunaria.git',
			'git@github.com:lunariajs/lunaria',
			'https://user:token@github.com/lunariajs/lunaria.git',
			'ssh://git@github.com:22/lunariajs/lunaria.git',
		]) {
			assert.deepEqual(parseRemoteUrl(url), { hosting: 'github', name: 'lunariajs/lunaria' }, url);
		}
	});

	it('should read GitLab remotes with subgroups', () => {
		assert.deepEqual(parseRemoteUrl('https://gitlab.com/group/project'), {
			hosting: 'gitlab',
			name: 'group/project',
		});
		assert.deepEqual(parseRemoteUrl('ssh://git@gitlab.com/group/sub/project.git'), {
			hosting: 'gitlab',
			name: 'group/sub/project',
		});
	});

	it('should not guess the repository of another host', () => {
		assert.equal(parseRemoteUrl('https://example.com/a/b.git'), undefined);
	});
});

describe('readGitDefaults()', () => {
	it('should read the remote, the default branch and the folder', async () => {
		await withTestRepo((repo) => {
			repo.runInRepo('git', ['remote', 'add', 'origin', 'git@github.com:me/site.git']);
			repo.runInRepo('git', [
				'symbolic-ref',
				'refs/remotes/origin/HEAD',
				'refs/remotes/origin/trunk',
			]);
			mkdirSync(repo.getFilePath('docs'));

			assert.deepEqual(readGitDefaults(repo.getFilePath('docs')), {
				hosting: 'github',
				name: 'me/site',
				branch: 'trunk',
				rootDir: 'docs',
			});
		});
	});

	it('should fall back without a remote', async () => {
		await withTestRepo((repo) => {
			assert.deepEqual(readGitDefaults(repo.getRepoPath()), {
				hosting: undefined,
				name: undefined,
				branch: 'main',
				rootDir: '',
			});
		});
	});

	it('should fall back outside a repository', (t) => {
		const folder = realpathSync(mkdtempSync(join(tmpdir(), 'create-lunaria-')));
		const ceiling = process.env.GIT_CEILING_DIRECTORIES;
		// Git could find a repository above this directory.
		process.env.GIT_CEILING_DIRECTORIES = realpathSync(tmpdir());
		t.after(() => {
			process.env.GIT_CEILING_DIRECTORIES = ceiling;
			rmSync(folder, { recursive: true, force: true });
		});

		assert.deepEqual(readGitDefaults(folder), {
			hosting: undefined,
			name: undefined,
			branch: 'main',
			rootDir: '',
		});
	});
});
