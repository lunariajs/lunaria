import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { checkTexts } from '../../../test-utils/index.ts';
import { readTexts } from '../src/i18n/index.ts';
import lunaria from '../src/index.ts';
import { createNotice, type Pages } from '../src/runtime.ts';

const texts = readTexts(['en', 'en-US', 'pt-BR']);

describe('lunaria()', () => {
	it('should explain a route that names no folder', () => {
		for (const route of ['', '/']) {
			assert.throws(() => lunaria({ route }), /`route`.*is empty/);
		}

		assert.doesNotThrow(() => lunaria({ route: '/docs/lunaria/' }));
	});
});

describe('readTexts()', () => {
	it('should have the same keys, shapes and placeholders in every language', () => {
		checkTexts(join(import.meta.dirname, '../src/i18n'));
	});

	it('should only have the languages Lunaria has texts in, also through their base language', () => {
		assert.deepEqual(Object.keys(readTexts(['xx-YY'])), ['en']);
		assert.deepEqual(readTexts(['en-GB'])['en-GB'], texts.en);
	});
});

const textOf = (notice: ReturnType<typeof createNotice>) =>
	notice?.parts.map(({ text }) => text).join('') ?? '';

describe('createNotice()', () => {
	const path = 'src/content/docs/pt/guide.md';

	// The integration passes the pages as JSON.
	const outdated = (commits: number, href?: string) =>
		({
			status: 'outdated',
			since: '2026-03-04T12:00:00.000Z',
			commits,
			href,
		}) as const;

	const noticeOf = (
		page: Pages[string],
		lang: string,
		options: { notice?: string | Record<string, string>; sourceLang?: string } = {},
	) => createNotice({ pages: { [path]: page }, sourceLang: 'en', texts, ...options }, path, lang);

	it("should write Lunaria's own text, with a link to the changes when there is one", () => {
		assert.deepEqual(noticeOf(outdated(3, '/lunaria/es/guide.md/'), 'en')?.parts, [
			{ text: 'This page is ', href: undefined },
			{ text: 'missing 3 commits from the source content', href: '/lunaria/es/guide.md/' },
			{ text: ' since March 4, 2026.', href: undefined },
		]);
		assert.deepEqual(noticeOf(outdated(1), 'en')?.parts, [
			{ text: 'This page is ', href: undefined },
			{ text: 'missing 1 commit from the source content', href: undefined },
			{ text: ' since March 4, 2026.', href: undefined },
		]);
	});

	it('should only link the first part in square brackets', () => {
		assert.deepEqual(
			noticeOf(outdated(1, '/lunaria/'), 'en', { notice: '[Behind] since {date} [sic].' })?.parts,
			[
				{ text: '', href: undefined },
				{ text: 'Behind', href: '/lunaria/' },
				{ text: ' since March 4, 2026 ', href: undefined },
				{ text: 'sic', href: undefined },
				{ text: '.', href: undefined },
			],
		);
	});

	it('should write the date and numbers in the language of the text', () => {
		assert.deepEqual(
			noticeOf(outdated(1200, '/lunaria/'), 'pt-BR', {
				notice: {
					'pt-BR': 'Desatualizada desde {date}: {commits} commits, {unknown}.',
				},
			})?.parts,
			[
				{
					text: 'Desatualizada desde 4 de março de 2026: 1.200 commits, {unknown}.',
					href: undefined,
				},
			],
		);

		// Languages without a text use English.
		assert.equal(
			textOf(noticeOf(outdated(2), 'fr')),
			'This page is missing 2 commits from the source content since March 4, 2026.',
		);

		assert.equal(
			textOf(noticeOf(outdated(2), 'fr', { notice: 'Since {date}.' })),
			'Since March 4, 2026.',
		);
	});

	it('should write the date of a locale that is not a valid language tag', () => {
		const notice = { pt_BR: 'Desde {date}.', zh_: 'Since {date}.' };

		assert.equal(textOf(noticeOf(outdated(1), 'pt_BR', { notice })), 'Desde 4 de março de 2026.');
		assert.equal(textOf(noticeOf(outdated(1), 'zh_', { notice })), 'Since March 4, 2026.');
	});

	it("should take Lunaria's own text in the page's language over the site's in the source's", () => {
		const notice = { 'pt-BR': 'Desatualizada desde {date}.' };

		assert.equal(
			textOf(noticeOf(outdated(1), 'pt-BR', { notice, sourceLang: 'pt-BR' })),
			'Desatualizada desde 4 de março de 2026.',
		);

		// Lunaria has an English text.
		assert.equal(
			textOf(noticeOf(outdated(1), 'en-US', { notice, sourceLang: 'pt-BR' })),
			'This page is missing 1 commit from the source content since March 4, 2026.',
		);

		// Lunaria doesn't have a Japanese text.
		assert.equal(
			textOf(noticeOf(outdated(1), 'ja', { notice, sourceLang: 'pt-BR' })),
			'Desatualizada desde 4 de março de 2026.',
		);
	});

	it('should tell the language of the text, which is not always the one of the page', () => {
		const notice = { ar: 'قديمة منذ {date}.', pt_BR: 'Desde {date}.' };

		assert.equal(noticeOf(outdated(1), 'ar')?.lang, 'en');
		assert.equal(noticeOf(outdated(1), 'ar', { notice })?.lang, 'ar');
		assert.equal(noticeOf(outdated(1), 'pt_BR', { notice })?.lang, 'pt-BR');
		assert.equal(
			noticeOf(outdated(1), 'ar', { notice: 'Desde {date}.', sourceLang: 'pt' })?.lang,
			'pt',
		);
		assert.equal(noticeOf({ status: 'uncommitted' }, 'ar')?.lang, 'en');
	});

	it('should tell a dev server that a file is not committed yet', () => {
		assert.match(textOf(noticeOf({ status: 'uncommitted' }, 'ja')), /not committed yet/);
	});

	it('should return nothing for a page that is up to date', () => {
		assert.equal(createNotice({ pages: {}, sourceLang: 'en', texts }, path, 'en'), undefined);
	});

	it('should write one text for every language in the language of the source', () => {
		assert.equal(
			textOf(noticeOf(outdated(1), 'pt-BR', { notice: 'Behind since {date}.' })),
			'Behind since March 4, 2026.',
		);
	});

	it("should write the text of the page's language, with a link to the changes", () => {
		const page = outdated(1, '/lunaria/');
		const notice = { ja: '{date}から[古くなっています]。' };

		assert.deepEqual(noticeOf(page, 'ja', { notice })?.parts, [
			{ text: '2026年3月4日から', href: undefined },
			{ text: '古くなっています', href: '/lunaria/' },
			{ text: '。', href: undefined },
		]);
		assert.deepEqual(noticeOf(page, 'en', { notice })?.parts, [
			{ text: 'This page is ', href: undefined },
			{ text: 'missing 1 commit from the source content', href: '/lunaria/' },
			{ text: ' since March 4, 2026.', href: undefined },
		]);
	});
});
