import { getDb, schema as S } from '@/lib/serveur/db';
import { sessionAuMoins } from '@/lib/serveur/session';
import { aujourdhui } from '@/lib/regles';
export const dynamic = 'force-dynamic';
/** Sauvegarde complète téléchargeable (administrateur). */
export async function GET() {
  const s = await sessionAuMoins('administrateur');
  if (!s) return new Response('Réservé à l’administrateur.', { status: 403 });
  const db = getDb();
  const [societes, boutiques, personnes, affectations, contrats, codes, kpi, journal] = await Promise.all([
    db.select().from(S.societe), db.select().from(S.boutique), db.select().from(S.personne), db.select().from(S.affectation),
    db.select().from(S.contrat), db.select().from(S.referentielCode), db.select().from(S.kpiBoutique), db.select().from(S.journal),
  ]);
  return new Response(JSON.stringify({ exporte_le: new Date().toISOString(), par: s.identifiant, societes, boutiques, personnes, affectations, contrats, codes, kpi, journal }, null, 1), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="referentiel-${aujourdhui()}.json"` },
  });
}
