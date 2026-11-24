import { resolve } from 'node:path';
import { loadConfig } from '../../config/config.ts';
import { preview as serveDashboard } from '../../dashboard/preview.ts';
import { DashboardTurnedOff } from '../../errors/errors.ts';
import { runSetupHook } from '../../integrations/integrations.ts';
import { bold, createCommandLogger, highlight } from '../console.ts';
import type { PreviewOptions } from '../types.ts';

export async function preview(options: PreviewOptions) {
	const logger = createCommandLogger('preview');

	const config = await runSetupHook(await loadConfig(options.config), logger);

	if (!config.dashboard) throw new Error(DashboardTurnedOff.message);

	const { port } = await serveDashboard({
		outDir: resolve(config.outDir),
		port: options.port ? Number.parseInt(options.port, 10) : undefined,
	});

	logger.info(`Server open on ${highlight(`http://localhost:${port}/`)}`);
	logger.info(`Press ${bold('CTRL + C')} to close it.`);
}
