/**
 * Schéma du référentiel réseau (MDM) — conforme à claude/modele-donnees-reseau.md.
 * 7 tables métier + referentiel_code, journal, utilisateur.
 * Règles portées par la base (voir drizzle/0001_regles.sql) :
 *  - pas de chevauchement d'affectations (même personne, même centre) ;
 *  - un seul gérant principal à une date donnée par centre ;
 *  - un seul contrat de franchise à une date donnée par centre ;
 *  - aucune suppression (règle 11) ;
 *  - un seul Siège.
 */
import { sql } from 'drizzle-orm';
import {
  pgTable, pgEnum, serial, integer, text, varchar, boolean, date, timestamp, numeric,
  jsonb, bigserial, primaryKey, foreignKey, uniqueIndex, index, check, type AnyPgColumn,
} from 'drizzle-orm/pg-core';

export const typeSociete = pgEnum('type_societe', ['siege', 'franchisee']);
export const modeExploitation = pgEnum('mode_exploitation', ['succursale', 'franchise']);
export const zone = pgEnum('zone', ['Paris', 'Île-de-France', 'Province']);
export const roleUtilisateur = pgEnum('role_utilisateur', ['lecteur', 'utilisateur', 'referent', 'administrateur']);

/** Colonnes de traçabilité communes à toutes les tables. */
const trace = {
  creeLe: timestamp('cree_le', { withTimezone: true }).notNull().defaultNow(),
  modifieLe: timestamp('modifie_le', { withTimezone: true }).notNull().defaultNow(),
  modifiePar: text('modifie_par'),
};
/** Champs MDM communs (hors code métier et statut, propres à chaque table). */
const mdm = {
  dateDebut: date('date_debut'),
  dateFin: date('date_fin'),
  sourceSysteme: text('source_systeme').notNull().default('Saisie'),
};

// ---------- Listes de choix ----------
export const referentielCode = pgTable('referentiel_code', {
  domaine: varchar('domaine', { length: 40 }).notNull(),
  code: varchar('code', { length: 60 }).notNull(),
  libelle: text('libelle').notNull(),
  ordre: integer('ordre').notNull().default(0),
  actif: boolean('actif').notNull().default(true),
  /** Valeur utilisée par les règles : ne se renomme pas, ne se désactive pas. */
  systeme: boolean('systeme').notNull().default(false),
  unite: text('unite'),
  cible: numeric('cible'),
  seuilAlerte: numeric('seuil_alerte'),
  ...trace,
}, (t) => [primaryKey({ columns: [t.domaine, t.code] })]);

/** Référence codée : colonne de domaine figée + code, clé étrangère vers referentiel_code. */
const refCode = (domaineCol: AnyPgColumn, codeCol: AnyPgColumn, nom: string) =>
  foreignKey({ name: nom, columns: [domaineCol, codeCol], foreignColumns: [referentielCode.domaine, referentielCode.code] });

// ---------- Sociétés ----------
export const societe = pgTable('societe', {
  id: serial('id').primaryKey(),
  code: integer('code').notNull().default(sql`nextval('societe_code_seq')`),
  raisonSociale: text('raison_sociale').notNull(),
  typeSociete: typeSociete('type_societe').notNull(),
  siren: varchar('siren', { length: 9 }),
  statutDomaine: varchar('statut_domaine', { length: 40 }).notNull().default('statut_societe'),
  statut: varchar('statut', { length: 60 }).notNull().default('actif'),
  adresse: text('adresse'),
  codePostal: varchar('code_postal', { length: 5 }),
  ville: text('ville'),
  telephone: varchar('telephone', { length: 14 }),
  email: text('email'),
  ...mdm,
  ...trace,
}, (t) => [
  uniqueIndex('societe_code_uk').on(t.code),
  uniqueIndex('societe_siren_uk').on(t.siren),
  uniqueIndex('societe_un_seul_siege').on(t.typeSociete).where(sql`type_societe = 'siege'`),
  check('societe_statut_domaine', sql`${t.statutDomaine} = 'statut_societe'`),
  check('societe_siren_format', sql`${t.siren} IS NULL OR ${t.siren} ~ '^[0-9]{9}$'`),
  check('societe_cp_format', sql`${t.codePostal} IS NULL OR ${t.codePostal} ~ '^[0-9]{5}$'`),
  refCode(t.statutDomaine, t.statut, 'societe_statut_fk'),
]);

// ---------- Boutiques (centres) ----------
export const boutique = pgTable('boutique', {
  id: serial('id').primaryKey(),
  /** Code métier : entier attribué une fois, jamais réutilisé (séquence boutique_code_seq). */
  codeBoutique: integer('code_boutique').notNull().default(sql`nextval('boutique_code_seq')`),
  nomBoutique: text('nom_boutique').notNull(),
  modeExploitation: modeExploitation('mode_exploitation'),
  /** Exploitant : Siège pour une succursale, société du contrat en cours pour une franchise. */
  idSociete: integer('id_societe').references(() => societe.id),
  statutDomaine: varchar('statut_domaine', { length: 40 }).notNull().default('statut_centre'),
  statut: varchar('statut', { length: 60 }).notNull().default('actif'),
  adresse: text('adresse'),
  codePostal: varchar('code_postal', { length: 5 }),
  departement: varchar('departement', { length: 3 }),
  ville: text('ville'),
  zone: zone('zone'),
  region: text('region'),
  telephone: varchar('telephone', { length: 14 }),
  email: text('email'),
  urlFiche: text('url_fiche'),
  ...mdm,
  ...trace,
}, (t) => [
  uniqueIndex('boutique_code_uk').on(t.codeBoutique),
  index('boutique_societe_ix').on(t.idSociete),
  check('boutique_statut_domaine', sql`${t.statutDomaine} = 'statut_centre'`),
  check('boutique_cp_format', sql`${t.codePostal} IS NULL OR ${t.codePostal} ~ '^[0-9]{5}$'`),
  check('boutique_dates', sql`${t.dateFin} IS NULL OR ${t.dateDebut} IS NULL OR ${t.dateFin} >= ${t.dateDebut}`),
  refCode(t.statutDomaine, t.statut, 'boutique_statut_fk'),
]);

// ---------- Personnes ----------
export const personne = pgTable('personne', {
  id: serial('id').primaryKey(),
  matricule: integer('matricule').notNull().default(sql`nextval('personne_matricule_seq')`),
  nom: text('nom').notNull(),
  prenom: text('prenom').notNull(),
  fonctionDomaine: varchar('fonction_domaine', { length: 40 }).notNull().default('fonction'),
  fonction: varchar('fonction', { length: 60 }).notNull(),
  qualification: text('qualification'),
  numQualification: text('num_qualification'),
  email: text('email'),
  statutDomaine: varchar('statut_domaine', { length: 40 }).notNull().default('statut_personne'),
  statut: varchar('statut', { length: 60 }).notNull().default('actif'),
  ...mdm,
  ...trace,
}, (t) => [
  uniqueIndex('personne_matricule_uk').on(t.matricule),
  check('personne_fonction_domaine', sql`${t.fonctionDomaine} = 'fonction'`),
  check('personne_statut_domaine', sql`${t.statutDomaine} = 'statut_personne'`),
  refCode(t.fonctionDomaine, t.fonction, 'personne_fonction_fk'),
  refCode(t.statutDomaine, t.statut, 'personne_statut_fk'),
]);

// ---------- Affectations (N:N personne ↔ boutique) ----------
export const affectation = pgTable('affectation', {
  id: serial('id').primaryKey(),
  idPersonne: integer('id_personne').notNull().references(() => personne.id),
  /** Centre du poste. Vide = poste au Siège (services centraux) : l'employeur est alors le Siège, jamais gérant principal. */
  idBoutique: integer('id_boutique').references(() => boutique.id),
  /** Employeur : Siège (succursale) ou société exploitante (franchise) — règle 4. */
  idSocieteEmployeur: integer('id_societe_employeur').notNull().references(() => societe.id),
  roleDomaine: varchar('role_domaine', { length: 40 }).notNull().default('role'),
  role: varchar('role', { length: 60 }).notNull(),
  estPrincipal: boolean('est_principal').notNull().default(false),
  dateDebut: date('date_debut').notNull(),
  dateFin: date('date_fin'),
  sourceSysteme: text('source_systeme').notNull().default('Saisie'),
  ...trace,
}, (t) => [
  index('affectation_boutique_ix').on(t.idBoutique),
  index('affectation_personne_ix').on(t.idPersonne),
  check('affectation_role_domaine', sql`${t.roleDomaine} = 'role'`),
  check('affectation_dates', sql`${t.dateFin} IS NULL OR ${t.dateFin} >= ${t.dateDebut}`),
  refCode(t.roleDomaine, t.role, 'affectation_role_fk'),
]);

// ---------- Contrats de franchise ----------
export const contrat = pgTable('contrat', {
  id: serial('id').primaryKey(),
  idBoutique: integer('id_boutique').notNull().references(() => boutique.id),
  idSociete: integer('id_societe').notNull().references(() => societe.id),
  reference: text('reference'),
  typeDomaine: varchar('type_domaine', { length: 40 }).notNull().default('type_contrat'),
  typeContrat: varchar('type_contrat', { length: 60 }),
  dateDebut: date('date_debut').notNull(),
  dateFin: date('date_fin'),
  sourceSysteme: text('source_systeme').notNull().default('Saisie'),
  ...trace,
}, (t) => [
  index('contrat_boutique_ix').on(t.idBoutique),
  check('contrat_type_domaine', sql`${t.typeDomaine} = 'type_contrat'`),
  check('contrat_dates', sql`${t.dateFin} IS NULL OR ${t.dateFin} >= ${t.dateDebut}`),
  refCode(t.typeDomaine, t.typeContrat, 'contrat_type_fk'),
]);

// ---------- Indicateurs par boutique et par période ----------
export const kpiBoutique = pgTable('kpi_boutique', {
  id: serial('id').primaryKey(),
  idBoutique: integer('id_boutique').notNull().references(() => boutique.id),
  indicateurDomaine: varchar('indicateur_domaine', { length: 40 }).notNull().default('indicateur'),
  indicateur: varchar('indicateur', { length: 60 }).notNull(),
  periode: date('periode').notNull(),
  valeur: numeric('valeur').notNull(),
  sourceSysteme: text('source_systeme').notNull().default('Saisie'),
  ...trace,
}, (t) => [
  uniqueIndex('kpi_uk').on(t.idBoutique, t.indicateur, t.periode),
  check('kpi_indicateur_domaine', sql`${t.indicateurDomaine} = 'indicateur'`),
  refCode(t.indicateurDomaine, t.indicateur, 'kpi_indicateur_fk'),
]);

// ---------- Journal (historique) ----------
export const journal = pgTable('journal', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  tableNom: varchar('table_nom', { length: 40 }).notNull(),
  enregistrementId: text('enregistrement_id').notNull(),
  action: varchar('action', { length: 30 }).notNull(),
  geste: varchar('geste', { length: 40 }),
  avant: jsonb('avant'),
  apres: jsonb('apres'),
  auteur: text('auteur').notNull(),
  le: timestamp('le', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('journal_cible_ix').on(t.tableNom, t.enregistrementId)]);

// ---------- Utilisateurs ----------
export const utilisateur = pgTable('utilisateur', {
  id: serial('id').primaryKey(),
  identifiant: varchar('identifiant', { length: 80 }).notNull(),
  nom: text('nom').notNull(),
  motDePasseHash: text('mot_de_passe_hash').notNull(),
  role: roleUtilisateur('role').notNull().default('utilisateur'),
  actif: boolean('actif').notNull().default(true),
  /** Augmenté à chaque changement de mot de passe, de rôle ou d'accès : les sessions ouvertes avant deviennent invalides. */
  versionSession: integer('version_session').notNull().default(0),
  ...trace,
}, (t) => [uniqueIndex('utilisateur_identifiant_uk').on(t.identifiant)]);

/** Journal des tentatives de connexion (réussies ou non) : sert à freiner les essais répétés et à repérer un accès suspect. */
export const connexion = pgTable('connexion', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  identifiant: varchar('identifiant', { length: 120 }).notNull(),
  idUtilisateur: integer('id_utilisateur').references(() => utilisateur.id),
  reussie: boolean('reussie').notNull(),
  motif: varchar('motif', { length: 40 }),
  ip: varchar('ip', { length: 64 }),
  navigateur: text('navigateur'),
  le: timestamp('le', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('connexion_identifiant_ix').on(t.identifiant, t.le), index('connexion_ip_ix').on(t.ip, t.le), index('connexion_le_ix').on(t.le)]);

/** Accès externes en lecture (API et MCP) : une clé par outil branché. On ne garde que l'empreinte de la clé, jamais la clé. Jamais supprimé : coupé. */
export const accesExterne = pgTable('acces_externe', {
  id: serial('id').primaryKey(),
  nom: text('nom').notNull(),
  empreinte: varchar('empreinte', { length: 64 }).notNull(),
  /** Début de la clé, pour la reconnaître à l'écran. */
  prefixe: varchar('prefixe', { length: 12 }).notNull(),
  actif: boolean('actif').notNull().default(true),
  derniereUtilisation: timestamp('derniere_utilisation', { withTimezone: true }),
  /** `cle` : clé créée dans l'Administration ; `oauth` : outil autorisé par un administrateur (ChatGPT, Claude…), jetons dans `jeton_oauth`. */
  type: varchar('type', { length: 8 }).notNull().default('cle'),
  clientId: varchar('client_id', { length: 64 }),
  idUtilisateur: integer('id_utilisateur').references(() => utilisateur.id),
  ...trace,
}, (t) => [uniqueIndex('acces_externe_nom_uk').on(t.nom), uniqueIndex('acces_externe_empreinte_uk').on(t.empreinte)]);

/** Historique des appels externes (réussis ou refusés). Jamais la clé. Se purge depuis l'Administration (seule table qui s'efface, avec l'accord de l'administrateur). */
export const appelExterne = pgTable('appel_externe', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  idAcces: integer('id_acces').references(() => accesExterne.id),
  porte: varchar('porte', { length: 8 }).notNull(),
  cible: text('cible').notNull(),
  reussi: boolean('reussi').notNull(),
  statut: integer('statut').notNull(),
  ip: varchar('ip', { length: 64 }),
  le: timestamp('le', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('appel_externe_le_ix').on(t.le), index('appel_externe_acces_ix').on(t.idAcces, t.le)]);

/** Outils enregistrés auprès du serveur OAuth (enregistrement automatique). Le secret, s'il y en a un, n'est gardé qu'en empreinte. */
export const clientOauth = pgTable('client_oauth', {
  id: serial('id').primaryKey(),
  clientId: varchar('client_id', { length: 64 }).notNull(),
  nom: text('nom').notNull(),
  adressesRetour: jsonb('adresses_retour').$type<string[]>().notNull(),
  methode: varchar('methode', { length: 24 }).notNull(),
  secretEmpreinte: varchar('secret_empreinte', { length: 64 }),
  creeLe: timestamp('cree_le', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('client_oauth_client_uk').on(t.clientId), index('client_oauth_le_ix').on(t.creeLe)]);

/** Codes d'autorisation : 5 minutes, usage unique, liés au défi PKCE. */
export const codeOauth = pgTable('code_oauth', {
  empreinte: varchar('empreinte', { length: 64 }).primaryKey(),
  clientId: varchar('client_id', { length: 64 }).notNull(),
  idAcces: integer('id_acces').notNull().references(() => accesExterne.id),
  adresseRetour: text('adresse_retour').notNull(),
  defi: varchar('defi', { length: 128 }).notNull(),
  ressource: text('ressource'),
  expireLe: timestamp('expire_le', { withTimezone: true }).notNull(),
  utilise: boolean('utilise').notNull().default(false),
});

/** Jetons remis aux outils : accès (1 h) et renouvellement (30 jours, à usage unique). */
export const jetonOauth = pgTable('jeton_oauth', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  empreinte: varchar('empreinte', { length: 64 }).notNull(),
  type: varchar('type', { length: 16 }).notNull(),
  idAcces: integer('id_acces').notNull().references(() => accesExterne.id),
  clientId: varchar('client_id', { length: 64 }).notNull(),
  expireLe: timestamp('expire_le', { withTimezone: true }).notNull(),
  revoque: boolean('revoque').notNull().default(false),
  creeLe: timestamp('cree_le', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('jeton_oauth_empreinte_uk').on(t.empreinte), index('jeton_oauth_acces_ix').on(t.idAcces)]);

export type Societe = typeof societe.$inferSelect;
export type Boutique = typeof boutique.$inferSelect;
export type Personne = typeof personne.$inferSelect;
export type Affectation = typeof affectation.$inferSelect;
export type Contrat = typeof contrat.$inferSelect;
export type Code = typeof referentielCode.$inferSelect;
