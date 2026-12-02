import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignJWT, jwtVerify } from 'jose';
import { eq } from 'drizzle-orm';
import { getDb, schema as S } from './db';

export type Session = { id: number; identifiant: string; nom: string; role: 'referent' | 'utilisateur' };
export const COOKIE = 'mdm_session';
const DUREE_H = 12;
const cle = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET manquant ou trop court (32 caractères minimum).');
  return new TextEncoder().encode(s);
};

export async function ouvrirSession(s: Session) {
  const jeton = await new SignJWT({ ...s }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime(DUREE_H + 'h').sign(cle());
  (await cookies()).set(COOKIE, jeton, { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE !== 'false' && process.env.NODE_ENV === 'production', path: '/', maxAge: DUREE_H * 3600 });
}
export async function fermerSession() { (await cookies()).delete(COOKIE); }
export async function lireSession(): Promise<Session | null> {
  const j = (await cookies()).get(COOKIE)?.value;
  if (!j) return null;
  try { const { payload } = await jwtVerify(j, cle()); return payload as unknown as Session; } catch { return null; }
}
/**
 * À appeler dans chaque page et action protégée.
 * Relit le compte en base : un compte désactivé est refusé tout de suite, un changement de rôle s'applique tout de suite.
 */
export async function exigerSession(role?: 'referent'): Promise<Session> {
  const lu = await lireSession();
  if (!lu) redirect('/connexion');
  const [u] = await getDb().select({ id: S.utilisateur.id, identifiant: S.utilisateur.identifiant, nom: S.utilisateur.nom, role: S.utilisateur.role, actif: S.utilisateur.actif })
    .from(S.utilisateur).where(eq(S.utilisateur.id, lu.id));
  if (!u || !u.actif) redirect('/connexion');
  const s: Session = { id: u.id, identifiant: u.identifiant, nom: u.nom, role: u.role };
  if (role && s.role !== role) redirect('/');
  return s;
}
export const auteurDe = (s: Session) => s.nom + ' (' + s.identifiant + ')';
