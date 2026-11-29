import { createHash } from 'node:crypto';
import {
	normalizeDescription,
	transactionFingerprintInput,
	type JournalTransaction
} from '@hledger-web/core';

export interface IndexedTransaction extends JournalTransaction {
	id: string;
	fingerprint: string;
	ordinal: number;
	previousId: string | null;
	importBatchId: string | null;
}

export interface ExistingTransactionSnapshot {
	id: string;
	fingerprint: string;
	date: string;
	description: string;
	previousId: string | null;
	importBatchId: string | null;
}

/**
 * SHA-256 over the canonical transaction content. See docs/architecture.md §4.1.
 */
export function fingerprintTransaction(transaction: JournalTransaction): string {
	return createHash('sha256').update(transactionFingerprintInput(transaction)).digest('hex');
}

/**
 * Public IDs are 64 bits of a SHA-256 over `fingerprint:ordinal`. They are
 * content-derived, stable across resyncs, and not the hledger txn index.
 */
export function publicTransactionId(fingerprint: string, ordinal: number): string {
	return createHash('sha256').update(`${fingerprint}:${ordinal}`).digest('hex').slice(0, 16);
}

export function indexTransactions(transactions: JournalTransaction[]): IndexedTransaction[] {
	const ordinals = new Map<string, number>();
	const ids = new Map<string, string>();
	const indexed: IndexedTransaction[] = [];

	for (const transaction of transactions) {
		const fingerprint = fingerprintTransaction(transaction);
		const ordinal = (ordinals.get(fingerprint) ?? 0) + 1;
		ordinals.set(fingerprint, ordinal);
		const id = publicTransactionId(fingerprint, ordinal);

		const collision = ids.get(id);
		if (collision !== undefined && collision !== `${fingerprint}:${ordinal}`) {
			throw new Error(`transaction ID collision for ${id}`);
		}
		ids.set(id, `${fingerprint}:${ordinal}`);

		indexed.push({
			...transaction,
			id,
			fingerprint,
			ordinal,
			previousId: null,
			importBatchId: null
		});
	}

	return indexed;
}

/**
 * Carry state across a rebuild and detect simple edits. IDs are content
 * addressed, so an edited transaction gets a new ID; we link it to the unique
 * previous transaction with the same date and normalised description. This is a
 * heuristic for link preservation, not identity.
 */
export function applyPreviousIds(
	transactions: IndexedTransaction[],
	existing: ExistingTransactionSnapshot[]
): IndexedTransaction[] {
	const existingById = new Map(existing.map((transaction) => [transaction.id, transaction]));
	const newIds = new Set(transactions.map((transaction) => transaction.id));
	const claimed = new Set<string>();

	const unmatchedNew: IndexedTransaction[] = [];
	for (const transaction of transactions) {
		const old = existingById.get(transaction.id);
		if (old) {
			transaction.previousId = old.previousId;
			transaction.importBatchId = old.importBatchId;
			claimed.add(old.id);
		} else {
			unmatchedNew.push(transaction);
		}
	}

	const unmatchedOld = existing.filter(
		(transaction) => !newIds.has(transaction.id) && !claimed.has(transaction.id)
	);

	for (const transaction of unmatchedNew) {
		const sameLabel = unmatchedOld.filter(
			(old) =>
				!claimed.has(old.id) &&
				old.date === transaction.date &&
				normalizeDescription(old.description) === normalizeDescription(transaction.description)
		);
		const candidate = sameLabel.length === 1 ? sameLabel[0] : undefined;
		if (!candidate) continue;
		claimed.add(candidate.id);
		transaction.previousId = candidate.id;
		transaction.importBatchId = candidate.importBatchId;
	}

	return transactions;
}
