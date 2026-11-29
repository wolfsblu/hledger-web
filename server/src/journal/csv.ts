import { parse } from 'csv-parse/sync';
import {
	canonicalizeDecimal,
	splitPayeeAndNote,
	type JournalPosting,
	type JournalTransaction,
	type TransactionStatusMarker
} from '@hledger-web/core';

export class CsvParseError extends Error {
	readonly row: number | null;

	constructor(message: string, row: number | null = null) {
		super(message);
		this.name = 'CsvParseError';
		this.row = row;
	}
}

interface RawRow {
	txnidx?: string;
	date?: string;
	date2?: string;
	status?: string;
	code?: string;
	description?: string;
	comment?: string;
	account?: string;
	amount?: string;
	commodity?: string;
	credit?: string;
	debit?: string;
	'posting-status'?: string;
	'posting-comment'?: string;
}

interface MutableTransaction {
	txnIndex: number;
	date: string;
	date2: string | null;
	status: TransactionStatusMarker;
	code: string | null;
	description: string;
	comment: string | null;
	postings: JournalPosting[];
}

/**
 * Parse `hledger print -O csv`. Rows are grouped by `txnidx`; hledger emits one
 * row per posting commodity, in journal order. Amounts are canonicalised from
 * the journal's decimal mark to a dot-decimal string without any float.
 */
export function parsePrintCsv(csv: string): JournalTransaction[] {
	let rows: RawRow[];
	try {
		rows = parse(csv, {
			columns: true,
			skip_empty_lines: true,
			bom: true,
			relax_quotes: false,
			relax_column_count: false
		}) as RawRow[];
	} catch (error) {
		throw new CsvParseError(
			`hledger CSV could not be parsed: ${error instanceof Error ? error.message : String(error)}`
		);
	}

	const transactions = new Map<number, MutableTransaction>();

	for (let index = 0; index < rows.length; index += 1) {
		const row = rows[index];
		if (!row) continue;

		const txnIndex = parseTxnIndex(row.txnidx, index + 2);
		const date = requiredText(row.date, 'date', index + 2);
		const date2 = optionalText(row.date2);
		const status = parseStatus(row.status, 'status', index + 2);
		const code = optionalText(row.code);
		const description = requiredText(row.description, 'description', index + 2);
		const comment = normalizeComment(row.comment);
		const postingStatus = parseStatus(row['posting-status'], 'posting-status', index + 2);
		const postingComment = normalizeComment(row['posting-comment']);
		const account = requiredText(row.account, 'account', index + 2);
		const commodity = row.commodity ?? '';
		const quantity = parseAmount(row.amount, 'amount', index + 2);
		const credit = parseOptionalAmount(row.credit, 'credit', index + 2);
		const debit = parseOptionalAmount(row.debit, 'debit', index + 2);

		let transaction = transactions.get(txnIndex);
		if (!transaction) {
			transaction = {
				txnIndex,
				date,
				date2,
				status,
				code,
				description,
				comment,
				postings: []
			};
			transactions.set(txnIndex, transaction);
		} else {
			assertSameTransactionFields(transaction, {
				date,
				date2,
				status,
				code,
				description,
				comment
			});
		}

		transaction.postings.push({
			index: transaction.postings.length,
			account,
			quantity,
			commodity,
			credit,
			debit,
			status: postingStatus,
			comment: postingComment
		});
	}

	return [...transactions.values()].map((transaction) => {
		const { payee } = splitPayeeAndNote(transaction.description);
		return {
			txnIndex: transaction.txnIndex,
			date: transaction.date,
			date2: transaction.date2,
			status: transaction.status,
			code: transaction.code,
			description: transaction.description,
			comment: transaction.comment,
			payee,
			postings: transaction.postings,
			tags: []
		};
	});
}

function parseTxnIndex(value: string | undefined, row: number): number {
	const parsed = Number(requiredText(value, 'txnidx', row));
	if (!Number.isSafeInteger(parsed) || parsed < 1) {
		throw new CsvParseError(`invalid txnidx at CSV row ${row}: ${value ?? ''}`, row);
	}
	return parsed;
}

function requiredText(value: string | undefined, field: string, row: number): string {
	if (value === undefined || value === '') {
		throw new CsvParseError(`missing ${field} at CSV row ${row}`, row);
	}
	return value;
}

function optionalText(value: string | undefined): string | null {
	if (value === undefined || value === '') return null;
	return value;
}

function parseStatus(
	value: string | undefined,
	field: string,
	row: number
): TransactionStatusMarker {
	if (value === undefined || value === '') return null;
	if (value === '*' || value === '!') return value;
	throw new CsvParseError(`invalid ${field} at CSV row ${row}: ${JSON.stringify(value)}`, row);
}

function parseAmount(value: string | undefined, field: string, row: number): string {
	if (value === undefined || value === '') {
		throw new CsvParseError(`missing ${field} at CSV row ${row}`, row);
	}
	try {
		return canonicalizeDecimal(value);
	} catch (error) {
		throw new CsvParseError(
			`invalid ${field} at CSV row ${row}: ${error instanceof Error ? error.message : String(error)}`,
			row
		);
	}
}

function parseOptionalAmount(value: string | undefined, field: string, row: number): string | null {
	if (value === undefined || value === '') return null;
	return parseAmount(value, field, row);
}

function normalizeComment(value: string | undefined): string | null {
	if (value === undefined || value === '') return null;
	const normalized = value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
	const trimmed = normalized.trim();
	return trimmed === '' ? null : trimmed;
}

function assertSameTransactionFields(
	transaction: MutableTransaction,
	fields: {
		date: string;
		date2: string | null;
		status: TransactionStatusMarker;
		code: string | null;
		description: string;
		comment: string | null;
	}
): void {
	for (const key of ['date', 'date2', 'status', 'code', 'description', 'comment'] as const) {
		if (transaction[key] !== fields[key]) {
			throw new CsvParseError(
				`inconsistent ${key} for txnidx ${transaction.txnIndex}: ${JSON.stringify(
					transaction[key]
				)} vs ${JSON.stringify(fields[key])}`
			);
		}
	}
}
