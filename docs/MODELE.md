# Modèle de données (MDM réseau) et où chaque règle est appliquée

Source fonctionnelle : documents du projet claude.ai « Afnor v2 » (`claude/modele-donnees-reseau.md`, `claude/regles-metier.md`). Ce fichier décrit leur mise en œuvre dans ce code.

## Tables (`src/lib/db/schema.ts`)
| Table | Code métier (figé, jamais réutilisé) | Contenu |
|---|---|---|
| `societe` | `code` (séquence `societe_code_seq`) | Siège ou société franchisée (`type_societe` = `siege` \| `franchisee`), SIREN unique, adresse du siège social |
| `boutique` | `code_boutique` (séquence ; reprise du N° du fichier 1–91, puis 92, 93…) | Centre : mode (`succursale` \| `franchise`), exploitant `id_societe`, adresse, CP, département, zone, région, téléphone, e-mail, fiche web |
| `personne` | `matricule` (séquence) | Collaborateur : fonction (métier), qualification, e-mail. **Pas d'employeur** : il se déduit des affectations |
| `affectation` | `id` | Personne ↔ centre, employeur, rôle, gérant principal, dates. **Centre vide = poste au Siège** (services centraux, décision du 2 décembre 2026) |
| `contrat` | `id` | Contrat de franchise daté : centre, société, référence, type |
| `kpi_boutique` | (centre, indicateur, période) | Indicateurs par centre et par période |
| `referentiel_code` | (`domaine`, `code`) | Listes de choix ; `systeme` = valeur utilisée par les règles |
| `journal` | `id` | Historique : table, id, action, geste, avant, après, auteur, date |
| `utilisateur` | `identifiant` | Comptes, rôle `lecteur` \| `utilisateur` \| `referent` \| `administrateur` (cumulatifs) ; `version_session` augmente à chaque changement de mot de passe, rôle ou accès |
| `connexion` | `id` | Journal des tentatives de connexion (réussie ou non, motif, adresse IP, navigateur ; jamais le mot de passe) |
| `acces_externe` | `nom` | Un outil autorisé à lire le référentiel (API ou MCP) : nom, empreinte SHA-256 de sa clé (jamais la clé), début de la clé, actif, dernière utilisation. Jamais supprimé : coupé |
| `appel_externe` | `id` | Historique des appels des outils externes : accès (vide si clé inconnue), porte `api` \| `mcp`, cible, réussi, statut, adresse IP, date. **Seule table qui s'efface** : purge depuis l'Administration, tracée au journal |

Valeurs codées : clé étrangère composite (`*_domaine`, code) vers `referentiel_code`, avec un CHECK qui fige le domaine. Valeurs figées (`type_societe`, `mode_exploitation`, `zone`) : types énumérés PostgreSQL.
Traçabilité sur toutes les tables : `cree_le`, `modifie_le` (mis à jour par déclencheur), `modifie_par`.

## Règles d'intégrité → mise en œuvre
| # | Règle | Où |
|---|---|---|
| 1 | Succursale → Siège ; franchise → société franchisée | `gestes.ts` (`ouvrirCentre`, `corrigerCentre`), contrôle « À faire » `controleRattachement` |
| 2 | Franchise : un seul contrat actif à une date | Contrainte d'exclusion `contrat_sans_chevauchement` ; cession `changerExploitant` |
| 3 | Un seul gérant principal à une date | Contrainte `affectation_un_gerant_principal` ; remplacement automatique dans `ajouterPersonne` ; « À faire » si absent |
| 4 | Employeur = Siège (succursale ou poste au Siège) ou exploitant (franchise) | `ajouterPersonne` (employeur = `boutique.id_societe`, ou le Siège sans centre) ; déclencheur `affectation_siege_employeur` ; « À faire » si incohérent après cession |
| 5 | Pas de chevauchement d'affectations (même personne, même centre ; ou deux postes au Siège) | Contraintes `affectation_sans_chevauchement` et `affectation_siege_sans_chevauchement` |
| 5 bis | Un poste au Siège n'est jamais gérant principal | Contrainte `affectation_siege_sans_gerant` ; refus dans `ajouterPersonne` |
| 6 | Cession : clôture la veille, nouveau contrat, historique | `changerExploitant` (transaction + journal) |
| 7 | Qualification si requise | Champ `personne.qualification`, filtre « Qualification à compléter » |
| 8 | Département, zone, région déduits du code postal | `deduireLocalisation` (testé), appliqué à chaque saisie et à l'import |
| 9 | Ajouter une valeur ne change pas la structure | `referentiel_code` + Administration → Listes de choix |
| 10 | Seules les fiches complètes servent au suivi (décision du 2 décembre 2026) | `etatFiche` (calculé, jamais saisi) ; badge Complète / À compléter |
| 11 | Aucune suppression, identifiants stables | Déclencheurs `*_sans_suppression` et `*_code_fige` ; journal non modifiable |

## Ouverture vers le module qualité
Points de connexion : `boutique.id` (centre audité), `societe.id` (titulaire de certificat), `personne.id` (auditeur, responsable d'action), `affectation` datée (qui était en poste le jour de l'audit), `referentiel_code` (nouveaux domaines), `kpi_boutique`.

## Connexion OAuth (accès externes)
- `client_oauth` : outil enregistré automatiquement (identifiant, nom déclaré, adresses de retour, empreinte du secret éventuel).
- `code_oauth` : code d'autorisation (empreinte), 5 minutes, usage unique, défi PKCE.
- `jeton_oauth` : jetons d'accès (1 h) et de renouvellement (30 jours, usage unique), par empreinte, rattachés à une ligne `acces_externe` de type `oauth`.
