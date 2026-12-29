import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { withTestRepo } from '../../../test-utils/index.ts';
import { addScripts } from '../src/package-json.ts';

describe('addScripts()', () => {
	it('should keep the other scripts, the indentation and the line breaks', async () => {
		await withTestRepo((repo) => {
			for (const [indent, lineBreak] of [
				['  ', '\n'],
				['\t', '\n'],
				['    ', '\r\n'],
			] as const) {
				const lines = (...scripts: string[]) =>
					[
						'{',
						`${indent}"name": "site",`,
						`${indent}"scripts": {`,
						scripts.map((script) => `${indent}${indent}${script}`).join(`,${lineBreak}`),
						`${indent}}`,
						'}',
						'',
					].join(lineBreak);

				repo.writeFile('package.json', lines('"test": "node --test"'));
				addScripts(repo.getRepoPath());

				assert.equal(
					readFileSync(repo.getFilePath('package.json'), 'utf8'),
					lines(
						'"test": "node --test"',
						'"lunaria:build": "lunaria build"',
						'"lunaria:preview": "lunaria preview"',
					),
				);
			}
		});
	});

	it('should keep your own versions of the scripts', async () => {
		await withTestRepo((repo) => {
			const scripts = { 'lunaria:build': 'lunaria build && pagefind', test: 'node --test' };
			repo.writeFile('package.json', JSON.stringify({ scripts }));
			addScripts(repo.getRepoPath());

			assert.deepEqual(JSON.parse(readFileSync(repo.getFilePath('package.json'), 'utf8')), {
				scripts: { ...scripts, 'lunaria:preview': 'lunaria preview' },
			});
		});
	});

	it('should read a file that starts with a byte order mark', async () => {
		await withTestRepo((repo) => {
			repo.writeFile('package.json', '\ufeff{\n  "name": "site"\n}\n');
			addScripts(repo.getRepoPath());

			assert.deepEqual(JSON.parse(readFileSync(repo.getFilePath('package.json'), 'utf8')), {
				name: 'site',
				scripts: { 'lunaria:build': 'lunaria build', 'lunaria:preview': 'lunaria preview' },
			});
		});
	});
});
