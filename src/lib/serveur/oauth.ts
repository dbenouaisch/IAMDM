/**
 * Serveur OAuth 2.1 du MCP, pour les assistants qui ne savent pas coller une clé (ChatGPT, Claude › Connecteurs, Cowork).
 * Découverte + enregistrement automatique de l'outil (RFC 7591) + code d'autorisation avec PKCE S256 + jetons (accès 1 h,
 * renouvellement 30 jours à usage unique). Seul un administrateur autorise ; chaque autorisation est un `acces_externe`
 * de type `oauth`, que « Je coupe cet accès » ferme aussitôt. Codes, jetons et secrets : empreintes seulement.
 * L'adresse publique est déduite de la requête : même code sur le Docker-PC et le VPS. Pas d'import 'server-only' (vitest).
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, sql } from 'drizzle-orm';
import { getDb, schema as S } from './db';
import { journaliser } from './gestes';

export const DUREE = { accesS: 3600, renouvellementJ: 30, codeMin: 5 } as const;
export const FREIN_ENREGISTREMENT = { max: 30, minutes: 60 } as const;
const empreinte = (v: string) => createHash('sha256').update(v).digest('hex');
const aleatoire = (n = 32) => randomBytes(n).toString('base64url');

export class ErreurOauth extends Error {
  constructor(public code: string, message: string, public statut = 400) { super(message); }
}

// ---------- Règles pures ----------
export function pkceValide(verificateur: string, defi: string) {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verificateur)) return false;
  const a = Buffer.from(createHash('sha256').update(verificateur).digest('base64url')), b = Buffer.from(defi);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function adresseRetourValide(u: string) {
  try {
    const x = new URL(u);
    if (x.hash) return false;
    if (x.protocol === 'https:') return true;
    return x.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname);
  } catch { return false; }
}
/** Adresse publique du référentiel, telle que l'outil la voit (Caddy ou le tunnel posent x-forwarded-*). */
export function baseDe(h: Headers) {
  const hote = h.get('x-forwarded-host')?.split(',')[0]?.trim() || h.get('host') || 'localhost:3000';
  const local = /^(localhost|127\.)/.test(hote);
  const proto = h.get('x-forwarded-proto')?.split(',')[0]?.trim() || (local ? 'http' : 'https');
  return proto + '://' + hote;
}
export const metadonneesServeur = (base: string) => ({
  issuer: base, authorization_endpoint: base + '/oauth/autoriser', token_endpoint: base + '/api/oauth/jeton', registration_endpoint: base + '/api/oauth/enregistrer',
  response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
  token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'], scopes_supported: ['lecture'],
});
export const metadonneesRessource = (base: string) => ({ resource: base + '/api/mcp', authorization_servers: [base], bearer_methods_supported: ['header'] });

// ---------- Enregistrement automatique de l'outil (RFC 7591) ----------
type Metadonnees = { client_name?: unknown; redirect_uris?: unknown; token_endpoint_auth_method?: unknown };
export async function enregistrerClient(m: Metadonnees) {
  const adresses = Array.isArray(m.redirect_uris) ? m.redirect_uris.filter((x): x is string => typeof x === 'string') : [];
  if (!adresses.length || adresses.length > 10 || !adresses.every(adresseRetourValide)) throw new ErreurOauth('invalid_redirect_uri', 'Adresses de retour absentes ou refusées (https, ou http local).');
  const methode = m.token_endpoint_auth_method ?? 'client_secret_basic';
  if (typeof methode !== 'string' || !['none', 'client_secret_post', 'client_secret_basic'].includes(methode)) throw new ErreurOauth('invalid_client_metadata', 'Méthode d’authentification non prise en charge.');
  const nom = (typeof m.client_name === 'string' ? m.client_name : '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) || 'Outil sans nom';
  const db = getDb();
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(S.clientOauth).where(gt(S.clientOauth.creeLe, new Date(Date.now() - FREIN_ENREGISTREMENT.minutes * 60_000)));
  if (r.n >= FREIN_ENREGISTREMENT.max) throw new ErreurOauth('temporarily_unavailable', 'Trop d’enregistrements récents. Réessayez plus tard.', 429);
  const clientId = aleatoire(24), secret = methode === 'none' ? null : aleatoire(32);
  await db.insert(S.clientOauth).values({ clientId, nom, adressesRetour: adresses, methode, secretEmpreinte: secret ? empreinte(secret) : null });
  return { client_id: clientId, ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}), client_name: nom, redirect_uris: adresses,
    token_endpoint_auth_method: methode, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], client_id_issued_at: Math.floor(Date.now() / 1000) };
}
const lireClient = async (clientId: string) => (await getDb().select().from(S.clientOauth).where(eq(S.clientOauth.clientId, clientId)))[0] ?? null;

// ---------- Page d'autorisation ----------
export type Demande = { clientId: string; nomOutil: string; adresseRetour: string; defi: string; etat: string | null; ressource: string | null };
const avecParametres = (u: string, p: Record<string, string | null>) => {
  const x = new URL(u);
  for (const [k, v] of Object.entries(p)) if (v !== null) x.searchParams.set(k, v);
  return x.toString();
};
/**
 * Vérifie la demande d'autorisation. Si l'outil est inconnu ou l'adresse de retour n'est pas la sienne, on n'y renvoie
 * surtout pas (retour = null : la page affiche l'erreur). Les autres erreurs repartent vers l'outil.
 */
export async function lireDemande(p: URLSearchParams): Promise<{ ok: true; demande: Demande } | { ok: false; message: string; retour: string | null }> {
  const client = await lireClient(p.get('client_id') ?? '');
  const adresseRetour = p.get('redirect_uri') ?? client?.adressesRetour[0] ?? '';
  if (!client || !client.adressesRetour.includes(adresseRetour)) return { ok: false, message: 'Cet outil n’est pas reconnu, ou son adresse de retour ne correspond pas. Recommencez le branchement depuis l’outil.', retour: null };
  const etat = p.get('state');
  const erreur = (code: string, message: string) => ({ ok: false as const, message, retour: avecParametres(adresseRetour, { error: code, error_description: message, state: etat }) });
  if (p.get('response_type') !== 'code') return erreur('unsupported_response_type', 'Seul le type « code » est accepté.');
  const defi = p.get('code_challenge') ?? '';
  if (p.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(defi)) return erreur('invalid_request', 'PKCE S256 obligatoire.');
  return { ok: true, demande: { clientId: client.clientId, nomOutil: client.nom, adresseRetour, defi, etat, ressource: p.get('resource') } };
}

/** L'administrateur dit oui : accès créé (ou réactivé) pour cet outil, code remis à l'outil par son adresse de retour. */
export async function autoriser(admin: { id: number; identifiant: string; nom: string }, d: Demande, base: string): Promise<string> {
  const auteur = admin.nom + ' (' + admin.identifiant + ')';
  const code = aleatoire();
  await getDb().transaction(async (tx) => {
    const T = S.accesExterne;
    let [a] = await tx.select().from(T).where(and(eq(T.type, 'oauth'), eq(T.clientId, d.clientId), eq(T.idUtilisateur, admin.id))).for('update');
    const trace = (x: typeof a) => ({ nom: x.nom, type: x.type, actif: x.actif });
    if (!a) {
      const prenom = admin.nom.split(' ')[0];
      let nom = (d.nomOutil + ' · ' + prenom).slice(0, 60);
      const [pris] = await tx.select({ id: T.id }).from(T).where(sql`lower(${T.nom}) = ${nom.toLowerCase()}`);
      if (pris) nom = (d.nomOutil.slice(0, 40) + ' · ' + prenom + ' · ' + d.clientId.slice(0, 6)).slice(0, 60);
      const marque = aleatoire();
      [a] = await tx.insert(T).values({ nom, type: 'oauth', clientId: d.clientId, idUtilisateur: admin.id, empreinte: empreinte('oauth:' + marque), prefixe: 'OAuth', modifiePar: auteur }).returning();
      await journaliser(tx, auteur, 'acces_externe', a.nom, 'creation', 'autoriser_outil', null, trace(a));
    } else if (!a.actif) {
      const [b] = await tx.update(T).set({ actif: true, modifiePar: auteur }).where(eq(T.id, a.id)).returning();
      await journaliser(tx, auteur, 'acces_externe', a.nom, 'modification', 'autoriser_outil', trace(a), trace(b));
      a = b;
    }
    await tx.insert(S.codeOauth).values({ empreinte: empreinte(code), clientId: d.clientId, idAcces: a.id, adresseRetour: d.adresseRetour, defi: d.defi, ressource: d.ressource,
      expireLe: new Date(Date.now() + DUREE.codeMin * 60_000) });
  });
  return avecParametres(d.adresseRetour, { code, state: d.etat, iss: base });
}
export const refuser = (d: Demande, base: string) => avecParametres(d.adresseRetour, { error: 'access_denied', state: d.etat, iss: base });

// ---------- Échange de jetons ----------
type Reponse = { statut: number; corps: Record<string, unknown> };
const echec = (statut: number, error: string, description: string): Reponse => ({ statut, corps: { error, error_description: description } });

async function emettre(idAcces: number, clientId: string): Promise<Reponse> {
  const acces = aleatoire(), renouv = aleatoire();
  await getDb().insert(S.jetonOauth).values([
    { empreinte: empreinte(acces), type: 'acces', idAcces, clientId, expireLe: new Date(Date.now() + DUREE.accesS * 1000) },
    { empreinte: empreinte(renouv), type: 'renouvellement', idAcces, clientId, expireLe: new Date(Date.now() + DUREE.renouvellementJ * 86_400_000) },
  ]);
  return { statut: 200, corps: { access_token: acces, token_type: 'Bearer', expires_in: DUREE.accesS, refresh_token: renouv, scope: 'lecture' } };
}
const revoquerTout = (idAcces: number, clientId: string) =>
  getDb().update(S.jetonOauth).set({ revoque: true }).where(and(eq(S.jetonOauth.idAcces, idAcces), eq(S.jetonOauth.clientId, clientId)));

/** Point d'échange (/api/oauth/jeton) : code + PKCE → jetons, ou jeton de renouvellement → nouveaux jetons. */
export async function echangerJeton(p: URLSearchParams, autorisation: string | null): Promise<Reponse> {
  let clientId = p.get('client_id') ?? '', secret = p.get('client_secret');
  const basic = /^Basic\s+(.+)$/i.exec(autorisation ?? '');
  if (basic) {
    const [i, s] = Buffer.from(basic[1], 'base64').toString().split(':');
    clientId = decodeURIComponent(i ?? ''); secret = decodeURIComponent(s ?? '');
  }
  const client = await lireClient(clientId);
  if (!client) return echec(401, 'invalid_client', 'Outil inconnu.');
  if (client.secretEmpreinte && (!secret || empreinte(secret) !== client.secretEmpreinte)) return echec(401, 'invalid_client', 'Secret de l’outil absent ou faux.');
  const db = getDb(), maintenant = new Date();
  const accesActif = async (id: number) => (await db.select({ actif: S.accesExterne.actif }).from(S.accesExterne).where(eq(S.accesExterne.id, id)))[0]?.actif === true;

  if (p.get('grant_type') === 'authorization_code') {
    const [c] = await db.select().from(S.codeOauth).where(eq(S.codeOauth.empreinte, empreinte(p.get('code') ?? '')));
    if (!c || c.clientId !== client.clientId) return echec(400, 'invalid_grant', 'Code inconnu.');
    if (c.utilise) { await revoquerTout(c.idAcces, c.clientId); return echec(400, 'invalid_grant', 'Code déjà utilisé.'); }
    if (c.expireLe < maintenant || c.adresseRetour !== (p.get('redirect_uri') ?? c.adresseRetour) || !pkceValide(p.get('code_verifier') ?? '', c.defi))
      return echec(400, 'invalid_grant', 'Code expiré, adresse de retour ou vérificateur PKCE incorrect.');
    await db.update(S.codeOauth).set({ utilise: true }).where(eq(S.codeOauth.empreinte, c.empreinte));
    if (!(await accesActif(c.idAcces))) return echec(400, 'invalid_grant', 'Cet accès a été coupé.');
    return emettre(c.idAcces, c.clientId);
  }
  if (p.get('grant_type') === 'refresh_token') {
    const J = S.jetonOauth;
    const [j] = await db.select().from(J).where(and(eq(J.empreinte, empreinte(p.get('refresh_token') ?? '')), eq(J.type, 'renouvellement')));
    if (!j || j.clientId !== client.clientId) return echec(400, 'invalid_grant', 'Jeton de renouvellement inconnu.');
    if (j.revoque) { await revoquerTout(j.idAcces, j.clientId); return echec(400, 'invalid_grant', 'Jeton déjà utilisé.'); }
    if (j.expireLe < maintenant || !(await accesActif(j.idAcces))) return echec(400, 'invalid_grant', 'Jeton expiré ou accès coupé.');
    await db.update(J).set({ revoque: true }).where(eq(J.id, j.id));
    return emettre(j.idAcces, j.clientId);
  }
  return echec(400, 'unsupported_grant_type', 'Seuls authorization_code et refresh_token sont acceptés.');
}

/** L'accès porté par un jeton d'accès OAuth valide, ou null (sert à `verifierCle`). */
export async function accesDuJeton(jeton: string): Promise<number | null> {
  const J = S.jetonOauth;
  const [j] = await getDb().select({ idAcces: J.idAcces }).from(J)
    .where(and(eq(J.empreinte, empreinte(jeton)), eq(J.type, 'acces'), eq(J.revoque, false), gt(J.expireLe, new Date())));
  return j?.idAcces ?? null;
}
