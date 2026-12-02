/** Applique les migrations SQL (drizzle/) au démarrage du conteneur ou à la demande. */
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
migrate(drizzle(pool), { migrationsFolder: process.env.MIGRATIONS_DIR ?? './drizzle' })
  .then(() => { console.log('Migrations appliquées.'); return pool.end(); })
  .catch(async (e) => { console.error('Échec des migrations :', e); await pool.end(); process.exit(1); });
