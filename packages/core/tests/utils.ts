import { strict as assert } from 'node:assert';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import type { LunariaUserConfig } from '../src/config/types.ts';
import type { CompleteLunariaUserConfig } from '../src/integrations/types.ts';
import type { LunariaStatus } from '../src/status/types.ts';

const cliPath = fileURLToPath(new URL('../src/cli/index.ts', import.meta.url));

// The CLI runs from source in processes of its own, which need tsx (Node can't load .tsx files)
// and the tests' tsconfig.
process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --import=${import.meta.resolve('tsx')}`;
process.env.TSX_TSCONFIG_PATH = fileURLToPath(new URL('./tsconfig.json', import.meta.url));

export const sampleValidConfig: CompleteLunariaUserConfig = {
	repository: {
		name: 'yanthomasdev/lunaria',
	},
	sourceLocale: {
		label: 'English',
		lang: 'en',
	},
	locales: [
		{
			label: 'Spanish',
			lang: 'es',
		},
	],
	files: [
		{
			include: ['src/content/**/*.mdx'],
			pattern: 'src/content/@lang/@path',
			type: 'universal',
		},
	],
};

export function createConfigFile(config: LunariaUserConfig) {
	return `export default ${JSON.stringify(config, null, '\t')};\n`;
}

export function runCli(
	cwd: string,
	args: string[],
	nodeArgs: string[] = [],
	env: NodeJS.ProcessEnv = {},
) {
	return spawnSync(process.execPath, [...nodeArgs, cliPath, ...args], {
		cwd,
		env: { ...process.env, ...env },
		encoding: 'utf8',
	});
}

export async function startPreview(cwd: string, port: string) {
	const server = spawn(process.execPath, [cliPath, 'preview', '--port', port], { cwd });
	// Listened for right away, since the server can exit before `stop()` is called.
	const exited = once(server, 'exit');
	let output = '';

	return {
		port: await new Promise<string>((resolve, reject) => {
			// Read for as long as it runs, since the server stops once it can't write its next line.
			server.stdout.on('data', (chunk) => {
				output += chunk;
				const [, openPort] = output.match(/localhost:(\d+)/) ?? [];
				if (openPort) resolve(openPort);
			});
			exited.then(() => reject(new Error(`The preview stopped before it was open: ${output}`)));
		}),
		stop: async () => {
			server.kill();
			await exited;
		},
	};
}

export function getLocalization(status: LunariaStatus[number], lang: string) {
	const localization = status.localizations.find((localization) => localization.lang === lang);
	assert.ok(localization, `Expected a localization entry for ${lang}.`);
	return localization;
}
