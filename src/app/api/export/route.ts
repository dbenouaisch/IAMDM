import { getDb, schema as S } from '@/lib/serveur/db';
import { sessionValide } from '@/lib/serveur/session';
export const dynamic = 'force-dynamic';
/** Sauvegarde complète téléchargeable (référent). */
export async function GET() {
  const s = await sessionValide();
  if (s?.role !== 'referent') return new Response('Réservé au référent.', { status: 403 });
  const db = getDb();
  const [societes, boutiques, personnes, affectations, contrats, codes, kpi, journal] = await Promise.all([
    db.select().from(S.societe), db.select().from(S.boutique), db.select().from(S.personne), db.select().from(S.affectation),
    db.select().from(S.contrat), db.select().from(S.referentielCode), db.select().from(S.kpiBoutique), db.select().from(S.journal),
  ]);
  const jour = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify({ exporte_le: new Date().toISOString(), par: s.identifiant, societes, boutiques, personnes, affectations, contrats, codes, kpi, journal }, null, 1), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="referentiel-${jour}.json"` },
  });
}
