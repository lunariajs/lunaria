import { strict as assert } from 'node:assert';
import { describe, it, type TestContext } from 'node:test';
import { stripVTControlCharacters, styleText } from 'node:util';
import { createLogger } from '../../src/logger/logger.ts';

describe('Logger', () => {
	it('should print info and debug to stdout, and warnings and errors to stderr with a marker', (t) => {
		const output = capture(t);
		const logger = createLogger({ level: 'debug', label: 'lunaria' });

		logger.info('a');
		logger.debug('b');
		logger.warn('c');
		logger.error('d');

		assert.equal(stripVTControlCharacters(output.stdout), '[lunaria] a\n[lunaria] b\n');
		assert.equal(stripVTControlCharacters(output.stderr), '[lunaria] ▲ c\n[lunaria] ✗ d\n');
	});

	it('should leave out the messages below its level', (t) => {
		const output = capture(t);

		createLogger({ label: 'info' }).debug('hidden');
		createLogger({ level: 'warn', label: 'warn' }).info('hidden');
		createLogger({ level: 'warn', label: 'warn' }).warn('shown');
		createLogger({ level: 'silent', label: 'silent' }).error('hidden');

		assert.equal(output.stdout, '');
		assert.equal(stripVTControlCharacters(output.stderr), '[warn] ▲ shown\n');
	});

	it('should fork with a new label and the same level', (t) => {
		const output = capture(t);
		const logger = createLogger({ level: 'warn', label: 'lunaria' }).fork('@lunariajs/test');

		logger.warn('x');
		logger.info('y');

		assert.equal(output.stdout, '');
		assert.equal(stripVTControlCharacters(output.stderr), '[@lunariajs/test] ▲ x\n');
	});

	it('should start the lines after the first under it', (t) => {
		const output = capture(t);

		createLogger({ label: 'lunaria' }).error('a\nb\n\nc');

		assert.equal(
			stripVTControlCharacters(output.stderr),
			'[lunaria] ✗ a\n          b\n\n          c\n',
		);
	});

	it('should color only a stream that has colors, and only the label and the marker', (t) => {
		const output = capture(t);
		setColors(t, { hasColors: false });

		createLogger({ label: 'lunaria' }).error('x');
		assert.equal(output.stderr, '[lunaria] ✗ x\n');

		output.stderr = '';
		setColors(t, { hasColors: true });
		createLogger({ label: 'lunaria' }).error('x');
		assert.equal(
			output.stderr,
			`${color(['bold', 'magenta'], '[lunaria]')} ${color('red', '✗')} x\n`,
		);
	});

	it('should give each command its own color, and integrations blue', (t) => {
		const output = capture(t);
		setColors(t, { hasColors: true });

		for (const label of ['build', 'preview', '@lunariajs/test']) createLogger({ label }).info('x');

		assert.equal(
			output.stdout,
			[
				`${color(['bold', 'cyan'], '[build]')} x\n`,
				`${color(['bold', 'green'], '[preview]')} x\n`,
				`${color(['bold', 'blue'], '[@lunariajs/test]')} x\n`,
			].join(''),
		);
	});

	it('should follow FORCE_COLOR, like for the piped output of CI', (t) => {
		const output = capture(t);

		setColors(t, { hasColors: undefined, force: '1' });
		createLogger({ label: 'lunaria' }).warn('x');
		assert.equal(
			output.stderr,
			`${color(['bold', 'magenta'], '[lunaria]')} ${color('yellow', '▲')} x\n`,
		);

		output.stderr = '';
		setColors(t, { hasColors: true, force: '0' });
		createLogger({ label: 'lunaria' }).warn('x');
		assert.equal(output.stderr, '[lunaria] ▲ x\n');
	});
});

function color(format: Parameters<typeof styleText>[0], text: string) {
	return styleText(format, text, { validateStream: false });
}

/** Until the test ends. An undefined `hasColors` is like a pipe. */
function setColors(t: TestContext, { hasColors, force }: { hasColors?: boolean; force?: string }) {
	const { FORCE_COLOR } = process.env;
	const streams = [process.stdout, process.stderr];
	const methods = streams.map((stream) => stream.hasColors);

	t.after(() => {
		streams.forEach((stream, index) => {
			stream.hasColors = methods[index] as typeof stream.hasColors;
		});

		if (FORCE_COLOR === undefined) delete process.env.FORCE_COLOR;
		else process.env.FORCE_COLOR = FORCE_COLOR;
	});

	for (const stream of streams) {
		stream.hasColors = (
			hasColors === undefined ? undefined : () => hasColors
		) as typeof stream.hasColors;
	}

	if (force === undefined) delete process.env.FORCE_COLOR;
	else process.env.FORCE_COLOR = force;
}

function capture(t: TestContext) {
	const output = { stdout: '', stderr: '' };

	for (const name of ['stdout', 'stderr'] as const) {
		t.mock.method(process[name], 'write', (chunk: string) => {
			output[name] += chunk;
			return true;
		});
	}

	return output;
}
