/** Base de test remise à neuf : schéma vidé puis migrations rejouées. */
import type { Pool } from 'pg';
export async function baseDeTest(pool: Pool) {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;');
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const { migrate } = await import('drizzle-orm/node-postgres/migrator');
  await migrate(drizzle(pool), { migrationsFolder: './drizzle' });
}
