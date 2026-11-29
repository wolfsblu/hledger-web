import { spawn } from 'node:child_process';

export class HledgerError extends Error {
	readonly exitCode: number | null;
	readonly stderr: string;

	constructor(message: string, exitCode: number | null, stderr: string) {
		super(message);
		this.name = 'HledgerError';
		this.exitCode = exitCode;
		this.stderr = stderr;
	}
}

export interface HledgerAdapterOptions {
	bin: string;
	journalFile?: string | undefined;
	timeoutMs?: number;
}

export interface HledgerRunResult {
	stdout: string;
	stderr: string;
	exitCode: number | null;
}

/**
 * Thin, predictable wrapper around the hledger CLI. No shell interpolation.
 * Accounting semantics stay in hledger; this class only runs it and surfaces errors.
 */
export class HledgerAdapter {
	readonly #bin: string;
	readonly #journalFile: string | undefined;
	readonly #timeoutMs: number;

	constructor(options: HledgerAdapterOptions) {
		this.#bin = options.bin;
		this.#journalFile = options.journalFile;
		this.#timeoutMs = options.timeoutMs ?? 20_000;
	}

	async version(): Promise<string> {
		const { stdout } = await this.run(['--version']);
		const firstLine = stdout.trim().split(/\r?\n/, 1)[0] ?? '';
		const match = /^hledger\s+([0-9][^\s,]*)/.exec(firstLine);
		if (!match?.[1]) {
			throw new HledgerError(`Could not parse hledger version from: ${firstLine}`, 0, '');
		}
		return match[1];
	}

	async check(): Promise<void> {
		await this.run(['check']);
	}

	/** All journal files, including `include`d files, in hledger's order. */
	async files(): Promise<string[]> {
		const { stdout } = await this.run(['files']);
		return stdout
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter((line) => line !== '');
	}

	/** Primary index: one CSV row per posting commodity. */
	async printCsv(): Promise<string> {
		const { stdout } = await this.run(['print', '-O', 'csv']);
		return stdout;
	}

	/** Account names with hledger's inferred/declared type (`A/L/E/R/X/C`). */
	async accountsWithTypes(): Promise<string> {
		const { stdout } = await this.run(['accounts', '--types']);
		return stdout;
	}

	async printJson(): Promise<unknown> {
		const { stdout } = await this.run(['print', '-O', 'json']);
		if (stdout.trim() === '') return [];
		try {
			return JSON.parse(stdout) as unknown;
		} catch (error) {
			throw new HledgerError(
				`hledger returned invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
				0,
				''
			);
		}
	}

	async run(args: string[]): Promise<HledgerRunResult> {
		const fullArgs = this.#journalFile ? ['-f', this.#journalFile, ...args] : args;

		return await new Promise<HledgerRunResult>((resolve, reject) => {
			const child = spawn(this.#bin, fullArgs, {
				windowsHide: true,
				stdio: ['ignore', 'pipe', 'pipe']
			});

			let stdout = '';
			let stderr = '';
			let settled = false;

			const finish = (fn: () => void) => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				fn();
			};

			const timer = setTimeout(() => {
				child.kill();
				finish(() => {
					reject(
						new HledgerError(
							`hledger timed out after ${this.#timeoutMs} ms: ${this.#bin} ${fullArgs.join(' ')}`,
							null,
							stderr
						)
					);
				});
			}, this.#timeoutMs);

			child.stdout.setEncoding('utf8');
			child.stderr.setEncoding('utf8');
			child.stdout.on('data', (chunk: string) => {
				stdout += chunk;
			});
			child.stderr.on('data', (chunk: string) => {
				stderr += chunk;
			});

			child.on('error', (error) => {
				finish(() => {
					reject(
						new HledgerError(
							`Failed to start hledger (${this.#bin}): ${error.message}`,
							null,
							stderr
						)
					);
				});
			});

			child.on('close', (code) => {
				finish(() => {
					if (code !== 0) {
						reject(
							new HledgerError(
								`hledger exited with code ${code}: ${stderr.trim() || '(no stderr)'}`,
								code,
								stderr
							)
						);
						return;
					}
					resolve({ stdout, stderr, exitCode: code });
				});
			});
		});
	}
}
