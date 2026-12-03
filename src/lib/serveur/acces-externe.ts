/**
 * Accès externes en lecture (API /api/v1 et MCP /api/mcp) : une clé par outil branché, gérée dans l'Administration.
 * La clé n'est montrée qu'une fois, à la création : la base ne garde que son empreinte (SHA-256) et son début.
 * Créer, couper, réactiver, purger = gestes (transaction + journal, sans jamais y écrire la clé ni son empreinte).
 * Chaque appel, réussi ou refusé, est noté dans `appel_externe`. Pas d'import 'server-only' : vitest charge ce module.
 */
import { createHash, randomBytes } from 'node:crypto';
import { and, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { getDb, schema as S } from './db';
import { Refus } from './erreurs';
import { journaliser } from './gestes';
import { accesDuJeton } from './oauth';

type Auteur = string;
export const PURGE_DEFAUT = 60, PURGE_MAX = 3650;
/** Au-delà de 20 appels refusés (401) en 15 minutes depuis une même adresse, les refus suivants ne sont plus notés. */
export const FREIN_REFUS = { max: 20, minutes: 15 } as const;

export const genererCle = () => 'mdm_' + randomBytes(32).toString('base64url');
export const empreinteDe = (cle: string) => createHash('sha256').update(cle).digest('hex');
/** La clé portée par l'en-tête « Authorization: Bearer <clé> », ou null. */
export function lireBearer(entete: string | null): string | null {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(entete ?? '');
  return m ? m[1] : null;
}
export const joursValides = (n: number) => Number.isInteger(n) && n >= 1 && n <= PURGE_MAX;
/** Adresse de l'appelant, telle que transmise par Caddy. */
export const ipDe = (h: Headers) => h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || null;

/** Ce qui peut aller au journal : jamais la clé ni son empreinte. */
const trace = (a: typeof S.accesExterne.$inferSelect) => ({ nom: a.nom, prefixe: a.prefixe, actif: a.actif });

export async function creerAcces(auteur: Auteur, nomSaisi: string) {
  const nom = nomSaisi.trim();
  if (nom.length < 2 || nom.length > 60) throw new Refus('Donnez un nom à cet accès (2 à 60 caractères), par exemple le nom de l’outil.', { nom: '2 à 60 caractères.' });
  const cle = genererCle();
  return getDb().transaction(async (tx) => {
    const [deja] = await tx.select({ id: S.accesExterne.id }).from(S.accesExterne).where(sql`lower(${S.accesExterne.nom}) = ${nom.toLowerCase()}`);
    if (deja) throw new Refus('Ce nom est déjà pris. Choisissez-en un autre.', { nom: 'Déjà pris.' });
    const [a] = await tx.insert(S.accesExterne).values({ nom, empreinte: empreinteDe(cle), prefixe: cle.slice(0, 8), modifiePar: auteur }).returning();
    await journaliser(tx, auteur, 'acces_externe', a.nom, 'creation', 'creer_acces', null, trace(a));
    return { id: a.id, nom: a.nom, cle };
  });
}

/** Couper (effet immédiat) ou réactiver un accès. La clé reste la même. */
export async function changerEtatAcces(auteur: Auteur, id: number, actif: boolean) {
  await getDb().transaction(async (tx) => {
    const [a] = await tx.select().from(S.accesExterne).where(eq(S.accesExterne.id, id)).for('update');
    if (!a) throw new Refus('Cet accès est introuvable. Rechargez la page.');
    if (a.actif === actif) return;
    const [b] = await tx.update(S.accesExterne).set({ actif, modifiePar: auteur }).where(eq(S.accesExterne.id, id)).returning();
    await journaliser(tx, auteur, 'acces_externe', a.nom, 'modification', actif ? 'reactiver_acces' : 'couper_acces', trace(a), trace(b));
  });
}

/**
 * Donne une nouvelle clé à un accès (clé perdue, ou outil à rebrancher plus tard). L'ancienne est refusée tout de suite.
 * L'accès garde son nom, son état (actif ou coupé) et son historique. Comme à la création, la clé n'est rendue qu'une fois.
 */
export async function renouvelerCle(auteur: Auteur, id: number) {
  const cle = genererCle();
  return getDb().transaction(async (tx) => {
    const [a] = await tx.select().from(S.accesExterne).where(eq(S.accesExterne.id, id)).for('update');
    if (!a) throw new Refus('Cet accès est introuvable. Rechargez la page.');
    if (a.type === 'oauth') throw new Refus('Cet outil a été autorisé par connexion (OAuth) : il n’a pas de clé. Pour le rebrancher, recommencez le branchement depuis l’outil.');
    const [b] = await tx.update(S.accesExterne).set({ empreinte: empreinteDe(cle), prefixe: cle.slice(0, 8), modifiePar: auteur }).where(eq(S.accesExterne.id, id)).returning();
    await journaliser(tx, auteur, 'acces_externe', a.nom, 'modification', 'renouveler_cle', trace(a), trace(b));
    return { id: b.id, nom: b.nom, cle, actif: b.actif };
  });
}

/** L'accès qui porte cette clé, s'il est actif. Note la dernière utilisation, au plus une fois par minute. */
export async function verifierCle(req: Request): Promise<{ id: number; nom: string } | null> {
  const cle = lireBearer(req.headers.get('authorization'));
  if (!cle) return null;
  const db = getDb(), T = S.accesExterne;
  const champs = { id: T.id, nom: T.nom, actif: T.actif, vu: T.derniereUtilisation };
  let [a] = await db.select(champs).from(T).where(and(eq(T.empreinte, empreinteDe(cle)), eq(T.type, 'cle')));
  if (!a) {
    // Pas une clé : peut-être un jeton remis par OAuth (ChatGPT, Claude › Connecteurs…).
    const id = await accesDuJeton(cle);
    if (id !== null) [a] = await db.select(champs).from(T).where(and(eq(T.id, id), eq(T.type, 'oauth')));
  }
  if (!a || !a.actif) return null;
  if (!a.vu || Date.now() - a.vu.getTime() > 60_000) {
    await db.update(T).set({ derniereUtilisation: new Date() }).where(eq(T.id, a.id)).catch((e) => console.error('Dernière utilisation non notée :', e));
  }
  return { id: a.id, nom: a.nom };
}

export type Appel = { idAcces: number | null; porte: 'api' | 'mcp'; cible: string; statut: number; ip: string | null };
/** Note un appel. Ne lève jamais : une lecture ne doit pas échouer parce que son historique n'a pas pu s'écrire. */
export async function noterAppel(a: Appel): Promise<void> {
  try {
    if (a.statut === 401 && a.ip) {
      // Frein : une adresse qui enchaîne les clés refusées ne doit pas pouvoir gonfler l'historique sans fin.
      const P = S.appelExterne;
      const [r] = await getDb().select({ n: sql<number>`count(*)::int` }).from(P)
        .where(and(eq(P.ip, a.ip.slice(0, 64)), eq(P.statut, 401), gte(P.le, new Date(Date.now() - FREIN_REFUS.minutes * 60_000))));
      if (r.n >= FREIN_REFUS.max) return;
    }
    await getDb().insert(S.appelExterne).values({ idAcces: a.idAcces, porte: a.porte, cible: a.cible.slice(0, 300), reussi: a.statut < 400, statut: a.statut, ip: a.ip?.slice(0, 64) ?? null });
  } catch (e) { console.error('Appel externe non noté :', e); }
}

export const listerAcces = () => getDb().select({ id: S.accesExterne.id, nom: S.accesExterne.nom, type: S.accesExterne.type, prefixe: S.accesExterne.prefixe, actif: S.accesExterne.actif, derniereUtilisation: S.accesExterne.derniereUtilisation, creeLe: S.accesExterne.creeLe })
  .from(S.accesExterne).orderBy(S.accesExterne.nom);

export function derniersAppels(n = 50, idAcces?: number) {
  const P = S.appelExterne;
  return getDb().select({ id: P.id, le: P.le, idAcces: P.idAcces, acces: S.accesExterne.nom, porte: P.porte, cible: P.cible, reussi: P.reussi, statut: P.statut, ip: P.ip })
    .from(P).leftJoin(S.accesExterne, eq(S.accesExterne.id, P.idAcces)).where(idAcces ? eq(P.idAcces, idAcces) : undefined).orderBy(desc(P.le), desc(P.id)).limit(n);
}

function exigerJours(jours: number) {
  if (!joursValides(jours)) throw new Refus('Indiquez un nombre de jours entre 1 et ' + PURGE_MAX + '.', { jours: 'Entre 1 et ' + PURGE_MAX + '.' });
}
const avant = (jours: number) => lt(S.appelExterne.le, sql`now() - make_interval(days => ${jours})`);
/** Combien d'appels ont plus de `jours` jours (annoncé avant la purge). */
export async function compterAppelsAvant(jours: number): Promise<number> {
  exigerJours(jours);
  const [r] = await getDb().select({ n: sql<number>`count(*)::int` }).from(S.appelExterne).where(avant(jours));
  return r.n;
}
/** Efface l'historique des appels de plus de `jours` jours. Seule suppression permise dans l'application ; elle est tracée au journal. */
export async function purgerAppels(auteur: Auteur, jours: number): Promise<number> {
  exigerJours(jours);
  return getDb().transaction(async (tx) => {
    const effaces = (await tx.delete(S.appelExterne).where(and(avant(jours))).returning({ id: S.appelExterne.id })).length;
    await journaliser(tx, auteur, 'appel_externe', 'purge', 'suppression', 'purger_appels', null, { jours, effaces });
    return effaces;
  });
}
