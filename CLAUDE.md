# CLAUDE.md — IAMDM, référentiel du réseau Idéal Audition (projet « Afnor v2 »)

Consignes pour Claude Code. À lire avant toute modification.

## Le produit
Application MDM (référentiel maître) du réseau de centres auditifs : centres (boutiques), sociétés (Siège + franchisées), personnes, équipes (affectations), contrats de franchise, listes de choix, indicateurs. Elle sert de base au futur module qualité Afnor (audits, écarts, actions), qui se branchera sur les identifiants de ce modèle.

Utilisateurs : direction et référent réseau, **non techniques, très peu de temps**, souvent âgés. L'application doit rester **légère, flexible, évolutive**.

## Pile technique
- Next.js 16 (App Router, Server Actions, `src/proxy.ts` = garde d'accès), React 19, TypeScript strict.
- Tailwind CSS 4 : **thème centralisé dans `src/app/globals.css` (`@theme`)**. Aucune couleur codée en dur ailleurs.
- PostgreSQL 16 + Drizzle ORM (`src/lib/db/schema.ts`), migrations SQL versionnées dans `drizzle/`.
- Sessions : cookie signé (jose), mots de passe bcrypt, 4 rôles cumulatifs (`src/lib/roles.ts`) : `lecteur` (consulte) < `utilisateur` (gestes) < `referent` (export, import Excel, listes de choix, historique) < `administrateur` (comptes, connexions, sauvegarde). Côté serveur : `exigerSession('utilisateur')` etc. ; côté écran : `peut(role, minimum)`.
- Déploiement : Docker Compose sur VPS OVH (`docker-compose.yml`) : `db` (dédiée, réseau interne), `installation` (migrations + données de départ), `app`, `caddy` (HTTPS), `sauvegarde` (pg_dump nocturne).

## Commandes
```bash
npm ci
cp .env.example .env          # en local : DATABASE_URL=postgres://mdm:mdm@localhost:5432/mdm, COOKIE_SECURE=false
npm run db:migrate            # applique drizzle/*.sql
ADMIN_IDENTIFIANT=admin ADMIN_MOT_DE_PASSE='…' npm run db:seed   # listes, Siège, 91 centres du fichier, compte administrateur
npm run dev                   # http://localhost:3000
npm test                      # règles métier (sans base)
npm run test:integration      # + parcours complet des gestes sur une vraie base (mdm_test, vidée à chaque fois)
npm run lint                  # tsc --noEmit
npm run build
```
Changer le schéma : modifier `src/lib/db/schema.ts` → `npm run db:generer` → relire le SQL généré → `npm run db:migrate`. Les règles SQL spéciales (contraintes d'exclusion, déclencheurs) vont dans une migration écrite à la main (`npx drizzle-kit generate --custom --name …`).

## Architecture
```
src/lib/regles/index.ts      Règles PURES (localisation, formats, complétude, « À faire », tri, recherche) — testées
src/lib/serveur/gestes.ts    Les 5 gestes métier + corrections : 1 geste = 1 transaction + journal
src/lib/serveur/comptes.ts   Comptes : création, mot de passe, activation (jamais le mot de passe au journal ; toujours 1 administrateur actif)
src/lib/serveur/connexions.ts  Journal des connexions (table `connexion`) + frein : 5 échecs/compte ou 20/adresse IP en 15 min
src/lib/serveur/acces-externe.ts  Accès externes : clés (empreinte seule en base), historique des appels (`appel_externe`), purge
src/lib/serveur/lecture-externe.ts  Ce que les outils externes lisent (fonctions pures sur `chargerReseau`)
src/lib/serveur/porte-api.ts · porte-mcp.ts  Les deux portes : API `/api/v1/…` (JSON) et MCP `/api/mcp` (8 outils), mêmes lectures
src/lib/serveur/oauth.ts     OAuth 2.1 pour ChatGPT / Claude / Cowork : découverte (`/.well-known/…`), enregistrement, code + PKCE, jetons (empreintes seules) ; consentement `/oauth/autoriser` (administrateur)
src/lib/serveur/lecture.ts   Lectures (le réseau est petit : tout est chargé, calculé côté serveur)
src/lib/serveur/vues.ts      Mise en forme des listes (une « Ligne » par carte)
src/lib/serveur/erreurs.ts   Refus métier + traduction des erreurs PostgreSQL en phrases simples
src/lib/serveur/import-excel.ts  Mise à jour par fichier Excel (aperçu puis confirmation)
src/app/actions.ts           Server Actions : session + validation zod + appel des gestes
src/app/(app)/…              Écrans (Accueil, À faire, Centres, Sociétés, Personnes, Contrats, Administration)
src/components/ui/…          Composants imposés par la norme UI
drizzle/0001_regles.sql      Règles portées par la base (voir plus bas)
```

## Règles non négociables
1. **Le modèle de données fait foi** (`docs/MODELE.md`). Fonction ≠ rôle. L'employeur se déduit de l'affectation (centre vide = poste au Siège, employeur le Siège, jamais gérant principal). La société exploitante d'une franchise = contrat en cours.
2. **Aucune suppression** (déclencheur SQL) : on passe au statut inactif / fermé. Seule exception : l'historique des appels externes (`appel_externe`), purgé par l'administrateur, purge tracée au journal. Codes métier (`code_boutique`, `code`, `matricule`) **figés** et jamais réutilisés (séquences).
3. **La base garantit** : pas de chevauchement d'affectations (même personne, même centre), un seul gérant principal à une date, un seul contrat à une date par centre, un seul Siège. Ne jamais contourner ces contraintes ; traduire l'erreur dans `erreurs.ts`.
4. **Chaque écriture passe par un geste** de `gestes.ts`, dans une transaction, avec une ligne de `journal` (qui, quand, avant, après). Jamais d'écriture directe depuis une page.
5. **Règle 10 (décision du 2 décembre 2026)** : plus de validation manuelle. Une fiche est *Complète* si ses champs obligatoires sont remplis et qu'elle n'a aucun point bloquant (`etatFiche`). Seules les fiches complètes servent au suivi.
6. **N'invente jamais** un prix, une garantie ou une adresse de centre : données du projet uniquement, sinon « Information à compléter » (`INFO`).
7. **Sécurité des accès** : toute page ou action appelle `exigerSession` (routes `/api` : `sessionValide`), qui relit le compte en base et compare `version_session` à celle du jeton. Tout changement de mot de passe, de rôle ou d'accès augmente `version_session` (sessions ouvertes fermées). Chaque tentative de connexion est notée dans `connexion` (jamais le mot de passe) ; message d'échec toujours identique. Portes externes (`/api/v1`, `/api/mcp`) : hors session (exception dans `src/proxy.ts`), contrôlées par `verifierCle` (clé ou jeton OAuth) ; **lecture seule**, jamais de comptes, connexions, indicateurs ni journal ; la clé n'est jamais stockée ni journalisée. En-têtes (CSP, etc.) dans `next.config.ts` : n'y ajouter une source externe qu'en connaissance de cause.
8. Textes : français, phrases courtes, chaleureux, sans jargon. Boutons à la première personne (« J'ouvre un centre »).

## Norme UI (résumé — détail dans `docs/NORME-UI.md`)
- Cartes par défaut, repliables (« Voir le détail » / « Réduire », `aria-expanded`) ; 1/2/3 colonnes (mobile/tablette/ordinateur) ; 5 à 7 blocs au plus.
- En-tête de page = `PageHeader` (bandeau marine, liseré orange, logo, sur-titre, titre, phrase, recherche générale avec la touche « / »).
- Un seul bouton principal orange par écran (`PrimaryButton`, fixé en bas sur mobile) ; les autres formulaires en `discret`.
- Toute liste = `ListeInteractive` : recherche, filtres, **tri multi-critère**, bascule **Cartes / Colonnes au-delà de 6 cartes** (jamais sur mobile), barre d'outils collante.
- Vue Colonnes : le tri se fait **par les titres de colonnes** (petites flèches), placés **dans la barre d'outils collante** ; jamais de boutons « Trier par » en double. Les boutons « Trier par » ne servent qu'en vue Cartes et sur mobile.
- Page à plusieurs usages = **onglets fonctionnels** (`Onglets`, liens `?onglet=…`). Choix multiple = **cases à cocher** en cartes avec définition, groupées, « Je coche tout / Je décoche tout », compteur ; jamais une liste déroulante.
- Menus collants intelligents : `StickyHeader` se cache en descendant, revient en remontant.
- Statuts en badges **toujours écrits** (`StatusBadge`), jamais la couleur seule. Cibles ≥ 44 px, texte ≥ 16 px, WCAG AA, aucun défilement horizontal.
- Refus (fonctionnel ou technique) = fenêtre `Dialogue` à fermer ; la saisie n'est jamais perdue.
- Avant de livrer : tester en 375 px et 1440 px.

## Ce qui reste à faire (pistes)
- Module qualité Afnor (audits, certificats, écarts, actions) sur `boutique.id`, `societe.id`, `personne.id`, `affectation` datée, `kpi_boutique`.
- Écran de saisie des indicateurs (`kpi_boutique`) et des contrats terminés à corriger.
- Hébergement : nom de domaine définitif à renseigner (`DOMAINE`).
