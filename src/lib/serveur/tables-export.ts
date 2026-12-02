/**
 * Les tables que le référent peut exporter, avec à quoi elles servent.
 * Sert à la fois à l'écran d'Administration et à l'onglet « Lisez-moi » du fichier Excel.
 * Jamais d'empreinte de mot de passe à l'export (colonne retirée).
 */
export type CleTable = 'boutique' | 'societe' | 'personne' | 'affectation' | 'contrat' | 'referentielCode' | 'kpiBoutique' | 'journal' | 'utilisateur' | 'connexion';
export type TableExport = { cle: CleTable; onglet: string; libelle: string; role: string; retirer?: string[] };

export const TABLES_EXPORT: TableExport[] = [
  { cle: 'boutique', onglet: 'Centres', libelle: 'Centres', role: 'Un centre auditif par ligne : numéro, nom, adresse, contacts, statut, dates d’ouverture et de fermeture.' },
  { cle: 'societe', onglet: 'Sociétés', libelle: 'Sociétés', role: 'Le Siège et les sociétés franchisées : raison sociale, SIREN, adresse, statut.' },
  { cle: 'personne', onglet: 'Personnes', libelle: 'Personnes', role: 'Chaque personne du réseau : matricule, nom, prénom, fonction (son métier), statut.' },
  { cle: 'affectation', onglet: 'Équipes', libelle: 'Équipes (affectations)', role: 'Qui travaille où, avec quel rôle, depuis quand et jusqu’à quand. Centre vide = poste au Siège. L’employeur se lit ici.' },
  { cle: 'contrat', onglet: 'Contrats', libelle: 'Contrats de franchise', role: 'Quelle société exploite quel centre, de quelle date à quelle date.' },
  { cle: 'referentielCode', onglet: 'Listes de choix', libelle: 'Listes de choix', role: 'Les valeurs proposées dans les fiches (fonctions, rôles, statuts, types de contrat) : code et libellé. Sert à traduire les codes des autres onglets.' },
  { cle: 'kpiBoutique', onglet: 'Indicateurs', libelle: 'Indicateurs', role: 'Les chiffres suivis par centre et par période.' },
  { cle: 'journal', onglet: 'Historique', libelle: 'Historique des changements', role: 'Chaque modification : qui, quand, quel geste, la valeur avant et après.' },
  { cle: 'utilisateur', onglet: 'Comptes', libelle: 'Comptes', role: 'Les personnes qui peuvent se connecter et leur rôle. Le mot de passe n’est jamais exporté.', retirer: ['motDePasseHash'] },
  { cle: 'connexion', onglet: 'Connexions', libelle: 'Connexions', role: 'Chaque tentative de connexion : qui, quand, d’où, réussie ou non.' },
];
