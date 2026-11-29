import { HledgerError } from './adapter.js';

export interface JournalErrorDetails {
	message: string;
	file: string | null;
	line: number | null;
	column: number | null;
	raw: string;
}

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

export function describeJournalError(error: unknown): JournalErrorDetails {
	const raw =
		error instanceof HledgerError
			? error.stderr.trim() || error.message
			: error instanceof Error
				? error.message
				: String(error);
	const text = stripAnsi(raw);
	const location = findLocation(text);
	const message = text.split(/\r?\n/).slice(0, 8).join('\n').slice(0, 4000);

	return {
		message: message || 'unknown journal error',
		file: location?.file ?? null,
		line: location?.line ?? null,
		column: location?.column ?? null,
		raw: text.slice(0, 8000)
	};
}

function findLocation(text: string): { file: string; line: number; column: number | null } | null {
	const prefixed = /Error:\s*(.+?):(\d+)(?:-(\d+))?(?::(\d+))?:/.exec(text);
	const match = prefixed ?? /(.+?):(\d+)(?:-(\d+))?(?::(\d+))?:/.exec(text);
	if (!match) return null;
	const file = match[1]?.trim();
	const line = Number(match[2]);
	if (!file || !Number.isSafeInteger(line)) return null;
	const columnText = match[3] ? null : (match[4] ?? null);
	const column = columnText === null ? null : Number(columnText);
	return { file, line, column: Number.isSafeInteger(column) ? column : null };
}

function stripAnsi(value: string): string {
	return value.replace(ANSI, '');
}
