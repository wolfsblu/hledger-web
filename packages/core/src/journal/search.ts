import type { TagPair } from './types.js';

/**
 * Normalise text for the Postgres `simple` tsvector configuration. Diacritics
 * are stripped in TypeScript so we do not depend on the optional `unaccent`
 * extension. Account colons become spaces so `expenses:food` is searchable as
 * two tokens.
 */
export function normalizeSearchText(value: string): string {
	return value
		.normalize('NFKD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim()
		.replace(/\s+/g, ' ');
}

export interface SearchDocumentInput {
	description: string;
	payee: string;
	comment: string | null;
	code: string | null;
	accounts: readonly string[];
	tags: ReadonlyArray<TagPair>;
}

/** Denormalised search document stored in `transactions.search_text`. */
export function buildSearchText(input: SearchDocumentInput): string {
	const parts: string[] = [input.description, input.payee];
	if (input.comment) parts.push(input.comment);
	if (input.code) parts.push(input.code);
	parts.push(...input.accounts);
	for (const [name, value] of input.tags) {
		parts.push(name);
		parts.push(value);
	}
	return normalizeSearchText(parts.filter(Boolean).join(' '));
}
