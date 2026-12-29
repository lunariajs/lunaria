import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { withTestRepo } from '../../../test-utils/index.ts';
import { isSupported, openProject } from '../src/project.ts';
import { findProjectType } from '../src/projects/index.ts';

describe('findProjectType()', () => {
	it('should find Astro and Starlight sites', async () => {
		await withTestRepo((repo) => {
			assert.equal(findProjectType(openProject(repo.getRepoPath())), undefined);

			writeSite({ picomatch: '4.0.0' });
			assert.equal(findProjectType(openProject(repo.getRepoPath())), undefined);

			writeSite({ astro: '^7.1.0' });
			assert.equal(findProjectType(openProject(repo.getRepoPath()))?.name, 'Astro');

			writeSite({ '@astrojs/starlight': '^0.43.0', astro: '^7.2.10' });
			assert.equal(findProjectType(openProject(repo.getRepoPath()))?.name, 'Starlight');

			// Some Windows editors add a byte order mark.
			repo.writeFile('package.json', '\ufeff{ "devDependencies": { "astro": "^7.1.0" } }');
			assert.equal(findProjectType(openProject(repo.getRepoPath()))?.name, 'Astro');

			function writeSite(dependencies: Record<string, string>) {
				repo.writeFile('package.json', JSON.stringify({ dependencies }));
			}
		});
	});
});

describe('isSupported()', () => {
	it('should tell whether the installed version is supported', async () => {
		await withTestRepo((repo) => {
			for (const [name, version, supported] of [
				['astro', '6.4.5', false],
				['astro', '7.0.0', true],
				['astro', '10.2.0', true],
				['@astrojs/starlight', '0.9.0', false],
				['@astrojs/starlight', '0.41.3', false],
				['@astrojs/starlight', '0.42.0', true],
				['@astrojs/starlight', '1.0.0', true],
			] as const) {
				repo.writeFileTree({
					'site/package.json': JSON.stringify({ dependencies: { [name]: '*' } }),
					// Workspaces can install packages above the site.
					[`node_modules/${name}/package.json`]: JSON.stringify({ version, exports: './index.js' }),
				});

				const project = openProject(repo.getFilePath('site'));
				const integration = findProjectType(project)?.integration;

				assert.ok(integration);
				assert.equal(project.getVersion(name), version);
				assert.equal(isSupported(project, integration), supported, `${name} ${version}`);
			}
		});
	});

	it('should read the version from package.json when nothing is installed', async () => {
		await withTestRepo((repo) => {
			for (const [range, version, supported] of [
				['^6.4.0', '6.4.0', false],
				['6.x', '6', false],
				['^7.1.0', '7.1.0', true],
				['>=7', '7', true],
				['latest', undefined, undefined],
				['catalog:', undefined, undefined],
			] as const) {
				repo.writeFile('package.json', JSON.stringify({ dependencies: { astro: range } }));

				const project = openProject(repo.getRepoPath());
				const integration = findProjectType(project)?.integration;

				assert.ok(integration);
				assert.equal(project.getVersion('astro'), version, range);
				assert.equal(isSupported(project, integration), supported, range);
			}
		});
	});
});
