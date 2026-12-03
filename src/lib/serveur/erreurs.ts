/** Erreur métier : message simple, destiné à l'utilisateur (affiché dans la fenêtre de refus). */
export class Refus extends Error {
  constructor(message: string, public champs: Record<string, string> = {}) { super(message); this.name = 'Refus'; }
}

const CONTRAINTES: Record<string, string> = {
  affectation_sans_chevauchement: 'Cette personne est déjà dans l’équipe de ce centre sur cette période.',
  affectation_un_gerant_principal: 'Ce centre a déjà un gérant principal à cette date.',
  affectation_siege_sans_chevauchement: 'Cette personne a déjà un poste au Siège sur cette période.',
  affectation_siege_sans_gerant: 'Un poste au Siège ne peut pas être celui de gérant principal : ce rôle est propre à un centre.',
  affectation_siege_employeur: 'Un poste au Siège a forcément le Siège pour employeur.',
  contrat_sans_chevauchement: 'Ce contrat chevauche un autre contrat de ce centre. Vérifiez les dates.',
  societe_siren_uk: 'Ce SIREN est déjà utilisé par une autre société.',
  societe_un_seul_siege: 'Il existe déjà une société Siège.',
  boutique_code_uk: 'Ce numéro de centre existe déjà.',
  utilisateur_identifiant_uk: 'Cet identifiant est déjà utilisé.',
  societe_siren_format: 'Le SIREN doit avoir 9 chiffres.',
  societe_cp_format: 'Le code postal doit avoir 5 chiffres.',
  boutique_cp_format: 'Le code postal doit avoir 5 chiffres.',
  boutique_dates: 'La date de fin doit suivre la date de début.',
  affectation_dates: 'La date de fin doit suivre la date de début.',
  contrat_dates: 'La date de fin doit suivre la date de début.',
};

/** Next enveloppe parfois l'erreur d'origine dans `cause` : on regarde d'abord dedans. */
const origine = (e: unknown) => (e as { cause?: unknown })?.cause ?? e;
/** Le refus métier porté par une erreur, sinon null. */
export const refusDe = (e: unknown): Refus | null => { const o = origine(e); return o instanceof Refus ? o : null; };

/** Traduit une erreur PostgreSQL ou métier en message simple. */
export function messageErreur(e: unknown): string {
  const refus = refusDe(e);
  if (refus) return refus.message;
  const pg = origine(e) as { code?: string; constraint?: string; message?: string };
  if (pg?.constraint && CONTRAINTES[pg.constraint]) return CONTRAINTES[pg.constraint];
  if (pg?.code === 'P0001' && pg.message) return pg.message;
  if (pg?.code === '23503') return 'Une valeur choisie n’existe pas (ou plus). Rechargez la page et choisissez dans la liste.';
  console.error(e);
  return 'L’enregistrement n’a pas pu se faire pour une raison technique. Réessayez dans un instant.';
}
