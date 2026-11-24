import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { DashboardNotFound } from '../errors/errors.ts';

export const contentTypes: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.ico': 'image/x-icon',
};

export async function preview({ outDir, port = 3000 }: { outDir: string; port?: number }) {
	if (!existsSync(join(outDir, 'index.html'))) throw new Error(DashboardNotFound.message(resolve(outDir)));

	if (!Number.isInteger(port) || port < 0 || port > 65535) {
		throw new Error('The port to preview on should be a whole number between 0 and 65535.');
	}

	const server = http.createServer((request, response) =>
		serveDashboardFile(outDir, request, response, () => {
			response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
			response.end('Not found');
		}),
	);

	return { port: await listen(server, port), server };
}

/**
 * Serves a file of the dashboard in `outDir`, or calls `next` when there is none. Under a mount
 * path, as in Connect, `url` is relative to it and `originalUrl` is the full one.
 */
export async function serveDashboardFile(
	outDir: string,
	request: IncomingMessage & { originalUrl?: string | undefined },
	response: ServerResponse,
	next: () => void,
	{ trailingSlash = true }: { trailingSlash?: boolean } = {},
) {
	const found = await findFile(resolve(outDir), request, trailingSlash).catch(() => undefined);
	if (!found) return next();

	if ('redirect' in found) {
		response.writeHead(301, { Location: found.redirect }).end();
		return;
	}

	response.writeHead(200, {
		'Content-Type': contentTypes[extname(found.file)] ?? 'application/octet-stream',
	});
	response.end(found.contents);
}

/** Throws when the file is missing or the URL can't be decoded. */
async function findFile(
	root: string,
	request: IncomingMessage & { originalUrl?: string | undefined },
	trailingSlash: boolean,
) {
	const file = resolve(
		root,
		`.${decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)}`,
	);

	// An encoded `..` survives the URL's own normalization.
	if (file !== root && !file.startsWith(root + sep)) return undefined;
	if (!(await stat(file)).isDirectory()) return { file, contents: await readFile(file) };

	const { pathname, search } = new URL(
		request.originalUrl ?? request.url ?? '/',
		'http://localhost',
	);

	// Relative links need the trailing slash. The redirect is relative too, so it can't leave the
	// host.
	if (trailingSlash && !pathname.endsWith('/')) {
		return { redirect: `./${pathname.split('/').at(-1)}/${search}` };
	}

	const index = join(file, 'index.html');
	return { file: index, contents: await readFile(index) };
}

function listen(server: http.Server, port: number) {
	return new Promise<number>((resolvePort, reject) => {
		server.once('error', (error: NodeJS.ErrnoException) => {
			if (error.code === 'EADDRINUSE' && port !== 0) {
				listen(server, 0).then(resolvePort, reject);
				return;
			}

			reject(error);
		});

		// `localhost` can resolve to ::1 while another server holds the port on 127.0.0.1.
		server.listen(port, '127.0.0.1', () => {
			resolvePort((server.address() as AddressInfo).port);
		});
	});
}
