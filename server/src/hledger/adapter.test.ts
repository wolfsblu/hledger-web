import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HledgerAdapter, HledgerError } from './adapter.js';

const hasHledger = spawnSync('hledger', ['--version'], { windowsHide: true }).status === 0;

describe.skipIf(!hasHledger)('HledgerAdapter', () => {
	it('reads a clean version string', async () => {
		const adapter = new HledgerAdapter({ bin: 'hledger' });
		const version = await adapter.version();
		expect(version).toMatch(/^1\.\d+/);
		expect(version).not.toContain(',');
	});

	it('checks a journal', async () => {
		const dir = await mkdtemp(join(tmpdir(), 'hledger-web-'));
		const journal = join(dir, 'ledger.journal');
		await writeFile(
			journal,
			'2026-01-01 Test transaction\n    expenses:food  $1.00\n    assets:cash\n'
		);

		try {
			const adapter = new HledgerAdapter({ bin: 'hledger', journalFile: journal });
			await expect(adapter.check()).resolves.toBeUndefined();
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});

describe('HledgerAdapter errors', () => {
	it('reports a missing binary clearly', async () => {
		const adapter = new HledgerAdapter({ bin: 'hledger-definitely-not-installed' });
		await expect(adapter.version()).rejects.toBeInstanceOf(HledgerError);
	});
});
