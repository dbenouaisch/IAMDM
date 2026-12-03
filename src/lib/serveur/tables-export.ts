/**
 * Les tables que le référent peut exporter, avec à quoi elles servent.
 * Sert à la fois à l'écran d'Administration et à l'onglet « Lisez-moi » du fichier Excel.
 * Jamais d'empreinte de mot de passe à l'export (colonne retirée).
 */
export type CleTable = 'boutique' | 'societe' | 'personne' | 'affectation' | 'contrat' | 'referentielCode' | 'kpiBoutique' | 'journal' | 'utilisateur' | 'connexion' | 'accesExterne' | 'appelExterne';
export type Groupe = 'reseau' | 'reglages' | 'tracabilite';
export type TableExport = { cle: CleTable; groupe: Groupe; onglet: string; libelle: string; role: string; retirer?: string[]; /** Données d'accès : réservées à l'administrateur. */ admin?: true };

/** Les tables sont présentées par famille : on trouve plus vite ce qu'on cherche. */
export const GROUPES: { id: Groupe; libelle: string; phrase: string }[] = [
  { id: 'reseau', libelle: 'Le réseau', phrase: 'Centres, sociétés, personnes et qui travaille où.' },
  { id: 'reglages', libelle: 'Les réglages et chiffres', phrase: 'Les listes de choix et les indicateurs suivis.' },
  { id: 'tracabilite', libelle: 'La traçabilité', phrase: 'Ce qui a changé, qui a accès, qui s’est connecté.' },
];

export const TABLES_EXPORT: TableExport[] = [
  { cle: 'boutique', groupe: 'reseau', onglet: 'Centres', libelle: 'Centres', role: 'Un centre auditif par ligne : numéro, nom, adresse, contacts, statut, dates d’ouverture et de fermeture.' },
  { cle: 'societe', groupe: 'reseau', onglet: 'Sociétés', libelle: 'Sociétés', role: 'Le Siège et les sociétés franchisées : raison sociale, SIREN, adresse, statut.' },
  { cle: 'personne', groupe: 'reseau', onglet: 'Personnes', libelle: 'Personnes', role: 'Chaque personne du réseau : matricule, nom, prénom, fonction (son métier), statut.' },
  { cle: 'affectation', groupe: 'reseau', onglet: 'Équipes', libelle: 'Équipes', role: 'Qui travaille où, avec quel rôle, depuis quand et jusqu’à quand. Centre vide = poste au Siège. L’employeur se lit ici.' },
  { cle: 'contrat', groupe: 'reseau', onglet: 'Contrats', libelle: 'Contrats', role: 'Quelle société exploite quel centre, de quelle date à quelle date.' },
  { cle: 'referentielCode', groupe: 'reglages', onglet: 'Listes de choix', libelle: 'Listes de choix', role: 'Les valeurs proposées dans les fiches (fonctions, rôles, statuts, types de contrat) : code et libellé. Sert à traduire les codes des autres onglets.' },
  { cle: 'kpiBoutique', groupe: 'reglages', onglet: 'Indicateurs', libelle: 'Indicateurs', role: 'Les chiffres suivis par centre et par période.' },
  { cle: 'journal', groupe: 'tracabilite', onglet: 'Historique', libelle: 'Historique', role: 'Chaque modification : qui, quand, quel geste, la valeur avant et après.' },
  { cle: 'utilisateur', groupe: 'tracabilite', onglet: 'Comptes', libelle: 'Comptes', role: 'Les personnes qui peuvent se connecter et leur rôle. Le mot de passe n’est jamais exporté.', retirer: ['motDePasseHash'], admin: true },
  { cle: 'connexion', groupe: 'tracabilite', onglet: 'Connexions', libelle: 'Connexions', role: 'Chaque tentative de connexion : qui, quand, d’où, réussie ou non.', admin: true },
  { cle: 'accesExterne', groupe: 'tracabilite', onglet: 'Accès externes', libelle: 'Accès externes', role: 'Les outils autorisés à lire le référentiel (API, MCP). La clé n’est jamais exportée.', retirer: ['empreinte'], admin: true },
  { cle: 'appelExterne', groupe: 'tracabilite', onglet: 'Appels externes', libelle: 'Appels externes', role: 'Chaque lecture faite par un outil externe : lequel, quand, quoi, réussie ou refusée.', admin: true },
];

/** Les tables qu'un rôle peut exporter. */
export const tablesPour = (admin: boolean) => TABLES_EXPORT.filter((t) => admin || !t.admin);
