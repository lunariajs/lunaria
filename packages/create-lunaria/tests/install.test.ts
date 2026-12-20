import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { withTestRepo } from '../../../test-utils/index.ts';
import { getInstallCommand, runCommand } from '../src/install.ts';

describe('getInstallCommand()', () => {
	it('should use the package manager of the project', async () => {
		await withTestRepo(async (repo) => {
			assert.equal(await getInstallCommand(repo.getRepoPath(), ['a', 'b']), 'npm i a b');

			repo.writeFile('pnpm-lock.yaml', '');
			assert.equal(await getInstallCommand(repo.getRepoPath(), ['a', 'b']), 'pnpm add a b');
		});
	});

	it('should install at the root of a pnpm workspace', async () => {
		await withTestRepo(async (repo) => {
			repo.writeFileTree({
				'pnpm-lock.yaml': '',
				'pnpm-workspace.yaml': '',
				'site/package.json': '{}',
			});

			assert.equal(await getInstallCommand(repo.getRepoPath(), ['a']), 'pnpm add -w a');
			assert.equal(await getInstallCommand(repo.getFilePath('site'), ['a']), 'pnpm add a');
		});
	});
});

describe('runCommand()', () => {
	it('should return the output of a command that fails', async () => {
		// pnpm writes its errors to stdout, and npm to stderr.
		const script = "console.log('one'); console.error('two'); process.exitCode = 1;";
		const { isSuccessful, output } = await runCommand(`node -e "${script}"`, process.cwd());

		assert.equal(isSuccessful, false);
		assert.match(output, /one/);
		assert.match(output, /two/);
	});

	it('should fail for a command that does not exist', async () => {
		const { isSuccessful } = await runCommand('lunaria-missing-command', process.cwd());

		assert.equal(isSuccessful, false);
	});
});
