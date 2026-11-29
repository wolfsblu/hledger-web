#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

const HLEDGER = process.env.HLEDGER_BIN ?? 'hledger';
const SIZES = (process.env.BENCH_SIZES ?? '1000,10000,20000')
	.split(',')
	.map((value) => Number(value.trim()))
	.filter((value) => Number.isInteger(value) && value > 0);
const RUNS = Number(process.env.BENCH_RUNS ?? 3);

const COMMANDS = [
	{ name: 'print json', args: ['print', '-O', 'json'] },
	{ name: 'print csv', args: ['print', '-O', 'csv'] },
	{ name: 'balance csv', args: ['balance', '-O', 'csv'] },
	{ name: 'register csv', args: ['register', '-O', 'csv'] },
	{ name: 'income statement csv', args: ['incomestatement', '-O', 'csv'] }
];

function makeJournal(path, count) {
	const merchants = [
		'BLUE BOTTLE COFFEE',
		'STARBUCKS #1234',
		'AMAZON MKTPLACE PMTS',
		'WHOLE FOODS MARKET',
		'UBER TRIP',
		'SHELL OIL 5744',
		'NETFLIX.COM',
		'COMCAST CABLE',
		'TRADER JOES #221',
		'TARGET T-1234'
	];
	const categories = [
		'expenses:food',
		'expenses:shopping',
		'expenses:transport',
		'expenses:utilities',
		'expenses:subscriptions'
	];
	const start = Date.UTC(2020, 0, 1);
	const lines = [
		'; generated benchmark journal',
		'account assets:bank:checking  ; type:Asset',
		'account expenses:food  ; type:Expense',
		'account expenses:shopping  ; type:Expense',
		'account expenses:transport  ; type:Expense',
		'account expenses:utilities  ; type:Expense',
		'account expenses:subscriptions  ; type:Expense',
		'account income:salary  ; type:Revenue',
		''
	];

	for (let i = 0; i < count; i += 1) {
		const date = new Date(start + Math.floor((i * 86_400_000) / 5)).toISOString().slice(0, 10);
		const merchant = merchants[i % merchants.length];
		const category = categories[i % categories.length];
		const amount = ((i % 37) + 1) * 3.17;
		lines.push(`${date} * ${merchant} ${i % 5}`);
		lines.push(`    ${category}    $${amount.toFixed(2)}`);
		lines.push('    assets:bank:checking');
		lines.push('');
	}

	writeFileSync(path, lines.join('\n'));
}

function run(args) {
	const started = performance.now();
	const result = spawnSync(HLEDGER, args, {
		windowsHide: true,
		maxBuffer: 256 * 1024 * 1024
	});
	const elapsed = performance.now() - started;
	if (result.status !== 0) {
		throw new Error(
			`${HLEDGER} ${args.join(' ')} failed (${result.status}): ${result.stderr?.toString() ?? ''}`
		);
	}
	return { elapsed, bytes: result.stdout?.length ?? 0, stdout: result.stdout?.toString() ?? '' };
}

function best(args) {
	const runs = [];
	for (let i = 0; i < RUNS; i += 1) runs.push(run(args));
	runs.sort((a, b) => a.elapsed - b.elapsed);
	return runs[Math.floor(runs.length / 2)];
}

const version = run(['--version']);
const versionText = version.stdout.trim().split(/\r?\n/, 1)[0] ?? 'unknown';
const dir = mkdtempSync(join(tmpdir(), 'hledger-web-bench-'));
const results = [];

try {
	console.log(`hledger: ${HLEDGER} (${versionText})`);
	console.log(`runs per command: ${RUNS}`);
	console.log('');

	for (const size of SIZES) {
		const journal = join(dir, `bench-${size}.journal`);
		makeJournal(journal, size);
		const row = { size, commands: {} };
		console.log(`## ${size} transactions`);
		for (const command of COMMANDS) {
			const result = best(['-f', journal, ...command.args]);
			row.commands[command.name] = {
				medianMs: Math.round(result.elapsed),
				bytes: result.bytes
			};
			console.log(
				`${command.name.padEnd(22)} ${String(Math.round(result.elapsed)).padStart(6)} ms  ${(
					result.bytes / 1024
				).toFixed(0)} KiB`
			);
		}
		results.push(row);
		console.log('');
	}
} finally {
	rmSync(dir, { recursive: true, force: true });
}

console.log('JSON_RESULTS');
console.log(JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2));
