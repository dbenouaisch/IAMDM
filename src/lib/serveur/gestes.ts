/**
 * Les 5 gestes métier (et les corrections), chacun dans UNE transaction avec son journal.
 * Les contraintes de la base (chevauchements, gérant unique, aucune suppression) restent le dernier filet.
 */
import { and, eq, isNull, gte, or, lte, sql } from 'drizzle-orm';
import { getDb, schema as S, type Tx } from './db';
import { Refus } from './erreurs';
import {
  deduireLocalisation, formaterTelephone, formaterNom, veille, enCours, emailValide, telephoneValide, codePostalValide, sirenNormalise, sirenValide, aujourdhui,
} from '../regles';

type Auteur = string;

export async function journaliser(tx: Tx, auteur: Auteur, tableNom: string, id: string | number, action: string, geste: string, avant: unknown, apres: unknown) {
  await tx.insert(S.journal).values({ tableNom, enregistrementId: String(id), action, geste, avant: avant ?? null, apres: apres ?? null, auteur });
}

async function centre(tx: Tx, codeBoutique: number) {
  const [b] = await tx.select().from(S.boutique).where(eq(S.boutique.codeBoutique, codeBoutique)).for('update');
  if (!b) throw new Refus('Ce centre est introuvable. Rechargez la page.');
  return b;
}
async function societeParId(tx: Tx, id: number) {
  const [s] = await tx.select().from(S.societe).where(eq(S.societe.id, id));
  if (!s) throw new Refus('Cette société est introuvable. Choisissez-la dans la liste.', { societe: 'Choisissez dans la liste.' });
  return s;
}
async function siege(tx: Tx) {
  const [s] = await tx.select().from(S.societe).where(eq(S.societe.typeSociete, 'siege'));
  if (!s) throw new Refus('La société Siège n’existe pas encore. Le référent doit la créer dans Sociétés.');
  return s;
}
async function contratEnCours(tx: Tx, idBoutique: number, jour: string) {
  const [c] = await tx.select().from(S.contrat).where(and(eq(S.contrat.idBoutique, idBoutique), lte(S.contrat.dateDebut, jour), or(isNull(S.contrat.dateFin), gte(S.contrat.dateFin, jour))));
  return c ?? null;
}
function coordonnees(v: { telephone?: string | null; email?: string | null; codePostal?: string | null }) {
  const champs: Record<string, string> = {};
  if (!codePostalValide(v.codePostal)) champs.codePostal = 'Le code postal doit avoir 5 chiffres.';
  if (!telephoneValide(v.telephone)) champs.telephone = 'Le téléphone doit avoir 10 chiffres.';
  if (!emailValide(v.email)) champs.email = 'Adresse e-mail incomplète.';
  if (Object.keys(champs).length) throw new Refus('Quelques informations sont à corriger.', champs);
}

// ---------- 1. J'ouvre un centre ----------
export type OuvrirCentre = {
  nomBoutique: string; modeExploitation: 'succursale' | 'franchise'; adresse: string; codePostal: string; ville: string;
  telephone?: string | null; email?: string | null; idSociete?: number | null; dateOuverture: string; referenceContrat?: string | null;
};
export async function ouvrirCentre(auteur: Auteur, v: OuvrirCentre) {
  coordonnees(v);
  return getDb().transaction(async (tx) => {
    const s = v.modeExploitation === 'succursale' ? await siege(tx) : v.idSociete ? await societeParId(tx, v.idSociete) : null;
    if (!s) throw new Refus('Choisissez la société franchisée qui exploite ce centre.', { idSociete: 'Choisissez dans la liste.' });
    if (v.modeExploitation === 'franchise' && s.typeSociete !== 'franchisee') throw new Refus('Une franchise est exploitée par une société franchisée.', { idSociete: 'Choisissez une société franchisée.' });
    const loc = deduireLocalisation(v.codePostal);
    const [b] = await tx.insert(S.boutique).values({
      nomBoutique: v.nomBoutique.trim(), modeExploitation: v.modeExploitation, idSociete: s.id, statut: 'en_ouverture',
      adresse: v.adresse.trim(), codePostal: v.codePostal, ville: formaterNom(v.ville), departement: loc.departement, zone: loc.zone, region: loc.region,
      telephone: v.telephone ? formaterTelephone(v.telephone) : null, email: v.email || null, dateDebut: v.dateOuverture, modifiePar: auteur,
    }).returning();
    await journaliser(tx, auteur, 'boutique', b.codeBoutique, 'creation', 'ouvrir_centre', null, b);
    if (v.modeExploitation === 'franchise') {
      const [c] = await tx.insert(S.contrat).values({ idBoutique: b.id, idSociete: s.id, dateDebut: v.dateOuverture, reference: v.referenceContrat || null, typeContrat: 'franchise', modifiePar: auteur }).returning();
      await journaliser(tx, auteur, 'contrat', c.id, 'creation', 'ouvrir_centre', null, c);
    }
    return { codeBoutique: b.codeBoutique };
  });
}

// ---------- 2. Je change d'exploitant (cession) ----------
export async function changerExploitant(auteur: Auteur, v: { codeBoutique: number; idSociete: number; dateReprise: string; reference?: string | null }) {
  return getDb().transaction(async (tx) => {
    const b = await centre(tx, v.codeBoutique);
    if (b.modeExploitation !== 'franchise') throw new Refus('Seul un centre en franchise change d’exploitant par contrat. Pour une succursale, corrigez le mode d’exploitation.');
    const s = await societeParId(tx, v.idSociete);
    if (s.typeSociete !== 'franchisee') throw new Refus('La nouvelle société doit être une société franchisée.', { idSociete: 'Choisissez une société franchisée.' });
    const actuel = await contratEnCours(tx, b.id, v.dateReprise);
    if (actuel) {
      if (actuel.idSociete === s.id) throw new Refus('Choisissez la société qui reprend le centre, pas l’exploitant actuel.', { idSociete: 'C’est déjà l’exploitant.' });
      if (v.dateReprise <= actuel.dateDebut) throw new Refus('La date de reprise doit suivre le début du contrat en cours.', { dateReprise: 'Date trop tôt.' });
      const [fin] = await tx.update(S.contrat).set({ dateFin: veille(v.dateReprise), modifiePar: auteur }).where(eq(S.contrat.id, actuel.id)).returning();
      await journaliser(tx, auteur, 'contrat', actuel.id, 'modification', 'changer_exploitant', actuel, fin);
    }
    const [c] = await tx.insert(S.contrat).values({ idBoutique: b.id, idSociete: s.id, dateDebut: v.dateReprise, reference: v.reference || null, typeContrat: 'franchise', modifiePar: auteur }).returning();
    await journaliser(tx, auteur, 'contrat', c.id, 'creation', 'changer_exploitant', null, c);
    if (v.dateReprise <= aujourdhui()) {
      const [nb] = await tx.update(S.boutique).set({ idSociete: s.id, modifiePar: auteur }).where(eq(S.boutique.id, b.id)).returning();
      await journaliser(tx, auteur, 'boutique', b.codeBoutique, 'modification', 'changer_exploitant', b, nb);
    }
    const equipe = await tx.select({ id: S.affectation.id }).from(S.affectation)
      .where(and(eq(S.affectation.idBoutique, b.id), sql`${S.affectation.idSocieteEmployeur} <> ${s.id}`, or(isNull(S.affectation.dateFin), gte(S.affectation.dateFin, v.dateReprise))));
    return { aMettreAJour: equipe.length };
  });
}

// ---------- 3. J'ajoute ou je retire quelqu'un ----------
export type AjouterPersonne = {
  /** Centre du poste ; null = poste au Siège (services centraux). */
  codeBoutique: number | null; idPersonne?: number | null;
  nouvelle?: { nom: string; prenom: string; fonction: string; qualification?: string | null; email?: string | null } | null;
  role: string; estPrincipal: boolean; dateDebut: string;
};
export async function ajouterPersonne(auteur: Auteur, v: AjouterPersonne) {
  return getDb().transaction(async (tx) => {
    // Poste au Siège : pas de centre, employeur = le Siège, jamais gérant principal.
    const b = v.codeBoutique == null ? null : await centre(tx, v.codeBoutique);
    if (b && !b.idSociete) throw new Refus('Indiquez d’abord qui exploite ce centre : l’employeur de l’équipe en dépend.');
    if (!b && v.estPrincipal) throw new Refus('Le gérant principal se désigne dans un centre, pas au Siège.', { estPrincipal: 'Décochez pour un poste au Siège.' });
    const idEmployeur = b ? b.idSociete! : (await siege(tx)).id;
    let idPersonne = v.idPersonne ?? null;
    if (!idPersonne) {
      if (!v.nouvelle) throw new Refus('Choisissez la personne, ou créez-la.', { personne: 'Choisissez dans la liste.' });
      if (v.nouvelle.email && !emailValide(v.nouvelle.email)) throw new Refus('Adresse e-mail incomplète.', { email: 'Adresse e-mail incomplète.' });
      const [p] = await tx.insert(S.personne).values({ nom: formaterNom(v.nouvelle.nom), prenom: formaterNom(v.nouvelle.prenom), fonction: v.nouvelle.fonction, qualification: v.nouvelle.qualification || null, email: v.nouvelle.email || null, dateDebut: v.dateDebut, modifiePar: auteur }).returning();
      await journaliser(tx, auteur, 'personne', p.matricule, 'creation', 'ajouter_personne', null, p);
      idPersonne = p.id;
    }
    const role = v.estPrincipal ? 'gerant' : v.role;
    if (b && v.estPrincipal) {
      const [ancien] = await tx.select().from(S.affectation).where(and(eq(S.affectation.idBoutique, b.id), eq(S.affectation.estPrincipal, true), or(isNull(S.affectation.dateFin), gte(S.affectation.dateFin, v.dateDebut))));
      if (ancien && ancien.idPersonne !== idPersonne) {
        if (ancien.dateDebut >= v.dateDebut) throw new Refus('Le gérant principal actuel a commencé après cette date. Choisissez une date plus récente.', { dateDebut: 'Date trop tôt.' });
        const [fin] = await tx.update(S.affectation).set({ dateFin: veille(v.dateDebut), modifiePar: auteur }).where(eq(S.affectation.id, ancien.id)).returning();
        await journaliser(tx, auteur, 'affectation', ancien.id, 'modification', 'ajouter_personne', ancien, fin);
      }
    }
    if (!b) {
      const [deja] = await tx.select().from(S.affectation).where(and(eq(S.affectation.idPersonne, idPersonne), isNull(S.affectation.idBoutique), or(isNull(S.affectation.dateFin), gte(S.affectation.dateFin, v.dateDebut))));
      if (deja) throw new Refus('Cette personne a déjà un poste au Siège sur cette période.', { idPersonne: 'Déjà au Siège.' });
    }
    const [a] = await tx.insert(S.affectation).values({ idPersonne, idBoutique: b?.id ?? null, idSocieteEmployeur: idEmployeur, role, estPrincipal: v.estPrincipal, dateDebut: v.dateDebut, modifiePar: auteur }).returning();
    await journaliser(tx, auteur, 'affectation', a.id, 'creation', 'ajouter_personne', null, a);
    const [p] = await tx.select({ matricule: S.personne.matricule }).from(S.personne).where(eq(S.personne.id, idPersonne));
    return { idAffectation: a.id, matricule: p.matricule };
  });
}
export async function retirerPersonne(auteur: Auteur, v: { idAffectation: number; dateFin: string }) {
  return getDb().transaction(async (tx) => {
    const [a] = await tx.select().from(S.affectation).where(eq(S.affectation.id, v.idAffectation)).for('update');
    if (!a) throw new Refus('Ce poste est introuvable. Rechargez la page.');
    if (a.dateFin && a.dateFin < v.dateFin) throw new Refus(a.idBoutique ? 'Cette personne a déjà quitté le centre.' : 'Cette personne a déjà quitté le Siège.');
    if (v.dateFin < a.dateDebut) throw new Refus('La date de départ doit suivre la date d’arrivée (' + a.dateDebut + ').', { dateFin: 'Date trop tôt.' });
    const [n] = await tx.update(S.affectation).set({ dateFin: v.dateFin, modifiePar: auteur }).where(eq(S.affectation.id, a.id)).returning();
    await journaliser(tx, auteur, 'affectation', a.id, 'modification', 'retirer_personne', a, n);
    return { etaitGerant: a.estPrincipal };
  });
}

// ---------- 4. Je ferme le centre ----------
export async function fermerCentre(auteur: Auteur, v: { codeBoutique: number; dateFermeture: string }) {
  return getDb().transaction(async (tx) => {
    const b = await centre(tx, v.codeBoutique);
    if (b.statut === 'ferme') throw new Refus('Ce centre est déjà fermé.');
    if (b.dateDebut && v.dateFermeture < b.dateDebut) throw new Refus('La fermeture doit suivre l’ouverture du centre.', { dateFermeture: 'Date trop tôt.' });
    const affs = await tx.select().from(S.affectation).where(and(eq(S.affectation.idBoutique, b.id), or(isNull(S.affectation.dateFin), gte(S.affectation.dateFin, v.dateFermeture))));
    for (const a of affs) {
      const fin = a.dateDebut > v.dateFermeture ? a.dateDebut : v.dateFermeture;
      const [n] = await tx.update(S.affectation).set({ dateFin: fin, modifiePar: auteur }).where(eq(S.affectation.id, a.id)).returning();
      await journaliser(tx, auteur, 'affectation', a.id, 'modification', 'fermer_centre', a, n);
    }
    const cs = await tx.select().from(S.contrat).where(and(eq(S.contrat.idBoutique, b.id), or(isNull(S.contrat.dateFin), gte(S.contrat.dateFin, v.dateFermeture))));
    for (const c of cs) {
      const fin = c.dateDebut > v.dateFermeture ? c.dateDebut : v.dateFermeture;
      const [n] = await tx.update(S.contrat).set({ dateFin: fin, modifiePar: auteur }).where(eq(S.contrat.id, c.id)).returning();
      await journaliser(tx, auteur, 'contrat', c.id, 'modification', 'fermer_centre', c, n);
    }
    const [nb] = await tx.update(S.boutique).set({ statut: 'ferme', dateFin: v.dateFermeture, modifiePar: auteur }).where(eq(S.boutique.id, b.id)).returning();
    await journaliser(tx, auteur, 'boutique', b.codeBoutique, 'modification', 'fermer_centre', b, nb);
    return { postes: affs.length, contrats: cs.length };
  });
}

// ---------- 5. Je corrige une information ----------
export type CorrectionCentre = Partial<{
  nomBoutique: string; adresse: string | null; codePostal: string | null; ville: string | null; telephone: string | null; email: string | null;
  urlFiche: string | null; modeExploitation: 'succursale' | 'franchise' | null; idSociete: number | null; statut: string;
}>;
export async function corrigerCentre(auteur: Auteur, codeBoutique: number, v: CorrectionCentre) {
  coordonnees(v);
  return getDb().transaction(async (tx) => {
    const b = await centre(tx, codeBoutique);
    const maj: Record<string, unknown> = { ...v, modifiePar: auteur };
    if (v.nomBoutique !== undefined && !v.nomBoutique.trim()) throw new Refus('Le nom du centre est obligatoire.', { nomBoutique: 'Obligatoire.' });
    if (v.codePostal !== undefined) Object.assign(maj, (({ departement, zone, region }) => ({ departement, zone, region }))(deduireLocalisation(v.codePostal)));
    if (v.ville) maj.ville = formaterNom(v.ville);
    if (v.telephone) maj.telephone = formaterTelephone(v.telephone);
    const ct = await contratEnCours(tx, b.id, aujourdhui());
    const mode = v.modeExploitation !== undefined ? v.modeExploitation : b.modeExploitation;
    if (mode === 'succursale') {
      if (ct) throw new Refus('Ce centre a un contrat de franchise en cours : terminez-le avant de le passer en succursale.', { modeExploitation: 'Contrat en cours.' });
      maj.idSociete = (await siege(tx)).id;
    } else if (v.idSociete !== undefined && v.idSociete !== b.idSociete) {
      if (ct) throw new Refus('Ce centre a un contrat en cours : pour changer de société, utilisez « Je change d’exploitant ».', { idSociete: 'Contrat en cours.' });
      if (v.idSociete) {
        const s = await societeParId(tx, v.idSociete);
        if (mode === 'franchise' && s.typeSociete !== 'franchisee') throw new Refus('Une franchise est exploitée par une société franchisée.', { idSociete: 'Choisissez une société franchisée.' });
      }
    }
    if (v.statut === 'ferme') throw new Refus('Pour fermer un centre, utilisez « Je ferme le centre » : les postes et le contrat seront terminés avec lui.');
    const [n] = await tx.update(S.boutique).set(maj).where(eq(S.boutique.id, b.id)).returning();
    await journaliser(tx, auteur, 'boutique', b.codeBoutique, 'modification', 'corriger', b, n);
    return n;
  });
}

// ---------- Sociétés ----------
export type FicheSociete = { raisonSociale: string; typeSociete: 'siege' | 'franchisee'; siren?: string | null; statut?: string; adresse?: string | null; codePostal?: string | null; ville?: string | null; telephone?: string | null; email?: string | null };
export async function enregistrerSociete(auteur: Auteur, code: number | null, v: FicheSociete) {
  coordonnees(v);
  if (!v.raisonSociale?.trim()) throw new Refus('La raison sociale est obligatoire.', { raisonSociale: 'Obligatoire.' });
  if (!sirenValide(v.siren)) throw new Refus('Le SIREN doit avoir 9 chiffres.', { siren: '9 chiffres.' });
  const valeurs = { ...v, raisonSociale: v.raisonSociale.trim(), siren: sirenNormalise(v.siren), ville: v.ville ? formaterNom(v.ville) : v.ville, telephone: v.telephone ? formaterTelephone(v.telephone) : v.telephone, modifiePar: auteur };
  return getDb().transaction(async (tx) => {
    if (code == null) {
      const [s] = await tx.insert(S.societe).values({ ...valeurs, statut: v.statut ?? 'actif' }).returning();
      await journaliser(tx, auteur, 'societe', s.code, 'creation', 'societe', null, s);
      return s;
    }
    const [avant] = await tx.select().from(S.societe).where(eq(S.societe.code, code)).for('update');
    if (!avant) throw new Refus('Cette société est introuvable.');
    if (v.statut && v.statut !== 'actif') {
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(S.boutique).where(and(eq(S.boutique.idSociete, avant.id), sql`${S.boutique.statut} <> 'ferme'`));
      if (n) throw new Refus(n + ' centre' + (n > 1 ? 's sont' : ' est') + ' encore rattaché' + (n > 1 ? 's' : '') + ' à cette société : changez d’abord leur exploitant.');
    }
    const [s] = await tx.update(S.societe).set(valeurs).where(eq(S.societe.id, avant.id)).returning();
    await journaliser(tx, auteur, 'societe', s.code, 'modification', 'societe', avant, s);
    return s;
  });
}

// ---------- Personnes ----------
export type FichePersonne = { nom: string; prenom: string; fonction: string; qualification?: string | null; numQualification?: string | null; email?: string | null; statut?: string };
export async function corrigerPersonne(auteur: Auteur, matricule: number, v: Partial<FichePersonne>) {
  if (v.email && !emailValide(v.email)) throw new Refus('Adresse e-mail incomplète.', { email: 'Adresse e-mail incomplète.' });
  return getDb().transaction(async (tx) => {
    const [avant] = await tx.select().from(S.personne).where(eq(S.personne.matricule, matricule)).for('update');
    if (!avant) throw new Refus('Cette personne est introuvable.');
    const maj = { ...v, nom: v.nom ? formaterNom(v.nom) : undefined, prenom: v.prenom ? formaterNom(v.prenom) : undefined, modifiePar: auteur };
    const [p] = await tx.update(S.personne).set(maj).where(eq(S.personne.id, avant.id)).returning();
    await journaliser(tx, auteur, 'personne', matricule, 'modification', 'corriger', avant, p);
    return p;
  });
}

// ---------- Listes de choix (référent) ----------
export async function enregistrerCode(auteur: Auteur, v: { domaine: string; code?: string; libelle: string; ordre?: number; actif?: boolean }) {
  if (!v.libelle.trim()) throw new Refus('Le libellé est obligatoire.', { libelle: 'Obligatoire.' });
  return getDb().transaction(async (tx) => {
    if (!v.code) {
      const code = v.libelle.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60);
      const [c] = await tx.insert(S.referentielCode).values({ domaine: v.domaine, code, libelle: v.libelle.trim(), ordre: v.ordre ?? 99, modifiePar: auteur }).returning();
      await journaliser(tx, auteur, 'referentiel_code', v.domaine + '~' + code, 'creation', 'codes', null, c);
      return c;
    }
    const [avant] = await tx.select().from(S.referentielCode).where(and(eq(S.referentielCode.domaine, v.domaine), eq(S.referentielCode.code, v.code))).for('update');
    if (!avant) throw new Refus('Cette valeur est introuvable.');
    if (avant.systeme && (v.actif === false || v.libelle.trim() !== avant.libelle)) throw new Refus('Cette valeur sert aux règles de l’application : elle ne se renomme pas et ne se désactive pas.');
    const [c] = await tx.update(S.referentielCode).set({ libelle: v.libelle.trim(), ordre: v.ordre ?? avant.ordre, actif: v.actif ?? avant.actif, modifiePar: auteur })
      .where(and(eq(S.referentielCode.domaine, v.domaine), eq(S.referentielCode.code, v.code))).returning();
    await journaliser(tx, auteur, 'referentiel_code', v.domaine + '~' + v.code, 'modification', 'codes', avant, c);
    return c;
  });
}

export { enCours };
