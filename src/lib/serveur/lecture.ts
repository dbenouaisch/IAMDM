/** Lectures : le réseau est petit (une centaine de centres), on charge tout et on calcule côté serveur. */
import { and, desc, eq } from 'drizzle-orm';
import { getDb, schema as S } from './db';
import { pointsAFaire, etatFiche, enCours, aujourdhui, grouper, type DonneesReseau } from '../regles';

export async function chargerReseau() {
  const db = getDb();
  const [boutiques, societes, personnes, affectations, contrats, codes] = await Promise.all([
    db.select().from(S.boutique).orderBy(S.boutique.codeBoutique),
    db.select().from(S.societe).orderBy(S.societe.code),
    db.select().from(S.personne).orderBy(S.personne.nom),
    db.select().from(S.affectation),
    db.select().from(S.contrat),
    db.select().from(S.referentielCode).orderBy(S.referentielCode.domaine, S.referentielCode.ordre),
  ]);
  const libelles = new Map(codes.map((c) => [c.domaine + '~' + c.code, c.libelle]));
  const libelle = (domaine: string, code: string | null | undefined) => (code ? libelles.get(domaine + '~' + code) ?? code : '');
  /** Options d'une liste de choix : les valeurs actives, plus la valeur courante si elle a été désactivée (pour ne pas la perdre à l'enregistrement). */
  const options = (domaine: string, courant?: string | null) => codes.filter((c) => c.domaine === domaine && (c.actif || c.code === courant)).map((c) => ({ v: c.code, l: c.libelle }));
  const jour = aujourdhui();
  const points = pointsAFaire({ boutiques, societes, personnes, affectations, contrats } as DonneesReseau, jour);
  const bloquants = grouper(points.filter((p) => p.niveau === 'ko'), (p) => p.lien);
  const etatCentre = (b: (typeof boutiques)[number]) => etatFiche('boutique', b, bloquants.get('/centres/' + b.codeBoutique)?.length ?? 0);
  const ouverts = boutiques.filter((b) => b.statut !== 'ferme');
  return { boutiques, ouverts, societes, personnes, affectations, contrats, codes, libelle, options, jour, points, etatCentre,
    enCours: <T extends { dateDebut: string | null; dateFin: string | null }>(x: T) => enCours(x, jour) };
}
export type Reseau = Awaited<ReturnType<typeof chargerReseau>>;

export async function historique(tableNom: string, id: string | number, limite = 10) {
  return getDb().select().from(S.journal).where(and(eq(S.journal.tableNom, tableNom), eq(S.journal.enregistrementId, String(id)))).orderBy(desc(S.journal.le)).limit(limite);
}
export async function derniersChangements(limite = 20) {
  return getDb().select().from(S.journal).orderBy(desc(S.journal.le)).limit(limite);
}
