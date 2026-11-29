import {
	buildSearchText,
	quantityFromHledger,
	splitPayeeAndNote,
	type JournalPosting,
	type JournalTransaction,
	type TagPair,
	type TransactionStatusMarker
} from '@hledger-web/core';
import { indexTransactions } from './ids.js';

export interface EnrichmentTransactionUpdate {
	id: string;
	comment: string | null;
	payee: string;
	tags: TagPair[];
	sourceFile: string | null;
	sourceStart: number | null;
	sourceEnd: number | null;
	searchText: string;
}

export interface EnrichmentPostingUpdate {
	txnId: string;
	postingIndex: number;
	status: string | null;
	comment: string | null;
	tags: TagPair[];
}

interface JsonAmount {
	acommodity?: string;
	aquantity?: { decimalMantissa?: number; decimalPlaces?: number };
}

interface JsonPosting {
	paccount?: string;
	pamount?: JsonAmount[] | null;
	pcomment?: string;
	pstatus?: string;
	ptags?: Array<[string, string]>;
}

interface JsonTransaction {
	tindex?: number;
	tdate?: string;
	tdate2?: string | null;
	tstatus?: string;
	tcode?: string;
	tdescription?: string;
	tcomment?: string;
	ttags?: Array<[string, string]>;
	tsourcepos?: Array<{ sourceName?: string; sourceLine?: number }>;
	tpostings?: JsonPosting[];
}

interface ParsedEnrichment {
	transaction: JournalTransaction;
	source: { file: string; start: number; end: number } | null;
	postingTags: TagPair[][];
}

/**
 * Convert `hledger print -O json` into the same transaction model used by the
 * CSV index, then compute the same content IDs. Anything that does not match a
 * CSV-indexed transaction is ignored by the repository update.
 */
export function buildEnrichment(json: unknown): {
	transactions: EnrichmentTransactionUpdate[];
	postings: EnrichmentPostingUpdate[];
} {
	if (!Array.isArray(json)) {
		throw new Error('hledger JSON output is not an array');
	}

	const parsed: ParsedEnrichment[] = [];
	for (const [position, raw] of json.entries()) {
		if (!isRecord(raw)) continue;
		const item = raw as JsonTransaction;
		const txnIndex = typeof item.tindex === 'number' ? item.tindex : position + 1;
		const date = stringOrNull(item.tdate);
		if (!date) continue;

		const postings: JournalPosting[] = [];
		const postingTags: TagPair[][] = [];
		let postingIndex = 0;
		for (const posting of item.tpostings ?? []) {
			const account = stringOrNull(posting.paccount);
			if (!account) continue;
			const tags = pairs(posting.ptags);
			for (const amount of posting.pamount ?? []) {
				if (
					typeof amount.aquantity?.decimalMantissa !== 'number' ||
					typeof amount.aquantity.decimalPlaces !== 'number'
				) {
					continue;
				}
				postings.push({
					index: postingIndex,
					account,
					quantity: quantityFromHledger(
						amount.aquantity.decimalMantissa,
						amount.aquantity.decimalPlaces
					),
					commodity: amount.acommodity ?? '',
					credit: null,
					debit: null,
					status: statusFromJson(posting.pstatus),
					comment: stringOrNull(posting.pcomment)
				});
				postingTags.push(tags);
				postingIndex += 1;
			}
		}

		const sourcePositions = item.tsourcepos ?? [];
		const sourceFile = stringOrNull(sourcePositions[0]?.sourceName);
		const sourceStart = sourcePositions[0]?.sourceLine ?? null;
		const sourceEnd = sourcePositions[sourcePositions.length - 1]?.sourceLine ?? null;

		parsed.push({
			transaction: {
				txnIndex,
				date,
				date2: stringOrNull(item.tdate2),
				status: statusFromJson(item.tstatus),
				code: stringOrNull(item.tcode),
				description: item.tdescription ?? '',
				comment: stringOrNull(item.tcomment),
				payee: splitPayeeAndNote(item.tdescription ?? '').payee,
				postings,
				tags: pairs(item.ttags)
			},
			source:
				sourceFile && sourceStart !== null && sourceEnd !== null
					? { file: sourceFile, start: sourceStart, end: sourceEnd }
					: null,
			postingTags
		});
	}

	const indexed = indexTransactions(parsed.map((entry) => entry.transaction));
	const byTxnIndex = new Map(parsed.map((entry) => [entry.transaction.txnIndex, entry]));
	const transactionUpdates: EnrichmentTransactionUpdate[] = [];
	const postingUpdates: EnrichmentPostingUpdate[] = [];

	for (const transaction of indexed) {
		const entry = byTxnIndex.get(transaction.txnIndex);
		const accounts = [...new Set(transaction.postings.map((posting) => posting.account))];
		const postingTagPairs = transaction.postings.flatMap(
			(posting) => entry?.postingTags[posting.index] ?? []
		);
		transactionUpdates.push({
			id: transaction.id,
			comment: transaction.comment,
			payee: transaction.payee,
			tags: transaction.tags,
			sourceFile: entry?.source?.file ?? null,
			sourceStart: entry?.source?.start ?? null,
			sourceEnd: entry?.source?.end ?? null,
			searchText: buildSearchText({
				description: transaction.description,
				payee: transaction.payee,
				comment: transaction.comment,
				code: transaction.code,
				accounts,
				tags: [...transaction.tags, ...postingTagPairs]
			})
		});

		for (const posting of transaction.postings) {
			postingUpdates.push({
				txnId: transaction.id,
				postingIndex: posting.index,
				status: posting.status,
				comment: posting.comment,
				tags: entry?.postingTags[posting.index] ?? []
			});
		}
	}

	return { transactions: transactionUpdates, postings: postingUpdates };
}

function statusFromJson(value: string | undefined): TransactionStatusMarker {
	if (value === 'Cleared') return '*';
	if (value === 'Pending') return '!';
	return null;
}

function pairs(value: Array<[string, string]> | undefined): TagPair[] {
	if (!value) return [];
	return value
		.filter((pair): pair is [string, string] => Array.isArray(pair) && pair.length >= 2)
		.map(([name, tagValue]) => [name, tagValue] as const);
}

function stringOrNull(value: string | null | undefined): string | null {
	if (value === undefined || value === null || value === '') return null;
	return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}
