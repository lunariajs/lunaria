import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { preview } from '../../../src/dashboard/preview.ts';
import { createConfigFile, sampleValidConfig, startPreview } from '../../utils.ts';

describe('Preview', () => {
	const directories: string[] = [];
	const servers: Array<{ close: () => void }> = [];

	function makeOutDir() {
		const root = mkdtempSync(join(tmpdir(), 'lunaria-preview-'));
		directories.push(root);

		const outDir = join(root, 'out');
		mkdirSync(join(outDir, 'ja'), { recursive: true });
		mkdirSync(join(outDir, '_lunaria'));
		writeFileSync(join(outDir, 'index.html'), '<title>Overview</title>');
		writeFileSync(join(outDir, 'ja', 'index.html'), '<title>Japanese</title>');
		writeFileSync(join(outDir, '_lunaria', 'dashboard.css'), 'body {}');
		writeFileSync(join(root, 'secret.txt'), 'secret');

		return { root, outDir };
	}

	after(() => {
		for (const server of servers) server.close();

		// A process that was just stopped can hold its folder for a moment on Windows.
		for (const directory of directories) {
			rmSync(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
		}
	});

	it('should serve nested pages and assets from the output directory', async () => {
		const { outDir } = makeOutDir();
		const { port, server } = await preview({ outDir, port: 0 });
		servers.push(server);

		assert.ok(['127.0.0.1', '::1'].includes((server.address() as AddressInfo).address));

		for (const [path, type, contents] of [
			['/', 'text/html', '<title>Overview</title>'],
			['/ja/', 'text/html', '<title>Japanese</title>'],
			['/ja/index.html', 'text/html', '<title>Japanese</title>'],
			['/_lunaria/dashboard.css', 'text/css', 'body {}'],
		] as const) {
			const response = await fetch(`http://localhost:${port}${path}`);
			assert.equal(response.status, 200, path);
			assert.ok(response.headers.get('content-type')?.startsWith(type), path);
			assert.equal(await response.text(), contents);
		}

		for (const path of ['/missing.html', '/../secret.txt', '/..%2Fsecret.txt', '/%E0%A4%A']) {
			const response = await fetch(`http://localhost:${port}${path}`);
			assert.equal(response.status, 404, path);
			assert.notEqual(await response.text(), 'secret');
		}
	});

	it('should send a folder without a trailing slash to the one with it', async () => {
		const { outDir } = makeOutDir();
		writeFileSync(join(outDir, 'ja', 'chart.webp'), 'webp');
		const { port, server } = await preview({ outDir, port: 0 });
		servers.push(server);

		// The links of a page are relative to its folder, so it is only served with the slash.
		for (const [path, location] of [
			['/ja', './ja/'],
			['/ja?locale=ja', './ja/?locale=ja'],
		] as const) {
			const response = await fetch(`http://localhost:${port}${path}`, { redirect: 'manual' });
			assert.equal(response.status, 301, path);
			assert.equal(response.headers.get('location'), location, path);
		}

		const response = await fetch(`http://localhost:${port}/ja`);
		assert.equal(response.url, `http://localhost:${port}/ja/`);
		assert.equal(await response.text(), '<title>Japanese</title>');

		const image = await fetch(`http://localhost:${port}/ja/chart.webp`);
		assert.equal(image.headers.get('content-type'), 'image/webp');
	});

	it('should fail when there is no dashboard to preview', async () => {
		const { root } = makeOutDir();

		await assert.rejects(preview({ outDir: join(root, 'empty'), port: 0 }), /lunaria build/);
	});

	it('should use another port when the requested one is taken', async () => {
		const { outDir } = makeOutDir();
		const first = await preview({ outDir, port: 0 });
		const second = await preview({ outDir, port: first.port });
		servers.push(first.server, second.server);

		assert.notEqual(second.port, first.port);
		assert.equal((await fetch(`http://localhost:${second.port}/`)).status, 200);
	});

	it('should reject a port that is not a valid number', async () => {
		const { outDir } = makeOutDir();

		for (const port of [Number.NaN, -1, 70000, 80.5]) {
			await assert.rejects(preview({ outDir, port }), /port/);
		}
	});

	it('should be the server that `lunaria preview` runs', { timeout: 30_000 }, async () => {
		const { root } = makeOutDir();
		writeFileSync(
			join(root, 'lunaria.config.mjs'),
			createConfigFile({ ...sampleValidConfig, outDir: './out' }),
		);

		const { port, stop } = await startPreview(root, '0');

		try {
			const response = await fetch(`http://localhost:${port}/ja/`);
			assert.equal(response.status, 200);
			assert.equal(await response.text(), '<title>Japanese</title>');
		} finally {
			await stop();
		}
	});
});
