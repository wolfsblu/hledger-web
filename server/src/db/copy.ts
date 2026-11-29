import type { PoolClient } from 'pg';
import { from as copyFrom } from 'pg-copy-streams';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/**
 * Stream rows into Postgres with COPY. Bulk read-model replacement happens on
 * every sync, so this is the hot path: COPY is substantially faster than
 * parameterised multi-row inserts at 10k transactions / 20k postings.
 *
 * Values are CSV-encoded. `null` becomes the explicit `\N` NULL marker, and an
 * empty string is quoted so it is not confused with NULL.
 */
export async function copyRows(
	client: PoolClient,
	statement: string,
	rows: Array<Array<string | null>>
): Promise<void> {
	if (rows.length === 0) return;
	const stream = client.query(copyFrom(statement));
	const payload = `${rows.map((row) => row.map(csvCell).join(',')).join('\n')}\n`;
	await pipeline(Readable.from([payload]), stream);
}

function csvCell(value: string | null): string {
	if (value === null) return '\\N';
	if (value === '') return '""';
	if (/[",\n\r\\]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
	return value;
}
