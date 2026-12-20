import { resolve } from 'node:path';
import { loadConfig } from '../../config/config.ts';
import { preview as serveDashboard } from '../../dashboard/preview.ts';
import { DashboardTurnedOff } from '../../errors/errors.ts';
import { runSetupHook } from '../../integrations/integrations.ts';
import { createLogger, style } from '../../logger/logger.ts';
import type { CommandOptions } from '../types.ts';

export async function preview(options: CommandOptions) {
	const logger = createLogger({ label: 'preview' });

	const config = await runSetupHook(await loadConfig(options.config), logger);

	if (!config.dashboard) throw new Error(DashboardTurnedOff);

	const { port } = await serveDashboard({
		outDir: resolve(config.outDir),
		port: options.port ? Number.parseInt(options.port, 10) : undefined,
	});

	logger.info(`Server open on ${style('blue', `http://localhost:${port}/`)}`);
	logger.info(`Press ${style('bold', 'CTRL + C')} to close it.`);
}
