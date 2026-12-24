import {
	existsSync,
	mkdirSync,
	readdirSync,
	realpathSync,
	renameSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { Worker } from 'node:worker_threads';
import { loadConfig } from '../../config/config.ts';
import { logoImages } from '../../dashboard/data/paths.ts';
import { AssetNotFound, OutDirContainsFile, OutDirContainsProject } from '../../errors/errors.ts';
import { createLunaria } from '../../index.ts';
import { createLogger, style } from '../../logger/logger.ts';
import { isInside, isUrl } from '../../utils/utils.ts';
import type { CommandOptions } from '../types.ts';
import { serializeStatus } from './serialize.ts';

export async function build(options: CommandOptions) {
	const logger = createLogger({ label: 'build' });

	const lunaria = await createLunaria({
		config: options.config ? await loadConfig(options.config) : undefined,
	});

	// The output directory can be a link.
	const outDir = existsSync(lunaria.config.outDir)
		? realpathSync(lunaria.config.outDir)
		: resolve(lunaria.config.outDir);
	const cwd = realpathSync(process.cwd());
	const statusPath = join(outDir, 'status.json');
	const shownOutDir = `${relative('', lunaria.config.outDir).split(sep).join('/')}/`;
	const { dashboard } = lunaria.config;

	if (isInside(outDir, cwd)) throw new Error(OutDirContainsProject(outDir));

	// An asset that can't be copied shouldn't delete the last output.
	if (dashboard) {
		for (const path of [
			...dashboard.customCss,
			...dashboard.favicon.filter((path) => !isUrl(path)),
			...logoImages(dashboard.logo).map(({ file }) => file),
		]) {
			if (!path) continue;
			if (!existsSync(path)) throw new Error(AssetNotFound(resolve(path)));
			if (isInside(outDir, realpathSync(path))) throw new Error(OutDirContainsFile(outDir, path));
		}
	}

	const statusStartTime = performance.now();
	logger.info(style('dim', 'Building the status…'));

	const status = await lunaria.getFullStatus();

	// External files are in the clone.
	const trackedInOutDir = lunaria.config.external
		? undefined
		: status
				.flatMap((entry) => [entry.source.path, ...entry.localizations.map(({ path }) => path)])
				.find((path) => isInside(outDir, resolve(cwd, path)));
	if (trackedInOutDir) {
		throw new Error(OutDirContainsFile(outDir, trackedInOutDir));
	}

	/*
	 * A failed status shouldn't delete the last output. Deleting thousands of files is slow, so they
	 * are moved away and deleted in the background. Directories that can't be moved are emptied.
	 */
	const lastOutDir = `${outDir}.lunaria-old`;

	// A stopped build can leave this behind.
	rmSync(lastOutDir, { recursive: true, force: true });

	try {
		renameSync(outDir, lastOutDir);
	} catch {
		for (const entry of existsSync(outDir) ? readdirSync(outDir) : []) {
			rmSync(join(outDir, entry), { recursive: true, force: true });
		}
	}

	// Errors are thrown at the end.
	const deleting = new Promise<void>((resolve, reject) => {
		new Worker(
			'require("node:fs").rmSync(require("node:worker_threads").workerData, { recursive: true, force: true })',
			{ eval: true, workerData: lastOutDir },
		)
			.once('error', reject)
			.once('exit', () => resolve());
	});

	mkdirSync(outDir, { recursive: true });
	writeFileSync(statusPath, JSON.stringify(serializeStatus(status), null, 2));

	logger.info(
		`${style('green', '✓')} Status built to ${style('blue', `${shownOutDir}status.json`)} ${style('dim', getFormattedTime(statusStartTime))}`,
	);

	const dashboardStartTime = performance.now();
	if (dashboard) logger.info(style('dim', 'Building the dashboard…'));

	// The last output is deleted even if the dashboard fails.
	const [built, deleted] = await Promise.allSettled([
		dashboard &&
			import('../../dashboard/build.ts').then(({ buildDashboard }) =>
				buildDashboard({ lunaria, status, outDir }),
			),
		deleting,
	]);
	if (built.status === 'rejected') throw built.reason;
	if (deleted.status === 'rejected') throw deleted.reason;

	if (dashboard) {
		logger.info(
			`${style('green', '✓')} Dashboard built to ${style('blue', shownOutDir)} ${style('dim', getFormattedTime(dashboardStartTime))}`,
		);
	}
}

function getFormattedTime(start: number) {
	const milliseconds = performance.now() - start;
	if (milliseconds < 1000) return `${Math.round(milliseconds)}ms`;

	const seconds = milliseconds / 1000;
	return `${seconds.toFixed(2)}s`;
}
