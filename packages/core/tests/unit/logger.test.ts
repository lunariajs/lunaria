import { strict as assert } from 'node:assert';
import { describe, it, type TestContext } from 'node:test';
import { stripVTControlCharacters } from 'node:util';
import { createLogger } from '../../src/logger/logger.ts';

describe('Logger', () => {
	it('should print info and debug to stdout, and warnings and errors to stderr, after the label', (t) => {
		const output = capture(t);
		const logger = createLogger({ level: 'debug', label: 'lunaria' });

		logger.info('a');
		logger.debug('b');
		logger.warn('c');
		logger.error('d');

		assert.equal(stripVTControlCharacters(output.stdout), '[lunaria] a\n[lunaria] b\n');
		assert.equal(stripVTControlCharacters(output.stderr), '[lunaria] c\n[lunaria] d\n');
	});

	it('should leave out the messages below its level', (t) => {
		const output = capture(t);

		createLogger({ label: 'info' }).debug('hidden');
		createLogger({ level: 'warn', label: 'warn' }).info('hidden');
		createLogger({ level: 'warn', label: 'warn' }).warn('shown');
		createLogger({ level: 'silent', label: 'silent' }).error('hidden');

		assert.equal(output.stdout, '');
		assert.equal(stripVTControlCharacters(output.stderr), '[warn] shown\n');
	});

	it('should fork with a new label and the same level', (t) => {
		const output = capture(t);
		const logger = createLogger({ level: 'warn', label: 'lunaria' }).fork('@lunariajs/test');

		logger.warn('x');
		logger.info('y');

		assert.equal(output.stdout, '');
		assert.equal(stripVTControlCharacters(output.stderr), '[@lunariajs/test] x\n');
	});

	it('should color only a stream that has colors', (t) => {
		const output = capture(t);
		const hasColors = process.stderr.hasColors;
		t.after(() => {
			process.stderr.hasColors = hasColors;
		});

		process.stderr.hasColors = () => false;
		createLogger({ label: 'lunaria' }).error('x');
		assert.equal(output.stderr, '[lunaria] x\n');

		output.stderr = '';
		process.stderr.hasColors = () => true;
		createLogger({ label: 'lunaria' }).error('x');
		assert.equal(output.stderr, '\x1B[2m[lunaria]\x1B[22m \x1B[31mx\x1B[39m\n');
	});
});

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
