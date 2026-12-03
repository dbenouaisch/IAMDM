/**
 * Connexions : chaque essai est noté (réussi ou non, identifiant tapé, adresse IP, navigateur), jamais le mot de passe.
 * Ce journal sert à freiner les essais répétés et à l'administrateur pour repérer un accès suspect (Administration).
 * Pas d'import 'server-only' : vitest charge ce module.
 */
import { and, desc, eq, gt, gte, isNull, ne, or, sql } from 'drizzle-orm';
import { getDb, schema as S } from './db';

/** Au-delà, on fait attendre : 5 échecs pour un même identifiant, 20 pour une même adresse IP, sur 15 minutes. */
export const FREIN = { parCompte: 5, parAdresse: 20, minutes: 15 } as const;

export type Essai = { identifiant: string; idUtilisateur?: number | null; reussie: boolean; motif?: string | null; ip?: string | null; navigateur?: string | null };

export async function noterConnexion(e: Essai) {
  await getDb().insert(S.connexion).values({
    identifiant: e.identifiant.slice(0, 120), idUtilisateur: e.idUtilisateur ?? null, reussie: e.reussie,
    motif: e.motif ?? null, ip: e.ip?.slice(0, 64) ?? null, navigateur: e.navigateur?.slice(0, 300) ?? null,
  });
}

/**
 * Faut-il faire attendre ? Compte les échecs des 15 dernières minutes (les essais déjà refusés pour attente ne comptent pas,
 * sinon l'attente s'allongerait sans fin). Pour un compte, une connexion réussie remet le compteur à zéro.
 * Renvoie le nombre de minutes à attendre, ou 0.
 */
export async function attenteAvantEssai(identifiant: string, ip: string | null, maintenant = new Date()): Promise<number> {
  const db = getDb(), C = S.connexion;
  const depuis = new Date(maintenant.getTime() - FREIN.minutes * 60_000);
  const echec = and(eq(C.reussie, false), or(isNull(C.motif), ne(C.motif, 'attente')), gte(C.le, depuis));
  const [succes] = await db.select({ le: C.le }).from(C).where(and(eq(C.identifiant, identifiant), eq(C.reussie, true))).orderBy(desc(C.le)).limit(1);
  const fenetres = [
    db.select({ n: sql<number>`count(*)::int`, premier: sql<string>`min(${C.le})` }).from(C)
      .where(and(echec, eq(C.identifiant, identifiant), succes ? gt(C.le, succes.le) : undefined)),
    ip ? db.select({ n: sql<number>`count(*)::int`, premier: sql<string>`min(${C.le})` }).from(C).where(and(echec, eq(C.ip, ip))) : null,
  ];
  const [parCompte, parAdresse] = await Promise.all(fenetres.map((q) => q?.then((r) => r[0])));
  const attente = (r: { n: number; premier: string } | undefined, seuil: number) => {
    if (!r || r.n < seuil) return 0;
    const fin = new Date(r.premier).getTime() + FREIN.minutes * 60_000;
    return Math.max(1, Math.ceil((fin - maintenant.getTime()) / 60_000));
  };
  return Math.max(attente(parCompte, FREIN.parCompte), attente(parAdresse, FREIN.parAdresse));
}

/** Les dernières connexions (Administration) et le nombre d'échecs sur 24 h. */
export async function dernieresConnexions(n = 20) {
  const db = getDb(), C = S.connexion;
  const [liste, [echecs]] = await Promise.all([
    db.select({ le: C.le, identifiant: C.identifiant, reussie: C.reussie, motif: C.motif, ip: C.ip, nom: S.utilisateur.nom })
      .from(C).leftJoin(S.utilisateur, eq(S.utilisateur.id, C.idUtilisateur)).orderBy(desc(C.le)).limit(n),
    db.select({ n: sql<number>`count(*)::int` }).from(C).where(and(eq(C.reussie, false), gte(C.le, new Date(Date.now() - 86_400_000)))),
  ]);
  return { liste, echecs24h: echecs.n };
}

/** Dernière connexion réussie de chaque compte (id du compte → date). */
export async function derniereVenue() {
  const C = S.connexion;
  const lignes = await getDb().select({ id: C.idUtilisateur, le: sql<Date>`max(${C.le})` }).from(C)
    .where(and(eq(C.reussie, true), sql`${C.idUtilisateur} is not null`)).groupBy(C.idUtilisateur);
  return new Map(lignes.map((l) => [l.id as number, new Date(l.le)]));
}
