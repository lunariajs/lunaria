import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { findLatestTrackedCommit } from '../../src/status/git.ts';

describe('Tracking', () => {
	const path = 'src/content/docs/en/test.mdx';

	const commit = ({ message = 'change the guide', body = '' }) => ({
		author: { name: 'John Doe', email: 'john.doe@email.com' },
		hash: 'hash',
		date: new Date('2021-09-01'),
		message,
		body,
		refs: '',
	});

	const latest = (body: string) =>
		findLatestTrackedCommit({ ignoredKeywords: [] }, path, [commit({ body })]);

	it('should skip commits including ignored keywords', () => {
		const tracking = {
			ignoredKeywords: ['fix typo', 'lunaria-ignore'],
		};

		const commits = [
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash1',
				date: new Date('2021-09-01'),
				message: 'fix typo in test.mdx',
				body: 'This is a test commit',
				refs: '',
			},
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash2',
				date: new Date('2021-08-01'),
				message: '[lunaria-ignore] random moving',
				body: 'This is a test commit',
				refs: '',
			},
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash3',
				date: new Date('2021-07-01'),
				message: 'latest valid change!',
				body: 'This is a test commit',
				refs: '',
			},
		];

		const latestTrackedCommit = findLatestTrackedCommit(
			tracking,
			'src/content/docs/en/test.mdx',
			commits,
		);

		assert.deepEqual(latestTrackedCommit, commits[2]);
	});

	it('should always ignore commits with `lunaria-ignore`', () => {
		const commits = [
			commit({ message: 'move the sidebar (lunaria-ignore)' }),
			commit({ message: 'rewrite the guide' }),
		];

		for (const ignoredKeywords of [[], ['typo']]) {
			assert.deepEqual(findLatestTrackedCommit({ ignoredKeywords }, path, commits), commits[1]);
		}
	});

	it('should read ignored keywords as plain text, whatever their case', () => {
		// As regexes, the first keyword would match any of its letters, and the second is invalid.
		const tracking = { ignoredKeywords: ['[i18nIgnore]', 'c++'] };
		const commits = [
			commit({ message: '[I18NIGNORE] reorder the sidebar' }),
			commit({ message: 'Fix the C++ sample' }),
			commit({ message: 'rewrite the guide' }),
		];

		assert.deepEqual(findLatestTrackedCommit(tracking, path, commits), commits[2]);
	});

	it('should take a tracker directive without a colon to be for every file', () => {
		for (const body of ['@lunaria-ignore', 'Format the files.\n\n@lunaria-ignore\n']) {
			assert.equal(latest(body), undefined, body);
		}

		assert.equal(latest('@lunaria-track')?.body, '@lunaria-track');
		// A word that only starts like one is not a directive.
		assert.equal(latest('@lunaria-ignored by mistake')?.body, '@lunaria-ignored by mistake');
	});

	it('should leave out a tracker directive whose colon lists nothing', () => {
		for (const body of ['@lunaria-ignore:', '@lunaria-ignore: ; \nMore text', '@lunaria-track:']) {
			assert.equal(latest(body)?.body, body, body);
		}

		assert.equal(latest('@lunaria-track:\n@lunaria-ignore:src/**'), undefined);
	});

	it('should read the paths of a tracker directive copied from GitHub', () => {
		// GitHub shows a path between invisible marks, and copying it can take either of them along.
		for (const copied of [`\u200e${path}\u200e`, `\u200e${path}`, `${path}\u200e`]) {
			assert.ok(latest(`@lunaria-track:other.mdx; ${copied}`), copied);
			assert.equal(latest(`@lunaria-ignore:${copied};other.mdx`), undefined, copied);
		}
	});

	it('should correctly evaluate `@lunaria-track` directive', () => {
		const tracking = {
			ignoredKeywords: ['fix typo', 'lunaria-ignore'],
		};

		const commits = [
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash1',
				date: new Date('2021-09-01'),
				message: 'fix code in test.mdx',
				body: '@lunaria-track:src/content/docs/en/test.mdx;src/content/docs/en/test2.mdx;src/content/docs/en/(test3|glob-test).mdx',
				refs: '',
			},
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash2',
				date: new Date('2021-08-01'),
				message: 'random moving',
				body: 'This is a test commit',
				refs: '',
			},
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash3',
				date: new Date('2021-07-01'),
				message: 'some changes',
				body: 'This is a test commit',
				refs: '',
			},
		];

		const latestTrackedCommitOne = findLatestTrackedCommit(
			tracking,
			'src/content/docs/en/test.mdx',
			commits,
		);

		const latestTrackedCommitTwo = findLatestTrackedCommit(
			tracking,
			'src/content/docs/en/another-file.mdx',
			commits,
		);

		const latestTrackedCommitThree = findLatestTrackedCommit(
			tracking,
			'src/content/docs/en/test2.mdx',
			commits,
		);

		const latestTrackedCommitFour = findLatestTrackedCommit(
			tracking,
			'src/content/docs/en/glob-test.mdx',
			commits,
		);

		assert.deepEqual(latestTrackedCommitOne, commits[0]);
		assert.deepEqual(latestTrackedCommitTwo, commits[1]);
		assert.deepEqual(latestTrackedCommitThree, commits[0]);
		assert.deepEqual(latestTrackedCommitFour, commits[0]);
	});

	it('should evaluate tracker directives when ignored keywords are empty', () => {
		const tracking = {
			ignoredKeywords: [],
		};

		const commits = [
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash1',
				date: new Date('2021-09-01'),
				message: 'update docs',
				body: '@lunaria-track:src/content/docs/en/other.mdx',
				refs: '',
			},
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash2',
				date: new Date('2021-08-01'),
				message: 'previous docs update',
				body: 'This is a test commit',
				refs: '',
			},
		];

		const latestTrackedCommit = findLatestTrackedCommit(
			tracking,
			'src/content/docs/en/test.mdx',
			commits,
		);

		assert.deepEqual(latestTrackedCommit, commits[1]);
	});

	it('should correctly evaluate `@lunaria-ignore` directive', () => {
		const tracking = {
			ignoredKeywords: ['fix typo', 'lunaria-ignore'],
		};

		const commits = [
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash1',
				date: new Date('2021-09-01'),
				message: 'fix code in test.mdx',
				body: '@lunaria-ignore:src/content/docs/en/test.mdx;src/content/docs/en/test2.mdx;src/content/docs/en/(test3|glob-test).mdx',
				refs: '',
			},
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash2',
				date: new Date('2021-08-01'),
				message: 'random moving',
				body: 'This is a test commit',
				refs: '',
			},
			{
				author: {
					name: 'John Doe',
					email: 'john.doe@email.com',
				},
				hash: 'hash3',
				date: new Date('2021-07-01'),
				message: 'some changes',
				body: 'This is a test commit',
				refs: '',
			},
		];

		const latestTrackedCommitOne = findLatestTrackedCommit(
			tracking,
			'src/content/docs/en/test.mdx',
			commits,
		);

		const latestTrackedCommitTwo = findLatestTrackedCommit(
			tracking,
			'src/content/docs/en/another-file.mdx',
			commits,
		);

		const latestTrackedCommitThree = findLatestTrackedCommit(
			tracking,
			'src/content/docs/en/test2.mdx',
			commits,
		);

		const latestTrackedCommitFour = findLatestTrackedCommit(
			tracking,
			'src/content/docs/en/glob-test.mdx',
			commits,
		);

		assert.deepEqual(latestTrackedCommitOne, commits[1]);
		assert.deepEqual(latestTrackedCommitTwo, commits[0]);
		assert.deepEqual(latestTrackedCommitThree, commits[1]);
		assert.deepEqual(latestTrackedCommitFour, commits[1]);
	});
});
