import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

/**
 * Apply migrations once before the test files run. CI also runs `db:migrate`;
 * this keeps a local disposable database self-contained.
 */
export default async function setup(): Promise<void> {
	const url = process.env.DATABASE_URL;
	if (!url) return;

	const pool = new Pool({ connectionString: url, max: 1 });
	try {
		await migrate(drizzle(pool), {
			migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url))
		});
	} finally {
		await pool.end();
	}
}
