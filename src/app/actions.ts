'use server';
/** Actions serveur : chaque geste vérifie la session, valide la saisie (zod), puis appelle la couche métier. */
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import * as G from '@/lib/serveur/gestes';
import * as C from '@/lib/serveur/comptes';
import { messageErreur, Refus } from '@/lib/serveur/erreurs';
import { exigerSession, auteurDe, ouvrirSession } from '@/lib/serveur/session';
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
    const err = (e as { cause?: unknown })?.cause ?? e;
    return { ok: false, refus: messageErreur(e), champs: err instanceof Refus ? err.champs : e instanceof Refus ? e.champs : undefined };
  }
}

// ---------- Connexion ----------
export async function seConnecter(_: unknown, fd: FormData): Promise<Resultat> {
  const identifiant = String(fd.get('identifiant') ?? '').trim().toLowerCase();
  const mdp = String(fd.get('motDePasse') ?? '');
  const [u] = await getDb().select().from(S.utilisateur).where(eq(S.utilisateur.identifiant, identifiant));
  if (!u || !u.actif || !(await bcrypt.compare(mdp, u.motDePasseHash))) return { ok: false, refus: 'Identifiant ou mot de passe incorrect.' };
  await ouvrirSession({ id: u.id, identifiant: u.identifiant, nom: u.nom, role: u.role });
  return { ok: true, message: 'Bienvenue.', redirection: '/' };
}

// ---------- Les 5 gestes ----------
export async function ouvrirCentre(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession();
  return executer(async () => {
    const v = lire(z.object({ nomBoutique: txt.min(1), modeExploitation: z.enum(['succursale', 'franchise'], { message: 'Choisissez succursale ou franchise.' }), adresse: txt.min(1), codePostal: txt.min(1), ville: txt.min(1),
      telephone: optTxt, email: optTxt, idSociete: optIdent, dateOuverture: date, referenceContrat: optTxt }), fd);
    const r = await G.ouvrirCentre(auteurDe(s), v);
    return { message: 'Le centre est créé avec le numéro ' + r.codeBoutique + '. Désignez maintenant son gérant principal.', redirection: '/centres/' + r.codeBoutique };
  });
}
export async function changerExploitant(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession();
  return executer(async () => {
    const v = lire(z.object({ codeBoutique: ident, idSociete: optIdent, dateReprise: date, reference: optTxt }), fd);
    if (!v.idSociete) throw new Refus('Choisissez la société qui reprend le centre.', { idSociete: 'Choisissez dans la liste.' });
    const r = await G.changerExploitant(auteurDe(s), { ...v, idSociete: v.idSociete });
    return { message: 'C’est enregistré.' + (r.aMettreAJour ? ' ' + r.aMettreAJour + ' personne' + (r.aMettreAJour > 1 ? 's ont' : ' a') + ' encore l’ancien employeur : elles apparaissent dans « À faire ».' : '') };
  });
}
export async function ajouterPersonne(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession();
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
  const s = await exigerSession();
  return executer(async () => {
    const v = lire(z.object({ idAffectation: ident, dateFin: date }), fd);
    const r = await G.retirerPersonne(auteurDe(s), v);
    return { message: 'C’est enregistré.' + (r.etaitGerant ? ' C’était le gérant principal : désignez le suivant.' : '') };
  });
}
export async function fermerCentre(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession();
  return executer(async () => {
    const v = lire(z.object({ codeBoutique: ident, dateFermeture: date, confirmation: z.literal('on', { message: 'Cochez la case pour confirmer.' }) }), fd);
    const r = await G.fermerCentre(auteurDe(s), v);
    return { message: 'Le centre est fermé. ' + r.postes + ' poste' + (r.postes > 1 ? 's' : '') + ' et ' + r.contrats + ' contrat' + (r.contrats > 1 ? 's' : '') + ' terminé' + (r.postes + r.contrats > 1 ? 's' : '') + '. Rien n’a été supprimé.' };
  });
}
export async function corrigerCentre(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession();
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
  const s = await exigerSession();
  return executer(async () => {
    const v = lire(z.object({ code: optIdent, raisonSociale: txt.min(1), typeSociete: z.enum(['siege', 'franchisee']), siren: optTxt, statut: txt.min(1), adresse: optTxt, codePostal: optTxt, ville: optTxt, telephone: optTxt, email: optTxt }), fd);
    const { code, ...fiche } = v;
    const r = await G.enregistrerSociete(auteurDe(s), code, fiche);
    return { message: 'C’est enregistré.', redirection: code ? undefined : '/societes/' + r.code };
  });
}
export async function corrigerPersonne(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession();
  return executer(async () => {
    const v = lire(z.object({ matricule: ident, nom: txt.min(1), prenom: txt.min(1), fonction: txt.min(1), qualification: optTxt, numQualification: optTxt, email: optTxt, statut: txt.min(1) }), fd);
    const { matricule, ...fiche } = v;
    await G.corrigerPersonne(auteurDe(s), matricule, fiche);
    return { message: 'C’est enregistré.' };
  });
}

// ---------- Administration (référent) ----------
export async function enregistrerCode(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('referent');
  return executer(async () => {
    const v = lire(z.object({ domaine: txt.min(1), code: optTxt, libelle: txt.min(1), ordre: z.string().optional().transform((x) => (x ? Number(x) : undefined)), actif: z.string().optional() }), fd);
    await G.enregistrerCode(auteurDe(s), { ...v, code: v.code ?? undefined, actif: v.code ? v.actif === 'on' : true });
    return { message: 'La liste de choix est à jour.' };
  }, ['/admin']);
}
// ---------- Comptes ----------
const role = z.enum(['referent', 'utilisateur']);
export async function creerUtilisateur(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('referent');
  return executer(async () => {
    const v = lire(z.object({ identifiant: txt.min(3, 'Au moins 3 caractères.'), nom: txt.min(1, 'Indiquez le nom.'), role, motDePasse: z.string().min(C.MDP_MIN, 'Au moins ' + C.MDP_MIN + ' caractères.') }), fd);
    await C.creerCompte(auteurDe(s), v);
    return { message: 'Le compte de ' + v.nom + ' est créé. Transmettez-lui son identifiant et son mot de passe de vive voix.' };
  }, ['/admin']);
}
export async function definirMotDePasse(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('referent');
  return executer(async () => {
    const v = lire(z.object({ id: ident, motDePasse: z.string().min(C.MDP_MIN, 'Au moins ' + C.MDP_MIN + ' caractères.') }), fd);
    const u = await C.definirMotDePasse(auteurDe(s), v.id, v.motDePasse);
    return { message: 'Le mot de passe de ' + u.nom + ' est changé. Transmettez-le-lui de vive voix.' };
  }, ['/admin']);
}
export async function modifierCompte(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession('referent');
  return executer(async () => {
    const v = lire(z.object({ id: ident, nom: txt, role, actif: z.enum(['oui', 'non']) }), fd);
    const u = await C.modifierCompte(auteurDe(s), s.id, v.id, { nom: v.nom, role: v.role, actif: v.actif === 'oui' });
    return { message: 'Le compte de ' + u.nom + ' est à jour.' + (u.actif ? '' : ' Il ne peut plus se connecter.') };
  }, ['/admin']);
}
export async function changerMonMotDePasse(_: unknown, fd: FormData): Promise<Resultat> {
  const s = await exigerSession();
  return executer(async () => {
    const v = lire(z.object({ actuel: z.string().min(1, 'Indiquez votre mot de passe actuel.'), nouveau: z.string().min(C.MDP_MIN, 'Au moins ' + C.MDP_MIN + ' caractères.'), confirmation: z.string() }), fd);
    if (v.nouveau !== v.confirmation) throw new Refus('Les deux saisies du nouveau mot de passe sont différentes.', { confirmation: 'Différent du nouveau mot de passe.' });
    await C.changerMonMotDePasse(auteurDe(s), s.id, v.actuel, v.nouveau);
    return { message: 'Votre mot de passe est changé. Utilisez-le à la prochaine connexion.' };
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
