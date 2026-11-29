import 'dotenv/config';
import { Pool } from 'pg';

export const TEST_DATABASE_URL = process.env.DATABASE_URL;
export const hasDatabase = Boolean(TEST_DATABASE_URL);

export function createTestPool(): Pool {
	if (!TEST_DATABASE_URL) throw new Error('DATABASE_URL is required for database tests');
	return new Pool({
		connectionString: TEST_DATABASE_URL,
		max: 4,
		connectionTimeoutMillis: 5_000,
		application_name: 'hledger-web-tests'
	});
}

export async function resetDatabase(pool: Pool): Promise<void> {
	await pool.query(
		'truncate table postings, transactions, accounts, journal_state restart identity cascade'
	);
}
