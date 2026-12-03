/**
 * Les quatre rôles, du plus restreint au plus large. Chaque rôle fait tout ce que fait le précédent, plus un cercle de droits.
 * Source unique : le serveur s'en sert pour autoriser, les écrans pour expliquer. Pas d'import serveur ici (utilisé côté navigateur).
 */
export const ROLES = ['lecteur', 'utilisateur', 'referent', 'administrateur'] as const;
export type Role = (typeof ROLES)[number];

/** Vrai si `role` a au moins les droits de `minimum`. */
export const peut = (role: Role, minimum: Role) => ROLES.indexOf(role) >= ROLES.indexOf(minimum);

export type InfoRole = {
  libelle: string; ton: 'neutre' | 'ok' | 'alerte' | 'ko';
  /** Pour qui, en une phrase. */ pourQui: string;
  /** Ce que ce rôle ajoute au précédent. */ ajoute: string[];
};

export const INFO_ROLES: Record<Role, InfoRole> = {
  lecteur: {
    libelle: 'Lecteur', ton: 'neutre',
    pourQui: 'Pour la direction ou un service qui veut consulter sans risque de rien changer.',
    ajoute: ['Consulte l’accueil, la carte, les centres, sociétés, personnes et contrats', 'Voit la liste « À faire » et fait des recherches', 'Change son propre mot de passe'],
  },
  utilisateur: {
    libelle: 'Utilisateur', ton: 'ok',
    pourQui: 'Pour celles et ceux qui font vivre le réseau au quotidien.',
    ajoute: ['Ouvre et ferme un centre, change d’exploitant', 'Compose les équipes, désigne le gérant, enregistre un départ', 'Corrige les fiches des centres, sociétés et personnes'],
  },
  referent: {
    libelle: 'Référent', ton: 'alerte',
    pourQui: 'Pour la personne qui veille à la qualité des données.',
    ajoute: ['Exporte les données en Excel', 'Met à jour les centres par fichier Excel', 'Ajuste les listes de choix et consulte l’historique des changements'],
  },
  administrateur: {
    libelle: 'Administrateur', ton: 'ko',
    pourQui: 'Pour une ou deux personnes de confiance : tous les pouvoirs.',
    ajoute: ['Crée les comptes, choisit les rôles, donne un nouveau mot de passe', 'Désactive un compte au départ d’une personne', 'Surveille les connexions et télécharge la sauvegarde complète'],
  },
};
