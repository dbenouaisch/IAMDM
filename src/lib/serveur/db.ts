import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../db/schema';

const g = globalThis as unknown as { __pool?: Pool; __db?: NodePgDatabase<typeof schema> };
/** Connexion unique (réutilisée entre les requêtes et en développement). */
export function getDb() {
  if (!g.__db) {
    g.__pool = new Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DB_POOL_MAX ?? 10) });
    g.__db = drizzle(g.__pool, { schema });
  }
  return g.__db;
}
export type Db = ReturnType<typeof getDb>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export { schema };
