import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { detect, resolveCommand } from 'package-manager-detector';

export async function getInstallCommand(cwd: string, packages: string[]) {
	const packageManager = await detect({ cwd });
	const isPnpmRoot =
		packageManager?.name === 'pnpm' && existsSync(join(cwd, 'pnpm-workspace.yaml'));

	const command = resolveCommand(packageManager?.agent ?? 'npm', 'add', [
		// pnpm doesn't install at the root of a workspace without it.
		...(isPnpmRoot ? ['-w'] : []),
		...packages,
	]);

	return command ? [command.command, ...command.args].join(' ') : '';
}

export function runCommand(command: string, cwd: string) {
	return new Promise<{ isSuccessful: boolean; output: string }>((resolve) => {
		// npm and pnpm need a shell on Windows.
		const child = spawn(command, { cwd, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
		const output: string[] = [];

		// pnpm and Yarn write their errors to stdout.
		child.stdout.on('data', (chunk) => output.push(String(chunk)));
		child.stderr.on('data', (chunk) => output.push(String(chunk)));
		child.on('error', (error) => resolve({ isSuccessful: false, output: error.message }));
		child.on('close', (code) => resolve({ isSuccessful: code === 0, output: output.join('') }));
	});
}
