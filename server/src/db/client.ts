import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

export type Database = NodePgDatabase<typeof schema>;

export interface DatabaseHandle {
	pool: Pool;
	db: Database;
}

export function createDatabase(connectionString: string): DatabaseHandle {
	const pool = new Pool({
		connectionString,
		max: 10,
		connectionTimeoutMillis: 5_000,
		idleTimeoutMillis: 30_000,
		application_name: 'hledger-web-api'
	});

	pool.on('error', (error) => {
		// Keep an unexpected idle-client error from taking down the process.
		console.error('Postgres pool error', error);
	});

	return {
		pool,
		db: drizzle(pool, { schema })
	};
}

export async function checkDatabase(pool: Pool): Promise<{ latencyMs: number }> {
	const started = performance.now();
	const client = await pool.connect();
	try {
		await client.query('select 1');
		return { latencyMs: Math.round(performance.now() - started) };
	} finally {
		client.release();
	}
}
