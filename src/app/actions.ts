'use server';
/** Actions serveur : chaque geste vérifie la session, valide la saisie (zod), puis appelle la couche métier. */
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import * as G from '@/lib/serveur/gestes';
import * as C from '@/lib/serveur/comptes';
import * as X from '@/lib/serveur/acces-externe';
import * as O from '@/lib/serveur/oauth';
import { attenteAvantEssai, noterConnexion } from '@/lib/serveur/connexions';
import { messageErreur, refusDe, Refus } from '@/lib/serveur/erreurs';
import { exigerSession, auteurDe, ouvrirSession } from '@/lib/serveur/session';
import { ROLES } from '@/lib/roles';
import { getDb, schema as S } from '@/lib/serveur/db';
import { importerFichier, appliquerImport } from '@/lib/serveur/import-excel';

export type Resultat = { ok: true; message: string; redirection?: string } | { ok: false; refus: string; champs?: Record<string, string> };

const txt = z.string().trim();
const optTxt = z.string().trim().optional().transform((v) => (v ? v : null));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Indiquez une date.');
const ident = z.coerce.number().int().positive();
const optIdent = z.string().optional().transform((v) => (v ? Number(v) : null));

function lire<T extends z.ZodTypeAny>(schema: T, fd: FormData): z.infer<T> {
  const r = schema.safeParse(Object.fromEntries(fd.entries()));
  if (!r.success) {
    const champs: Record<string, string> = {};
    for (const i of r.error.issues) champs[String(i.path[0])] = i.message.startsWith('Invalid') || i.message.startsWith('Too small') ? 'À compléter.' : i.message;
    throw new Refus('Quelques informations sont à compléter.', champs);
  }
  return r.data;
}
async function executer(f: () => Promise<{ message: string; redirection?: string }>, chemins: string[] = ['/']): Promise<Resultat> {
  try {
    const r = await f();
    for (const c of chemins) revalidatePath(c, 'layout');
    return { ok: true, ...r };
  } catch (e) {
    return { ok: false, refus: messageErreur(e), champs: refusDe(e)?.champs };
  }
}

// ---------- Connexion ----------
/** Empreinte de leurre : un identifiant inconnu prend autant de temps qu'un vrai, on ne peut pas deviner qui existe. */
let leurre: Promise<string> | null = null;

/**
 * Connexion. Chaque essai est noté (jamais le mot de passe). Après 5 échecs sur un compte ou 20 depuis une même adresse
 * en 15 minutes, on fait attendre. Le message d'échec reste le même quoi qu'il arrive (compte inconnu, désactivé, mauvais mot de passe).
 */
const suiteValide = (s: string) => s.startsWith('/oauth/autoriser?') && !s.includes('//');
export async function seConnecter(_: unknown, fd: FormData): Promise<Resultat> {
  const identifiant = String(fd.get('identifiant') ?? '').trim().toLowerCase().slice(0, 120);
  const mdp = String(fd.get('motDePasse') ?? '');
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || null;
  const navigateur = h.get('user-agent');
  if (!identifiant || !mdp) return { ok: false, refus: 'Indiquez votre identifiant et votre mot de passe.' };

  const attente = await attenteAvantEssai(identifiant, ip);
  if (attente > 0) {
    await noterConnexion({ identifiant, reussie: false, motif: 'attente', ip, navigateur });
    return { ok: false, refus: 'Trop d’essais. Par sécurité, réessayez dans ' + attente + ' minute' + (attente > 1 ? 's' : '') + '. Mot de passe oublié ? L’administrateur peut vous en donner un nouveau.' };
  }
  const [u] = await getDb().select().from(S.utilisateur).where(eq(S.utilisateur.identifiant, identifiant));
  const bon = await bcrypt.compare(mdp, u?.motDePasseHash ?? (await (leurre ??= bcrypt.hash('leurre-' + Math.random(), 12))));
  if (!u || !u.actif || !bon) {
    await noterConnexion({ identifiant, idUtilisateur: u?.id, reussie: false, motif: !u ? 'inconnu' : !u.actif ? 'desactive' : 'mot_de_passe', ip, navigateur });
    return { ok: false, refus: 'Identifiant ou mot de passe incorrect.' };
  }
  await noterConnexion({ identifiant, idUtilisateur: u.id, reussie: true, ip, navigateur });
  await ouvrirSession({ id: u.id, identifiant: u.identifiant, nom: u.nom, role: u.role }, u.versionSession);
  // Retour vers la page d'autorisation d'un outil, si la connexion a été demandée par elle (seule adresse de retour acceptée).
  const suite = String(fd.get('suite') ?? '');
  return { ok: true, message: 'Bienvenue.', redirection: suiteValide(suite) ? suite : '/' };
}

// ---------- Les 5 gestes ----------
export async function ouvrirCentre(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('utilisateur');
  return executer(async () => {
    const v = lire(z.object({ nomBoutique: txt.min(1), modeExploitation: z.enum(['succursale', 'franchise'], { message: 'Choisissez succursale ou franchise.' }), adresse: txt.min(1), codePostal: txt.min(1), ville: txt.min(1),
      telephone: optTxt, email: optTxt, idSociete: optIdent, dateOuverture: date, referenceContrat: optTxt }), fd);
    const r = await G.ouvrirCentre(auteurDe(s), v);
    return { message: 'Le centre est créé avec le numéro ' + r.codeBoutique + '. Désignez maintenant son gérant principal.', redirection: '/centres/' + r.codeBoutique };
  });
}
export async function changerExploitant(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('utilisateur');
  return executer(async () => {
    const v = lire(z.object({ codeBoutique: ident, idSociete: optIdent, dateReprise: date, reference: optTxt }), fd);
    if (!v.idSociete) throw new Refus('Choisissez la société qui reprend le centre.', { idSociete: 'Choisissez dans la liste.' });
    const r = await G.changerExploitant(auteurDe(s), { ...v, idSociete: v.idSociete });
    return { message: 'C’est enregistré.' + (r.aMettreAJour ? ' ' + r.aMettreAJour + ' personne' + (r.aMettreAJour > 1 ? 's ont' : ' a') + ' encore l’ancien employeur : elles apparaissent dans « À faire ».' : '') };
  });
}
export async function ajouterPersonne(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('utilisateur');
  return executer(async () => {
    const v = lire(z.object({ codeBoutique: z.union([z.literal('siege'), ident], { message: 'Choisissez le centre, ou le Siège.' }), idPersonne: optIdent, nom: optTxt, prenom: optTxt, fonction: optTxt, qualification: optTxt, email: optTxt, role: txt.min(1), estPrincipal: z.string().optional(), dateDebut: date }), fd);
    const nouvelle = !v.idPersonne ? (v.nom && v.prenom && v.fonction ? { nom: v.nom, prenom: v.prenom, fonction: v.fonction, qualification: v.qualification, email: v.email } : null) : null;
    if (!v.idPersonne && !nouvelle) throw new Refus('Choisissez la personne dans la liste, ou indiquez son nom, son prénom et sa fonction.', { idPersonne: 'Choisissez ou créez.' });
    const siege = v.codeBoutique === 'siege';
    const res = await G.ajouterPersonne(auteurDe(s), { codeBoutique: siege ? null : v.codeBoutique as number, idPersonne: v.idPersonne, nouvelle, role: v.role, estPrincipal: v.estPrincipal === 'on', dateDebut: v.dateDebut });
    if (siege) return { message: 'La personne est ajoutée au Siège.', redirection: '/personnes/' + res.matricule };
    if (fd.get('depuis') === 'personnes') return { message: 'La personne est ajoutée à l’équipe du centre.', redirection: '/centres/' + v.codeBoutique };
    return { message: 'L’équipe du centre est à jour.' };
  });
}
export async function retirerPersonne(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('utilisateur');
  return executer(async () => {
    const v = lire(z.object({ idAffectation: ident, dateFin: date }), fd);
    const r = await G.retirerPersonne(auteurDe(s), v);
    return { message: 'C’est enregistré.' + (r.etaitGerant ? ' C’était le gérant principal : désignez le suivant.' : '') };
  });
}
export async function fermerCentre(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('utilisateur');
  return executer(async () => {
    const v = lire(z.object({ codeBoutique: ident, dateFermeture: date, confirmation: z.literal('on', { message: 'Cochez la case pour confirmer.' }) }), fd);
    const r = await G.fermerCentre(auteurDe(s), v);
    return { message: 'Le centre est fermé. ' + r.postes + ' poste' + (r.postes > 1 ? 's' : '') + ' et ' + r.contrats + ' contrat' + (r.contrats > 1 ? 's' : '') + ' terminé' + (r.postes + r.contrats > 1 ? 's' : '') + '. Rien n’a été supprimé.' };
  });
}
export async function corrigerCentre(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('utilisateur');
  return executer(async () => {
    const v = lire(z.object({ codeBoutique: ident, nomBoutique: txt.min(1), adresse: optTxt, codePostal: optTxt, ville: optTxt, telephone: optTxt, email: optTxt, urlFiche: optTxt,
      modeExploitation: z.string().optional().transform((x) => (x === 'succursale' || x === 'franchise' ? x : null)), idSociete: optIdent, statut: txt.min(1) }), fd);
    const { codeBoutique, ...champs } = v;
    await G.corrigerCentre(auteurDe(s), codeBoutique, champs);
    return { message: 'La correction est enregistrée.' };
  });
}

// ---------- Sociétés, personnes ----------
export async function enregistrerSociete(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('utilisateur');
  return executer(async () => {
    const v = lire(z.object({ code: optIdent, raisonSociale: txt.min(1), typeSociete: z.enum(['siege', 'franchisee']), siren: optTxt, statut: txt.min(1), adresse: optTxt, codePostal: optTxt, ville: optTxt, telephone: optTxt, email: optTxt }), fd);
    const { code, ...fiche } = v;
    const r = await G.enregistrerSociete(auteurDe(s), code, fiche);
    return { message: 'C’est enregistré.', redirection: code ? undefined : '/societes/' + r.code };
  });
}
export async function corrigerPersonne(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('utilisateur');
  return executer(async () => {
    const v = lire(z.object({ matricule: ident, nom: txt.min(1), prenom: txt.min(1), fonction: txt.min(1), qualification: optTxt, numQualification: optTxt, email: optTxt, statut: txt.min(1) }), fd);
    const { matricule, ...fiche } = v;
    await G.corrigerPersonne(auteurDe(s), matricule, fiche);
    return { message: 'C’est enregistré.' };
  });
}

// ---------- Administration (référent ; comptes : administrateur) ----------
export async function enregistrerCode(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('referent');
  return executer(async () => {
    const v = lire(z.object({ domaine: txt.min(1), code: optTxt, libelle: txt.min(1), ordre: z.string().optional().transform((x) => (x ? Number(x) : undefined)), actif: z.string().optional() }), fd);
    await G.enregistrerCode(auteurDe(s), { ...v, code: v.code ?? undefined, actif: v.code ? v.actif === 'on' : true });
    return { message: 'La liste de choix est à jour.' };
  }, ['/admin']);
}
// ---------- Comptes ----------
const role = z.enum(ROLES);
export async function creerUtilisateur(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('administrateur');
  return executer(async () => {
    const v = lire(z.object({ identifiant: txt.min(3, 'Au moins 3 caractères.'), nom: txt.min(1, 'Indiquez le nom.'), role, motDePasse: z.string().min(C.MDP_MIN, 'Au moins ' + C.MDP_MIN + ' caractères.') }), fd);
    await C.creerCompte(auteurDe(s), v);
    return { message: 'Le compte de ' + v.nom + ' est créé. Transmettez-lui son identifiant et son mot de passe de vive voix.' };
  }, ['/admin']);
}
export async function definirMotDePasse(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('administrateur');
  return executer(async () => {
    const v = lire(z.object({ id: ident, motDePasse: z.string().min(C.MDP_MIN, 'Au moins ' + C.MDP_MIN + ' caractères.') }), fd);
    const u = await C.definirMotDePasse(auteurDe(s), v.id, v.motDePasse);
    return { message: 'Le mot de passe de ' + u.nom + ' est changé. Transmettez-le-lui de vive voix.' };
  }, ['/admin']);
}
export async function modifierCompte(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('administrateur');
  return executer(async () => {
    const v = lire(z.object({ id: ident, nom: txt, role, actif: z.enum(['oui', 'non']) }), fd);
    const u = await C.modifierCompte(auteurDe(s), s.id, v.id, { nom: v.nom, role: v.role, actif: v.actif === 'oui' });
    if (u.id === s.id) await ouvrirSession({ id: u.id, identifiant: u.identifiant, nom: u.nom, role: u.role }, u.versionSession);
    return { message: 'Le compte de ' + u.nom + ' est à jour.' + (u.actif ? '' : ' Il ne peut plus se connecter.') };
  }, ['/admin']);
}
export async function changerMonMotDePasse(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession();
  return executer(async () => {
    const v = lire(z.object({ actuel: z.string().min(1, 'Indiquez votre mot de passe actuel.'), nouveau: z.string().min(C.MDP_MIN, 'Au moins ' + C.MDP_MIN + ' caractères.'), confirmation: z.string() }), fd);
    if (v.nouveau !== v.confirmation) throw new Refus('Les deux saisies du nouveau mot de passe sont différentes.', { confirmation: 'Différent du nouveau mot de passe.' });
    const u = await C.changerMonMotDePasse(auteurDe(s), s.id, v.actuel, v.nouveau);
    // Vous restez connecté ici ; vos autres sessions (autre ordinateur, téléphone) sont fermées.
    await ouvrirSession({ id: u.id, identifiant: u.identifiant, nom: u.nom, role: u.role }, u.versionSession);
    return { message: 'Votre mot de passe est changé. Vous restez connecté ici ; ailleurs, il faudra vous reconnecter.' };
  }, ['/compte']);
}
export async function previsualiserImport(fd: FormData) {
  await exigerSession('referent');
  const f = fd.get('fichier');
  if (!(f instanceof File) || !f.size) return { ok: false as const, refus: 'Choisissez un fichier Excel (.xlsx).' };
  try { return { ok: true as const, ...(await importerFichier(Buffer.from(await f.arrayBuffer()))) }; }
  catch (e) { return { ok: false as const, refus: messageErreur(e) }; }
}
export async function confirmerImport(changements: Awaited<ReturnType<typeof importerFichier>>['changements']): Promise<Resultat> {
  const s = await exigerSession('referent');
  return executer(async () => { const n = await appliquerImport(auteurDe(s), changements); return { message: n + ' centre' + (n > 1 ? 's' : '') + ' mis à jour.' }; });
}

// ---------- Accès externes (API et MCP) ----------
/** Crée un accès et rend sa clé : c'est la seule fois où elle est visible. */
export async function creerAccesExterne(_: unknown, fd: FormData): Promise<Resultat & { cle?: string; nom?: string }> {
  const s = await exigerSession('administrateur');
  let cree: { cle: string; nom: string } | null = null;
  const r = await executer(async () => {
    const v = lire(z.object({ nom: txt.min(2, 'Au moins 2 caractères.').max(60, '60 caractères au plus.') }), fd);
    cree = await X.creerAcces(auteurDe(s), v.nom);
    return { message: 'L’accès « ' + cree.nom + ' » est créé. Copiez sa clé maintenant : elle ne sera plus affichée.' };
  }, ['/admin']);
  return r.ok && cree ? { ...r, ...(cree as { cle: string; nom: string }) } : r;
}
/** Nouvelle clé pour un accès existant : l'ancienne cesse de fonctionner. */
export async function renouvelerCleAccesExterne(_: unknown, fd: FormData): Promise<Resultat & { cle?: string; nom?: string }> {
  const s = await exigerSession('administrateur');
  let r2: { cle: string; nom: string; actif: boolean } | null = null;
  const r = await executer(async () => {
    const v = lire(z.object({ id: ident }), fd);
    r2 = await X.renouvelerCle(auteurDe(s), v.id);
    return { message: 'La clé de « ' + r2.nom + ' » est renouvelée. L’ancienne ne fonctionne plus : rebranchez l’outil avec la nouvelle.' };
  }, ['/admin']);
  return r.ok && r2 ? { ...r, cle: (r2 as { cle: string }).cle, nom: (r2 as { nom: string }).nom } : r;
}
export async function changerEtatAccesExterne(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('administrateur');
  return executer(async () => {
    const v = lire(z.object({ id: ident, actif: z.enum(['oui', 'non']) }), fd);
    await X.changerEtatAcces(auteurDe(s), v.id, v.actif === 'oui');
    return { message: v.actif === 'oui' ? 'L’accès est réactivé. Sa clé fonctionne de nouveau.' : 'L’accès est coupé. Sa clé est refusée dès maintenant.' };
  }, ['/admin']);
}
/** Avant la purge : combien d'appels seraient effacés. */
export async function compterPurgeAppels(jours: number): Promise<{ ok: true; n: number } | { ok: false; refus: string }> {
  await exigerSession('administrateur');
  try { return { ok: true, n: await X.compterAppelsAvant(Number(jours)) }; } catch (e) { return { ok: false, refus: messageErreur(e) }; }
}
export async function purgerAppelsExternes(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('administrateur');
  return executer(async () => {
    const n = await X.purgerAppels(auteurDe(s), Number(String(fd.get('jours') ?? '').trim() || NaN));
    return { message: n === 0 ? 'Aucun appel à effacer.' : n === 1 ? 'Un appel est effacé de l’historique.' : n + ' appels sont effacés de l’historique.' };
  }, ['/admin']);
}

// ---------- Autorisation d'un outil par OAuth (ChatGPT, Claude › Connecteurs, Cowork) ----------
/** L'administrateur répond à la demande d'un outil. La demande est relue et revérifiée côté serveur ; on rend l'adresse où renvoyer le navigateur. */
export async function repondreOutil(parametres: string, accord: boolean): Promise<{ ok: true; adresse: string } | { ok: false; refus: string }> {
  const s = await exigerSession('administrateur');
  try {
    const d = await O.lireDemande(new URLSearchParams(parametres));
    if (!d.ok) return d.retour ? { ok: true, adresse: d.retour } : { ok: false, refus: d.message };
    const base = O.baseDe(await headers());
    const adresse = accord ? await O.autoriser(s, d.demande, base) : O.refuser(d.demande, base);
    revalidatePath('/admin', 'layout');
    return { ok: true, adresse };
  } catch (e) { return { ok: false, refus: messageErreur(e) }; }
}
