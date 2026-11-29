import { normalizeQuantityForFingerprint } from './decimal.js';
import type { JournalPosting, JournalTransaction, TransactionStatusMarker } from './types.js';

export interface FingerprintTransaction {
	date: string;
	date2: string | null;
	status: TransactionStatusMarker;
	code: string | null;
	description: string;
	postings: ReadonlyArray<Pick<JournalPosting, 'account' | 'quantity' | 'commodity'>>;
}

/**
 * Canonical, unambiguous content for the SHA-256 fingerprint. Comments and tags
 * are deliberately excluded: adding a tag must not create a new identity.
 */
export function canonicalFingerprintInput(transaction: FingerprintTransaction): string {
	const postings = transaction.postings
		.map((posting) => [
			posting.account,
			normalizeQuantityForFingerprint(posting.quantity),
			posting.commodity
		])
		.sort(compareTuples);

	return JSON.stringify([
		transaction.date,
		transaction.date2 ?? '',
		transaction.status ?? '',
		transaction.code ?? '',
		normalizeDescription(transaction.description),
		postings
	]);
}

/** NFC, trimmed, with runs of whitespace collapsed. Case is significant. */
export function normalizeDescription(description: string): string {
	return description.normalize('NFC').trim().replace(/\s+/g, ' ');
}

/** hledger's `payee | note` description convention. */
export function splitPayeeAndNote(description: string): { payee: string; note: string | null } {
	const separator = description.indexOf('|');
	if (separator === -1) {
		return { payee: description.trim(), note: null };
	}
	const payee = description.slice(0, separator).trim();
	const note = description.slice(separator + 1).trim();
	return { payee: payee || description.trim(), note: note || null };
}

export function transactionFingerprintInput(transaction: JournalTransaction): string {
	return canonicalFingerprintInput(transaction);
}

function compareTuples(a: readonly string[], b: readonly string[]): number {
	const length = Math.min(a.length, b.length);
	for (let index = 0; index < length; index += 1) {
		const left = a[index] ?? '';
		const right = b[index] ?? '';
		if (left < right) return -1;
		if (left > right) return 1;
	}
	return a.length - b.length;
}
