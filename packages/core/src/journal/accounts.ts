import type { AccountType } from './types.js';

const CODE_TYPES: Record<string, AccountType> = {
	A: 'Asset',
	L: 'Liability',
	E: 'Equity',
	R: 'Revenue',
	X: 'Expense',
	C: 'Cash'
};

const NAME_TYPES: Record<string, AccountType> = {
	asset: 'Asset',
	liability: 'Liability',
	equity: 'Equity',
	revenue: 'Revenue',
	income: 'Revenue',
	expense: 'Expense',
	cash: 'Cash'
};

/**
 * hledger 1.52 prints one-letter types from `hledger accounts --types`
 * (A/L/E/R/X/C). Accept the full names too so a future version that changes the
 * representation does not silently lose types.
 */
export function accountTypeFromCode(value: string): AccountType | null {
	const trimmed = value.trim();
	if (trimmed === '') return null;
	const code = trimmed.toUpperCase();
	if (code in CODE_TYPES) return CODE_TYPES[code] ?? null;
	return NAME_TYPES[trimmed.toLowerCase()] ?? null;
}

export interface AccountTypeEntry {
	name: string;
	type: AccountType | null;
}

/** Parse the documented `account name  ; type: A` output. */
export function parseAccountsWithTypes(stdout: string): AccountTypeEntry[] {
	const entries: AccountTypeEntry[] = [];
	for (const rawLine of stdout.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (line === '') continue;
		const match = /^(.*?)\s*;\s*type:\s*([^;\s]+)\s*$/.exec(line);
		if (!match) {
			entries.push({ name: line, type: null });
			continue;
		}
		entries.push({ name: match[1]?.trim() ?? '', type: accountTypeFromCode(match[2] ?? '') });
	}
	return entries.filter((entry) => entry.name !== '');
}

/** Account parent is the name before the last colon. */
export function accountParent(name: string): string | null {
	const separator = name.lastIndexOf(':');
	return separator === -1 ? null : name.slice(0, separator);
}

export function accountDepth(name: string): number {
	let depth = 1;
	for (const char of name) {
		if (char === ':') depth += 1;
	}
	return depth;
}
