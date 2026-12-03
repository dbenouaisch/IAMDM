/**
 * Gestes sur les comptes de connexion : création, mot de passe, activation.
 * Chaque geste = une transaction + une ligne de journal (sans jamais y écrire le mot de passe ni son empreinte).
 */
import bcrypt from 'bcryptjs';
import { and, eq, ne, sql } from 'drizzle-orm';
import { getDb, schema as S, type Tx } from './db';
import { Refus } from './erreurs';
import { journaliser } from './gestes';
import type { Role } from '../roles';

type Auteur = string;
export const MDP_MIN = 10;

/** Ce qui peut aller au journal : jamais le mot de passe ni son empreinte. */
const trace = (u: typeof S.utilisateur.$inferSelect) => ({ identifiant: u.identifiant, nom: u.nom, role: u.role, actif: u.actif });

function verifierMdp(mdp: string) {
  if (mdp.length < MDP_MIN) throw new Refus('Le mot de passe doit faire au moins ' + MDP_MIN + ' caractères.', { motDePasse: 'Au moins ' + MDP_MIN + ' caractères.' });
}
async function compte(tx: Tx, id: number) {
  const [u] = await tx.select().from(S.utilisateur).where(eq(S.utilisateur.id, id)).for('update');
  if (!u) throw new Refus('Ce compte est introuvable. Rechargez la page.');
  return u;
}
/** Il doit toujours rester au moins un administrateur actif, sinon plus personne ne peut gérer les comptes. */
async function resteUnAdministrateur(tx: Tx, sauf: number) {
  const autres = await tx.select({ id: S.utilisateur.id }).from(S.utilisateur)
    .where(and(eq(S.utilisateur.role, 'administrateur'), eq(S.utilisateur.actif, true), ne(S.utilisateur.id, sauf)));
  if (!autres.length) throw new Refus('C’est le dernier administrateur actif : nommez d’abord un autre administrateur.');
}

export async function creerCompte(auteur: Auteur, v: { identifiant: string; nom: string; role: Role; motDePasse: string }) {
  verifierMdp(v.motDePasse);
  const identifiant = v.identifiant.trim().toLowerCase();
  if (!/^[a-z0-9._@-]{3,80}$/.test(identifiant)) throw new Refus('L’identifiant : 3 caractères au moins, lettres sans accents, chiffres, point, tiret ou @ (une adresse e-mail convient).', { identifiant: 'Lettres sans accents, chiffres, . _ - @' });
  return getDb().transaction(async (tx) => {
    const [deja] = await tx.select({ id: S.utilisateur.id }).from(S.utilisateur).where(eq(S.utilisateur.identifiant, identifiant));
    if (deja) throw new Refus('Cet identifiant est déjà pris. Choisissez-en un autre.', { identifiant: 'Déjà pris.' });
    const [u] = await tx.insert(S.utilisateur).values({ identifiant, nom: v.nom.trim(), role: v.role, motDePasseHash: await bcrypt.hash(v.motDePasse, 12), modifiePar: auteur }).returning();
    await journaliser(tx, auteur, 'utilisateur', u.identifiant, 'creation', 'creer_compte', null, trace(u));
    return u;
  });
}

/** L'administrateur fixe un nouveau mot de passe (oubli, première connexion). Les sessions ouvertes de ce compte sont fermées. */
export async function definirMotDePasse(auteur: Auteur, id: number, motDePasse: string) {
  verifierMdp(motDePasse);
  return getDb().transaction(async (tx) => {
    const u = await compte(tx, id);
    await tx.update(S.utilisateur).set({ motDePasseHash: await bcrypt.hash(motDePasse, 12), versionSession: sql`${S.utilisateur.versionSession} + 1`, modifiePar: auteur }).where(eq(S.utilisateur.id, id));
    await journaliser(tx, auteur, 'utilisateur', u.identifiant, 'modification', 'changer_mot_de_passe', null, { motDePasse: 'changé' });
    return u;
  });
}

/** Chacun change son propre mot de passe, en donnant l'actuel. Ses autres sessions (autre ordinateur, téléphone) sont fermées. */
export async function changerMonMotDePasse(auteur: Auteur, id: number, actuel: string, nouveau: string) {
  verifierMdp(nouveau);
  if (actuel === nouveau) throw new Refus('Le nouveau mot de passe doit être différent de l’actuel.', { nouveau: 'Identique à l’actuel.' });
  return getDb().transaction(async (tx) => {
    const u = await compte(tx, id);
    if (!(await bcrypt.compare(actuel, u.motDePasseHash))) throw new Refus('Le mot de passe actuel n’est pas le bon.', { actuel: 'Mot de passe incorrect.' });
    const [n] = await tx.update(S.utilisateur).set({ motDePasseHash: await bcrypt.hash(nouveau, 12), versionSession: sql`${S.utilisateur.versionSession} + 1`, modifiePar: auteur }).where(eq(S.utilisateur.id, id)).returning();
    await journaliser(tx, auteur, 'utilisateur', u.identifiant, 'modification', 'changer_mot_de_passe', null, { motDePasse: 'changé' });
    return n;
  });
}

/** Désactiver (jamais supprimer) ou réactiver ; changer le rôle. */
export async function modifierCompte(auteur: Auteur, idAuteur: number, id: number, v: { actif: boolean; role: Role; nom: string }) {
  return getDb().transaction(async (tx) => {
    const u = await compte(tx, id);
    if (id === idAuteur && !v.actif) throw new Refus('Vous ne pouvez pas désactiver votre propre compte.');
    if (u.role === 'administrateur' && u.actif && (!v.actif || v.role !== 'administrateur')) await resteUnAdministrateur(tx, id);
    const [n] = await tx.update(S.utilisateur).set({ actif: v.actif, role: v.role, nom: v.nom.trim() || u.nom, modifiePar: auteur,
      // Rôle ou accès changé : les sessions déjà ouvertes de ce compte ne valent plus.
      ...(v.actif !== u.actif || v.role !== u.role ? { versionSession: sql`${S.utilisateur.versionSession} + 1` } : {}) }).where(eq(S.utilisateur.id, id)).returning();
    await journaliser(tx, auteur, 'utilisateur', u.identifiant, 'modification', 'modifier_compte', trace(u), trace(n));
    return n;
  });
}
