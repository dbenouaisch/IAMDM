import { sql } from 'drizzle-orm';
import { getDb } from '@/lib/serveur/db';
export const dynamic = 'force-dynamic';
/** Sonde de santé pour Docker : l'application répond et la base aussi. */
export async function GET() {
  try { await getDb().execute(sql`select 1`); return Response.json({ ok: true }); }
  catch { return Response.json({ ok: false }, { status: 503 }); }
}
