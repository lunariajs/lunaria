import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { readKeys } from '../../../src/dashboard/data/pages.ts';
import type { Lunaria } from '../../../src/index.ts';
import { makeEntry } from '../fixtures.ts';

describe('Dictionary keys', () => {
	const key = (name: string, text: string, optional = false) => ({
		key: name.split('.'),
		text,
		optional,
	});

	// Stands in for core. The contents passed in are the keys, as JSON.
	const lunaria = {
		getDictionaryKeys: async (_path: string, contents: string) => {
			if (contents === 'broken') throw new Error('The dictionary has an invalid structure.');
			return JSON.parse(contents);
		},
	} as Lunaria;

	const entry = makeEntry({
		path: 'src/i18n/en/ui.json',
		type: 'dictionary',
		localizations: { es: { status: 'outdated', missingKeys: [['bye']] }, ja: 'missing' },
	});
	entry.source.contents = JSON.stringify([
		key('hello', 'Hello'),
		key('title', 'Last updated on {date}'),
		key('bye', 'Bye'),
		key('a11y.skip', 'Skip to content', true),
		key('a11y.search', 'Search', true),
		key('inherited', 'Inherited'),
	]);

	for (const localization of entry.localizations) {
		if (localization.status !== 'missing') {
			localization.contents = JSON.stringify([
				key('hello', 'Hola'),
				key('title', 'Última actualización:'),
				key('a11y.search', 'Buscar', true),
			]);
		}
	}

	const history = (base: string | undefined) => [
		{
			added: new Date('2025-03-04'),
			changes: { es: { commits: [], base, diff: undefined }, ja: undefined },
		},
	];

	it('should tell where each key of the source stands in a localization', async () => {
		const [keys] = await readKeys(
			lunaria,
			[entry],
			history(
				JSON.stringify([key('hello', 'Hello'), key('title', 'Last updated:'), key('gone', 'Gone')]),
			),
		);

		// Every page shares the list.
		assert.ok(Object.isFrozen(keys?.es));
		assert.deepEqual(keys?.es, [
			{
				key: ['hello'],
				source: 'Hello',
				optional: false,
				text: 'Hola',
				previous: undefined,
				status: 'up-to-date',
			},
			{
				key: ['title'],
				source: 'Last updated on {date}',
				optional: false,
				text: 'Última actualización:',
				previous: 'Last updated:',
				status: 'outdated',
			},
			{
				key: ['bye'],
				source: 'Bye',
				optional: false,
				text: undefined,
				previous: undefined,
				status: 'missing',
			},
			{
				key: ['a11y', 'skip'],
				source: 'Skip to content',
				optional: true,
				text: undefined,
				previous: undefined,
				status: 'optional',
			},
			{
				key: ['a11y', 'search'],
				source: 'Search',
				optional: true,
				text: 'Buscar',
				previous: undefined,
				status: 'up-to-date',
			},
			// Core doesn't count it as missing, because another locale covers it.
			{
				key: ['inherited'],
				source: 'Inherited',
				optional: false,
				text: undefined,
				previous: undefined,
				status: 'up-to-date',
			},
		]);
	});

	it('should have every key missing in a locale without the file', async () => {
		const [keys] = await readKeys(lunaria, [entry], history(undefined));

		assert.deepEqual(
			keys?.ja?.map(({ status }) => status),
			['missing', 'missing', 'missing', 'optional', 'optional', 'missing'],
		);
	});

	it('should mark no key as changed when the earlier source can not be read', async () => {
		const [keys] = await readKeys(lunaria, [entry], history('broken'));

		assert.deepEqual(
			keys?.es?.map(({ status }) => status),
			['up-to-date', 'up-to-date', 'missing', 'optional', 'up-to-date', 'up-to-date'],
		);
	});

	it('should have no keys for a file that is not a dictionary', async () => {
		const page = makeEntry({ path: 'src/content/en/a.mdx', localizations: { es: 'missing' } });

		assert.deepEqual(await readKeys(lunaria, [page], history(undefined)), [undefined]);
	});
});
