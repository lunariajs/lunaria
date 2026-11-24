import {
	existsSync,
	mkdirSync,
	readdirSync,
	realpathSync,
	renameSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { Worker } from 'node:worker_threads';
import { loadConfig } from '../../config/config.ts';
import { logoImages } from '../../dashboard/data/paths.ts';
import {
	AssetNotFound,
	OutDirContainsProject,
	OutDirContainsTrackedFile,
} from '../../errors/errors.ts';
import { createLunaria } from '../../index.ts';
import { serializeStatus } from '../../status/serialize.ts';
import { isUrl } from '../../utils/utils.ts';
import { bold, createCommandLogger, highlight } from '../console.ts';
import { createLunariaFromOptions, getFormattedTime } from '../helpers.ts';
import type { BuildOptions } from '../types.ts';

export async function build(options: BuildOptions) {
	const logger = createCommandLogger('build');
	const buildStartTime = performance.now();

	const lunaria = await createLunariaFromOptions(options);

	// The folder a linked output directory leads to, so it's that one that is emptied and written to.
	const outDir = existsSync(lunaria.config.outDir)
		? realpathSync(lunaria.config.outDir)
		: resolve(lunaria.config.outDir);
	const cwd = realpathSync(process.cwd());
	const statusPath = join(outDir, 'status.json');
	const { dashboard } = lunaria.config;

	const isInOutDir = (path: string) => {
		const fromOutDir = relative(outDir, resolve(cwd, path));

		return fromOutDir !== '..' && !fromOutDir.startsWith(`..${sep}`) && !isAbsolute(fromOutDir);
	};

	if (isInOutDir(cwd)) throw new Error(OutDirContainsProject.message(outDir));

	// Check dashboard assets before anything is deleted, so a missing one keeps the last output.
	for (const path of dashboard
		? [
				...dashboard.customCss,
				// An image on another site has no file.
				...dashboard.favicon.filter((path) => !isUrl(path)),
				...logoImages(dashboard.logo).map(({ file }) => file),
			]
		: []) {
		if (path && !existsSync(resolve(path))) throw new Error(AssetNotFound.message(resolve(path)));
	}

	logger.info(`Output directory: ${highlight(outDir)}`);

	/** Status */
	const statusStartTime = performance.now();
	logger.info('Building status...');

	const status = await lunaria.getFullStatus();

	// An external repository's files are in its clone, which is never in the output.
	const trackedInOutDir = lunaria.config.external
		? undefined
		: status
				.flatMap((entry) => [entry.source.path, ...entry.localizations.map(({ path }) => path)])
				.find(isInOutDir);
	if (trackedInOutDir) {
		throw new Error(OutDirContainsTrackedFile.message(outDir, trackedInOutDir));
	}

	// Empty the output only once the status is built, so a failed build keeps the last one.
	// Deleting thousands of files is slow, so the old output is moved aside and deleted in a worker
	// while the build goes on. When it can't be moved, like a mounted volume or a folder a shell has
	// open, it is emptied in place.
	const lastOutDir = `${outDir}.lunaria-old`;

	// Left over only when a build stopped before it finished deleting.
	rmSync(lastOutDir, { recursive: true, force: true });

	try {
		renameSync(outDir, lastOutDir);
	} catch {
		for (const entry of existsSync(outDir) ? readdirSync(outDir) : []) {
			rmSync(join(outDir, entry), { recursive: true, force: true });
		}
	}

	// Its errors are thrown at the end.
	const deleting = new Promise<unknown>((resolve) => {
		new Worker(
			'require("node:fs").rmSync(require("node:worker_threads").workerData, { recursive: true, force: true })',
			{ eval: true, workerData: lastOutDir },
		)
			.once('error', resolve)
			.once('exit', () => resolve(undefined));
	});

	mkdirSync(outDir, { recursive: true });
	writeFileSync(statusPath, JSON.stringify(serializeStatus(status), null, 2));

	logger.success(`Completed in ${getFormattedTime(statusStartTime, performance.now())}`);

	/** Dashboard */
	const dashboardStartTime = performance.now();
	if (dashboard) logger.info('Building dashboard...');

	// Wait for the deletion even when the dashboard fails, so the old output is gone at the end.
	const [built, deleted] = await Promise.allSettled([
		// A build without the dashboard doesn't need its code.
		dashboard &&
			import('../../dashboard/build.ts').then(({ buildDashboard }) =>
				buildDashboard({ lunaria, status, outDir }, dashboard),
			),
		deleting,
	]);
	if (built.status === 'rejected') throw built.reason;
	if (deleted.status === 'fulfilled' && deleted.value) throw deleted.value;

	if (dashboard) {
		logger.success(`Completed in ${getFormattedTime(dashboardStartTime, performance.now())}`);
	}

	/** End build */
	logger.info(
		`${bold('Complete!')} Built in ${getFormattedTime(buildStartTime, performance.now())}`,
	);
}
