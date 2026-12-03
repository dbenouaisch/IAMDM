# Accès externes en lecture (API + MCP) — conception

Date : 3 décembre 2026 · Statut : à valider

## Pourquoi
D'autres outils doivent lire le référentiel sans ressaisie : Echo et Claude (par MCP), Wizville, Pennylane ou un classeur Excel (par API web). Le MDM reste la source du « qui est qui, qui exploite quoi, qui travaille où ».

## Objectifs
- Lecture seule, par deux portes : `/api/v1/…` (JSON) et `/api/mcp` (MCP, transport HTTP).
- Accès gérés par l'administrateur dans l'application : créer, couper, voir la dernière utilisation. Aucun `.env` à toucher.
- Même code sur le PC (Docker) et sur le VPS OVH.

## Hors périmètre
- Aucune écriture depuis l'extérieur.
- Pas de périmètre par accès : chaque accès lit **tout** (décision du 3 décembre 2026), sauf les comptes, connexions et mots de passe.
- Pas d'indicateurs (`kpi_boutique` reste hors exposition, cf. module qualité).

## Approches envisagées
1. **Clés en base + page d'admin, bibliothèque MCP officielle** — retenue (choix de l'utilisateur pour la page d'admin ; bibliothèque : mon choix, elle suit les évolutions du protocole).
2. Clés dans le `.env` : écartée, demande l'accès au serveur et un redémarrage, sans traçabilité.
3. Protocole MCP écrit à la main : écartée, moins de dépendance mais à maintenir soi-même.

## Conception
- **Table `acces_externe`** (migration) : `id`, `nom`, `empreinte` (SHA-256 de la clé), `prefixe` (8 premiers caractères, pour reconnaître la clé), `actif`, `derniere_utilisation`, champs de traçabilité. Jamais supprimée : désactivée.
- **Table `appel_externe`** (historique des appels, demande du 3 décembre 2026) : `id`, `acces_id` (nul si clé inconnue), `porte` (`api` | `mcp`), `cible` (adresse appelée ou nom de l'outil MCP), `reussi`, `statut` (200, 401, 404…), `ip`, `le`. Une ligne par appel, y compris les refus (clé fausse ou coupée : utile pour repérer un accès suspect). Jamais la clé. Écrit hors transaction métier, comme `connexion`. Affiché dans l'onglet « Accès externes » (derniers appels, filtrables par accès, refusés en badge écrit) et ajouté à l'export Excel réservé à l'administrateur (onglet « Appels externes »). Ce n'est pas un geste : pas de ligne au `journal`.
- **Purge de l'historique des appels** (demande du 3 décembre 2026) : dans l'onglet, un formulaire discret « Je vide l'historique de plus de [n] jours », n = 60 par défaut, saisissable (entier, 1 à 3650). Réservé à l'administrateur. Fenêtre `Dialogue` de confirmation qui annonce le nombre de lignes concernées avant d'effacer (« 1 240 appels de plus de 60 jours seront effacés. Cette action est définitive. »). La purge elle-même est un geste : une ligne au `journal` (qui, quand, n, nombre de lignes effacées). Seule exception à « aucune suppression » : `appel_externe` n'est pas une donnée du référentiel et n'est pas dans la liste du déclencheur `mdm_interdire_suppression` (comme `connexion`). La valeur n n'est pas mémorisée : 60 est reproposé à chaque fois.
- **Gestes** (`gestes.ts`) : `creerAcces`, `couperAcces`, `reactiverAcces` — transaction + journal (sans la clé). Réservés à l'administrateur.
- **Clé** : 32 octets aléatoires, affichée une seule fois à la création. Envoyée par le client en `Authorization: Bearer <clé>`.
- **`src/lib/serveur/acces-externe.ts`** : vérifie la clé (comparaison d'empreinte), met à jour `derniere_utilisation` (au plus une fois par minute), renvoie 401 sinon.
- **`src/lib/serveur/lecture-externe.ts`** : lectures communes sur `chargerReseau()` — lister/lire centres (avec société exploitante en cours, équipe en cours, état de la fiche), sociétés (centres exploités), personnes (affectations), recherche, listes de choix. Codes traduits en libellés.
- **API** : `GET /api/v1/centres`, `/centres/{code}`, `/societes`, `/societes/{code}`, `/personnes`, `/personnes/{matricule}`, `/recherche?q=`, `/listes`.
- **MCP** `/api/mcp` : outils `chercher`, `lister_centres`, `lire_centre`, `lister_societes`, `lire_societe`, `lister_personnes`, `lire_personne`, `listes_de_choix` — mêmes fonctions.
- **`src/proxy.ts`** : `/api/v1` et `/api/mcp` ajoutés aux chemins sans cookie (contrôle par clé dans la route).
- **Écran** Administration › onglet « Accès externes » (norme UI : cartes, badges écrits, `Dialogue` pour afficher la clé une fois, bouton « Je crée un accès »), avec une carte **« Comment se brancher »** (demande du 3 décembre 2026) : adresse de base calculée depuis l'adresse du site (PC ou VPS sans réglage), adresse MCP, en-tête `Authorization: Bearer <clé>`, liste des adresses API avec ce que chacune renvoie, exemples prêts à copier (curl, Claude Code `claude mcp add …`, connecteur personnalisé Claude, Excel/Power Query), codes de réponse (200, 401, 404). Au moment de la création, les exemples sont aussi montrés **avec la clé déjà insérée**, dans la fenêtre qui l'affiche une seule fois.
- **Tests** : règles (empreinte, format de clé) ; intégration : clé absente/fausse/coupée → 401, lecture correcte.
- **Doc** : section dans `docs/EXPLOITATION.md` (brancher Claude, Claude Code, Echo).

## Laissé au constructeur
Noms exacts des champs JSON, pagination (inutile à ~100 centres), libellés de l'écran dans le ton du projet.

---

## Ajout du 3 décembre 2026 : connexion OAuth pour les assistants cloud (ChatGPT, Claude › Connecteurs, Cowork)

**Pourquoi** : ces outils appellent le MCP depuis leurs serveurs et ne savent pas coller une clé fixe ; ils attendent OAuth. Même code sur le Docker-PC et le VPS OVH.

**Décisions**
- OAuth 2.1, tel que le demande la spécification MCP : découverte (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`), enregistrement automatique du client (RFC 7591, sans identifiant à copier), code d'autorisation + PKCE S256 obligatoire, jetons d'accès 1 h, jetons de renouvellement 30 jours à usage unique (rotation).
- Adresse publique déduite de la requête (en-têtes `x-forwarded-proto` / `x-forwarded-host` posés par Caddy ou le tunnel) : aucun réglage, rien à changer au passage sur le VPS.
- Seul un **administrateur** peut autoriser (comme pour créer une clé). Page « « ChatGPT » demande à lire le référentiel » : J'autorise / Je refuse ; le nom donné par l'outil est affiché comme une déclaration, avec l'adresse de retour réelle.
- Une autorisation = une ligne `acces_externe` (type `oauth`, nom « ChatGPT · Dan »), visible dans l'onglet Accès externes avec son historique ; « Je coupe cet accès » refuse aussitôt tous ses jetons. Pas de « Je renouvelle la clé » pour ce type (l'outil renouvelle seul). Ré-autoriser le même outil par le même administrateur réutilise et réactive la ligne.
- Données lues : **tout**, comme les clés (décision du 3 décembre 2026, non remise en cause). Restriction possible plus tard par type d'accès.
- Jamais de secret en clair en base : codes, jetons et secrets clients stockés par empreinte SHA-256.
- Adresses de retour : https, ou `http://localhost` / `127.0.0.1` ; comparaison exacte avec celles enregistrées.
- Frein : 30 enregistrements de client par heure au plus, toutes adresses confondues (l'adresse d'enregistrement est publique).
- Retour après connexion : si la page d'autorisation demande de se connecter, la connexion ramène sur cette page (seules les adresses `/oauth/…` sont acceptées comme retour).

**Tables** : `client_oauth` (client enregistré), `code_oauth` (code 5 min, usage unique), `jeton_oauth` (accès / renouvellement), colonnes `type` et `client_id` sur `acces_externe`.
