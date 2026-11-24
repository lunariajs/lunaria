import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { readHistory } from '../../../src/dashboard/data/pages.ts';
import { Lunaria } from '../../../src/index.ts';
import { makeEntry } from '../fixtures.ts';

describe('Source history', () => {
	const commit = (date: string, message: string) => ({
		author: { name: 'Luna', email: 'luna@example.com' },
		message,
		body: '',
		date: new Date(`${date}T00:00:00Z`),
		hash: message,
		refs: '',
	});

	const git = {
		getFileCommits: async () => [
			commit('2026-11-10', 'Rewrite the intro'),
			commit('2026-10-01', 'fix typo'),
			commit('2026-01-01', 'Add the page'),
		],
		isTrackedCommit: (_path: string, { message }: { message: string }) => message !== 'fix typo',
		getFileContentsAt: async (_path: string, hash: string) => `as of: ${hash}\nline 2\nline 3\n`,
	} as unknown as Lunaria['git'];

	// `getSourceChanges()` only reads this from the instance.
	const withGit = (answers: Lunaria['git']) => new Lunaria({} as never, answers, {} as never, '');

	it('should list the source commits since each localization was last updated', async () => {
		const entry = makeEntry({
			path: 'src/content/en/a.mdx',
			localizations: {
				es: { status: 'outdated', date: '2026-06-01' },
				fr: { status: 'up-to-date', date: '2026-12-01' },
				ja: 'missing',
			},
		});
		entry.source.contents = 'as of: now\nline 2\nline three\nline 4\n';

		const [history] = await readHistory(withGit(git), [entry]);

		assert.equal(history?.added?.toISOString(), '2026-01-01T00:00:00.000Z');
		assert.deepEqual(
			history?.changes.es?.commits.map(({ commit, tracked }) => [commit.message, tracked]),
			[
				['Rewrite the intro', true],
				['fix typo', false],
			],
		);
		// The source as it was at the last update, to compare with the source as it is.
		assert.equal(history?.changes.es?.base, 'as of: Add the page\nline 2\nline 3\n');
		assert.equal(history?.changes.es?.diff?.added, 3);
		assert.deepEqual(history?.changes.fr, { commits: [], base: undefined, diff: undefined });
		assert.equal(history?.changes.ja, undefined);
	});

	it('should not read the old source when only ignored commits came since', async () => {
		const entry = makeEntry({
			path: 'src/content/en/a.mdx',
			localizations: { es: { status: 'up-to-date', date: '2026-06-01' } },
		});

		const [history] = await readHistory(
			withGit({
				...git,
				getFileCommits: async () => [
					commit('2026-10-01', 'fix typo'),
					commit('2026-01-01', 'Add the page'),
				],
			} as unknown as Lunaria['git']),
			[entry],
		);

		assert.equal(history?.changes.es?.commits.length, 1);
		assert.equal(history?.changes.es?.base, undefined);
		assert.equal(history?.changes.es?.diff, undefined);
	});

	it('should read the old source once for the locales that were updated at the same commit', async () => {
		const entry = makeEntry({
			path: 'src/content/en/a.mdx',
			localizations: {
				es: { status: 'outdated', date: '2026-06-01' },
				fr: { status: 'outdated', date: '2026-07-01' },
				ja: { status: 'outdated', date: '2025-12-01' },
			},
		});
		const read: string[] = [];

		const [history] = await readHistory(
			withGit({
				...git,
				getFileContentsAt: async (path: string, hash: string) => {
					read.push(`${hash}:${path}`);
					return 'old\n';
				},
			} as unknown as Lunaria['git']),
			[entry],
		);

		// Spanish and French were both last updated after "Add the page", and Japanese before it.
		assert.deepEqual(read, ['Add the page:src/content/en/a.mdx']);
		assert.equal(history?.changes.es?.base, 'old\n');
		assert.equal(history?.changes.fr?.base, 'old\n');
		assert.equal(history?.changes.ja?.base, undefined);
		assert.equal(history?.changes.es?.diff?.removed, 1);
		assert.equal(history?.changes.es?.diff, history?.changes.fr?.diff);
		assert.equal(history?.changes.ja?.diff, undefined);
	});

	it('should count the changed lines of a source checked out with the line endings of Windows', async () => {
		const entry = makeEntry({
			path: 'src/content/en/a.mdx',
			localizations: { es: { status: 'outdated', date: '2026-06-01' } },
		});
		entry.source.contents = 'as of: Add the page\r\nline 2\r\nline three\r\n';

		const [history] = await readHistory(withGit(git), [entry]);

		assert.equal(history?.changes.es?.diff?.added, 1);
	});

	it('should go without the old source when it can not be read', async () => {
		const entry = makeEntry({
			path: 'src/content/en/a.mdx',
			localizations: { es: { status: 'outdated', date: '2026-06-01' } },
		});

		const [history] = await readHistory(
			withGit({
				...git,
				getFileContentsAt: async () => {
					throw new Error('fatal: path exists on disk, but not in the commit');
				},
			} as unknown as Lunaria['git']),
			[entry],
		);

		assert.equal(history?.changes.es?.commits.length, 2);
		assert.equal(history?.changes.es?.base, undefined);
		assert.equal(history?.changes.es?.diff, undefined);
	});
});
