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
		getDictionaryKeys: async (_path: string, contents: string) => JSON.parse(contents),
		getKeyChanges: () => new Map([['["title"]', { previous: 'Last updated:' }]]),
	} as unknown as Lunaria;

	const entry = makeEntry({
		path: 'src/i18n/en/ui.json',
		type: 'dictionary',
		localizations: {
			es: { status: 'outdated', missingKeys: [['bye']], outdatedKeys: [['title']] },
			ja: 'missing',
		},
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
				key('footer', 'Hecho con Astro'),
			]);
		}
	}

	it('should tell where each key of the source stands in a localization', async () => {
		const [keys] = await readKeys(lunaria, [entry]);

		// Every page shares the list.
		assert.ok(Object.isFrozen(keys?.es?.keys));
		assert.deepEqual(keys?.es?.keys, [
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
		const [keys] = await readKeys(lunaria, [entry]);

		assert.deepEqual(
			keys?.ja?.keys.map(({ status }) => status),
			['missing', 'missing', 'missing', 'optional', 'optional', 'missing'],
		);
	});

	it('should keep the texts that only a localization has', async () => {
		const [keys] = await readKeys(lunaria, [entry]);

		assert.deepEqual(keys?.es?.extraTexts, [{ key: ['footer'], text: 'Hecho con Astro' }]);
		assert.deepEqual(keys?.ja?.extraTexts, []);
	});

	it('should have no keys for a file that is not a dictionary', async () => {
		const page = makeEntry({ path: 'src/content/en/a.mdx', localizations: { es: 'missing' } });

		assert.deepEqual(await readKeys(lunaria, [page]), [undefined]);
	});
});
