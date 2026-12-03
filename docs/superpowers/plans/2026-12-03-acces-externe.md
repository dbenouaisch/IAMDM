# Accès externes en lecture (API + MCP) — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permettre à des outils externes de lire le référentiel (API JSON `/api/v1` et MCP `/api/mcp`), avec des accès par clé gérés dans Administration, un historique des appels et sa purge.

**Architecture:** Deux tables (`acces_externe`, `appel_externe`). Un module de clés (`acces-externe.ts`) et un module de lectures (`lecture-externe.ts`, bâti sur `chargerReseau()`) servent les deux portes. L'écran est un 4ᵉ onglet de `/admin`, réservé à l'administrateur.

**Tech Stack:** Next.js 16 (route handlers), Drizzle + PostgreSQL 16, zod 4, vitest, `@modelcontextprotocol/sdk` (seule dépendance ajoutée).

**Spec:** `docs/superpowers/specs/2026-12-03-acces-externe-design.md` — à lire avec `CLAUDE.md` (règles non négociables, norme UI).

## Global Constraints

- Lecture seule : aucune route externe n'écrit dans une table du référentiel.
- Jamais exposés : `utilisateur`, `connexion`, `kpi_boutique`, `journal`, `acces_externe`, `appel_externe`. Tout le reste des centres, sociétés, personnes, affectations, contrats, listes de choix est lisible (« tout », décision du 3 déc. 2026).
- La clé n'est jamais stockée, journalisée ni écrite dans `appel_externe` : seulement son empreinte SHA-256 (hex) et son préfixe (8 premiers caractères).
- Format de clé : `mdm_` + 32 octets aléatoires en base64url. En-tête client : `Authorization: Bearer <clé>`.
- Créer / couper / réactiver un accès et purger = gestes : transaction + `journaliser(...)`, rôle `administrateur`.
- `acces_externe` : jamais supprimée (ajoutée aux déclencheurs `_sans_suppression` et `_horodatage`). `appel_externe` : supprimable (purge), comme `connexion`.
- Purge : n entier de 1 à 3650, défaut 60 ; n non mémorisé.
- Textes en français, phrases courtes, boutons à la première personne ; composants de `src/components/ui` ; aucune couleur en dur ; tester en 375 px et 1440 px.
- Modules chargés par vitest : pas d'`import 'server-only'` (comme `connexions.ts`).
- Chaque tâche se termine par `npm run lint` et `npm test` verts, puis un commit.

## Review Focus

1. En-tête `Authorization` absent, vide, sans `Bearer`, ou clé d'un accès coupé → 401 avec le même corps `{ "erreur": "Clé absente ou refusée." }`, et une ligne `appel_externe` (`reussi=false`). — test tâche 2.
2. Code de centre / matricule non numérique ou inconnu (`/centres/abc`, `/personnes/999999`) → 404 JSON, jamais 500. — test tâche 4.
3. Appel MCP d'un outil inconnu ou avec un argument manquant → erreur MCP propre (pas d'exception non rattrapée), ligne `appel_externe` avec `reussi=false`. — test tâche 5.
4. Purge avec n = 0, négatif, décimal, vide ou > 3650 → refus avec phrase simple, rien d'effacé. — test tâche 6.
5. Échec d'écriture dans `appel_externe` (base lente) → la lecture répond quand même ; l'erreur est seulement consignée (`console.error`). — test tâche 2.

---

### Task 1: Tables `acces_externe` et `appel_externe`

**Files:**
- Modify: `src/lib/db/schema.ts` (après `connexion`)
- Create: `drizzle/0006_*.sql` (généré), `drizzle/0007_acces_externe_regles.sql` (custom)
- Modify: `src/lib/serveur/tables-export.ts`
- Test: `test/gestes.test.ts` (la migration tourne dans `beforeAll`)

**Interfaces:**
- Produces: `S.accesExterne` { `id` serial, `nom` text notNull unique, `empreinte` varchar(64) notNull unique, `prefixe` varchar(12) notNull, `actif` boolean défaut true, `derniereUtilisation` timestamptz nul, `...trace` } ; `S.appelExterne` { `id` bigserial, `idAcces` integer nul → `acces_externe.id`, `porte` varchar(8) (`'api'`|`'mcp'`), `cible` text, `reussi` boolean, `statut` integer, `ip` varchar(64) nul, `le` timestamptz défaut now } avec index sur `le` et sur (`idAcces`, `le`).

- [ ] **Step 1:** Ajouter les deux tables au schéma, puis `npm run db:generer` ; relire le SQL généré.
- [ ] **Step 2:** `npx drizzle-kit generate --custom --name acces_externe_regles` : créer les déclencheurs `acces_externe_sans_suppression` (`mdm_interdire_suppression`) et `acces_externe_horodatage` (`mdm_horodater`), sur le modèle de `drizzle/0001_regles.sql`. Rien sur `appel_externe`.
- [ ] **Step 3:** Dans `tables-export.ts`, ajouter `'accesExterne' | 'appelExterne'` à `CleTable` et deux entrées `admin: true`, groupe `tracabilite` : onglet « Accès externes » (`retirer: ['empreinte']`) et onglet « Appels externes ».
- [ ] **Step 4:** Test d'intégration `it('interdit de supprimer un accès externe, autorise la purge des appels')` : `DELETE FROM acces_externe` rejette ; `DELETE FROM appel_externe` passe.
- [ ] **Step 5:** `npm run lint && npm test && npm run test:integration` → verts. Commit.

### Task 2: Clés et historique (`acces-externe.ts`)

**Files:**
- Create: `src/lib/serveur/acces-externe.ts`
- Test: `test/acces-externe.test.ts` (parties pures sans base ; reste en intégration, même squelette que `test/gestes.test.ts`)

**Interfaces:**
- Consumes: `S.accesExterne`, `S.appelExterne`, `journaliser` (`gestes.ts`), `Refus` (`erreurs.ts`).
- Produces:
  - `genererCle(): string` ; `empreinteDe(cle: string): string` ; `lireBearer(entete: string | null): string | null`
  - `creerAcces(auteur: string, nom: string): Promise<{ id: number; nom: string; cle: string }>` — nom 2 à 60 caractères, unique (sinon `Refus` « Ce nom est déjà pris. »)
  - `changerEtatAcces(auteur: string, id: number, actif: boolean): Promise<void>`
  - `verifierCle(req: Request): Promise<{ id: number; nom: string } | null>` — met `derniereUtilisation` à jour seulement si elle a plus d'une minute
  - `noterAppel(a: { idAcces: number | null; porte: 'api' | 'mcp'; cible: string; statut: number; ip: string | null }): Promise<void>` — `reussi = statut < 400` ; ne lève jamais (try/catch + `console.error`)
  - `listerAcces()`, `derniersAppels(n = 50, idAcces?: number)`, `compterAppelsAvant(jours: number): Promise<number>`, `purgerAppels(auteur: string, jours: number): Promise<number>`
  - `ipDe(req: Request): string | null` — même règle que la lecture d'adresse IP de `seConnecter` dans `src/app/actions.ts` (la factoriser si elle y est en ligne)

- [ ] **Step 1: Tests purs (échouent)**

```ts
it('clé : format, empreinte stable, Bearer', () => {
  const c = A.genererCle();
  expect(c).toMatch(/^mdm_[A-Za-z0-9_-]{43}$/);
  expect(A.empreinteDe(c)).toMatch(/^[0-9a-f]{64}$/);
  expect(A.empreinteDe(c)).toBe(A.empreinteDe(c));
  expect(A.lireBearer('Bearer ' + c)).toBe(c);
  for (const e of [null, '', 'Bearer', 'Bearer  ', 'Basic abc', c]) expect(A.lireBearer(e)).toBeNull();
});
```

- [ ] **Step 2: Tests d'intégration (échouent)** — `crée un accès : clé rendue une fois, empreinte en base, journal sans la clé` (chercher la clé dans `journal.apres::text` → absente) ; `clé juste → accès ; clé fausse, absente ou accès coupé → null` ; `réactivé → de nouveau accepté` ; `noterAppel ne lève pas si l'insertion échoue` (idAcces inexistant) ; `purgerAppels(auteur, 60)` efface les lignes de plus de 60 jours, garde les autres, écrit une ligne `journal` (`geste = 'purger_appels'`, `apres = { jours: 60, effaces: n }`) ; `purgerAppels` refuse 0, -1, 1.5, 3651 (`Refus`).
- [ ] **Step 3:** Implémenter. Empreinte : `createHash('sha256')` de `node:crypto` ; clé : `randomBytes(32).toString('base64url')`. Journal des gestes : table `'acces_externe'`, id = nom, gestes `creer_acces`, `couper_acces`, `reactiver_acces`, avec `{ nom, prefixe, actif }` seulement.
- [ ] **Step 4:** Tests verts. Commit.

### Task 3: Lectures communes (`lecture-externe.ts`)

**Files:**
- Create: `src/lib/serveur/lecture-externe.ts`
- Test: `test/lecture-externe.test.ts` (fonctions pures sur un `Reseau` construit à la main)

**Interfaces:**
- Consumes: `chargerReseau()`, type `Reseau` (`lecture.ts`), `correspond` (`regles`).
- Produces (toutes prennent `r: Reseau` en premier argument, pour être testables sans base) :
  - `centres(r, f?: { statut?: string; ville?: string; societe?: number }): CentreResume[]`
  - `centre(r, code: number): CentreDetail | null` — fiche complète + `societeExploitante` (contrat en cours, sinon `null`) + `equipe` (affectations en cours : matricule, nom, prénom, fonction, rôle, gérant principal, depuis) + `etat` (`r.etatCentre`)
  - `societes(r): SocieteResume[]` ; `societe(r, code: number): SocieteDetail | null` (centres exploités en cours)
  - `personnes(r, f?: { statut?: string; fonction?: string }): PersonneResume[]` ; `personne(r, matricule: number): PersonneDetail | null` (toutes ses affectations, en cours et passées)
  - `recherche(r, q: string)` — même logique que `src/app/api/recherche/route.ts`, sans le champ `lien` ; moins de 2 caractères → `[]`
  - `listes(r): Record<string, { code: string; libelle: string; actif: boolean }[]>`
  - Règle commune : chaque code est rendu avec son libellé (`statut: 'actif'`, `statutLibelle: 'Actif'`) ; identifiants métier (`codeBoutique`, `code`, `matricule`) toujours présents ; colonnes `modifiePar` retirées.

- [ ] **Step 1: Tests (échouent)** — sur un réseau de 2 sociétés, 2 centres (dont 1 fermé), 2 personnes : `centre()` donne la société du contrat en cours et pas celle du contrat terminé ; `equipe` exclut une affectation terminée ; `centre(r, 999)` → `null` ; `centres(r, { statut: 'actif' })` exclut le fermé ; `personne()` liste ses affectations passées ; `recherche(r, 'c')` → `[]` ; aucun objet rendu ne contient `modifiePar`.
- [ ] **Step 2:** Implémenter ; modifier `src/app/api/recherche/route.ts` pour réutiliser le filtre commun s'il se factorise sans changer sa réponse.
- [ ] **Step 3:** Tests verts. Commit.

### Task 4: API `/api/v1`

**Files:**
- Create: `src/lib/serveur/porte-api.ts`, `src/app/api/v1/[...chemin]/route.ts`
- Modify: `src/proxy.ts` (ajouter `'/api/v1'` et `'/api/mcp'` à `LIBRES`)
- Test: `test/porte-api.test.ts` (intégration)

**Interfaces:**
- Consumes: `verifierCle`, `noterAppel`, `ipDe` (tâche 2) ; lectures (tâche 3).
- Produces: `repondreApi(req: Request, chemin: string[]): Promise<Response>` — route unique : `centres`, `centres/{code}`, `societes`, `societes/{code}`, `personnes`, `personnes/{matricule}`, `recherche?q=`, `listes`. Filtres de liste en paramètres d'adresse (`?statut=&ville=&societe=`, `?statut=&fonction=`). Réponses : `200 { donnees: … }`, `401 { erreur: 'Clé absente ou refusée.' }`, `404 { erreur: 'Introuvable.' }`. `Cache-Control: no-store`. Chaque appel finit par `noterAppel({ porte: 'api', cible: '/' + chemin.join('/') … })`. `ROUTES_API: { chemin: string; renvoie: string }[]` exporté (sert à la carte « Comment se brancher », tâche 6).

- [ ] **Step 1: Tests (échouent)** — appeler `repondreApi(new Request('http://x/api/v1/centres', { headers }), ['centres'])` : sans clé → 401 + ligne `appel_externe` `reussi=false`, `id_acces` nul ; clé juste → 200, `donnees` tableau ; `['centres','abc']` et `['centres','999999']` → 404 ; `['inconnu']` → 404 ; `['personnes','1']` contient `email` ; après un 200, `acces_externe.derniere_utilisation` non nulle.
- [ ] **Step 2:** Implémenter `porte-api.ts` ; `route.ts` = `export const dynamic = 'force-dynamic'` + `GET` qui délègue. Mettre à jour `proxy.ts`.
- [ ] **Step 3:** Tests verts. Vérifier à la main : `curl -i localhost:3000/api/v1/centres` → 401 JSON (et non la redirection vers `/connexion`). Commit.

### Task 5: MCP `/api/mcp`

**Files:**
- Modify: `package.json` (`npm i @modelcontextprotocol/sdk`)
- Create: `src/lib/serveur/porte-mcp.ts`, `src/app/api/mcp/route.ts`
- Test: `test/porte-mcp.test.ts` (intégration)

**Interfaces:**
- Consumes: tâches 2 et 3.
- Produces: `repondreMcp(req: Request): Promise<Response>` ; `OUTILS_MCP: { nom: string; description: string }[]` exporté. Outils (arguments validés par zod) : `chercher { q }`, `lister_centres { statut?, ville?, societe? }`, `lire_centre { code }`, `lister_societes {}`, `lire_societe { code }`, `lister_personnes { statut?, fonction? }`, `lire_personne { matricule }`, `listes_de_choix {}`. Résultat : un bloc `text` contenant le JSON ; fiche introuvable → `isError: true`, texte « Introuvable. ».

- [ ] **Step 1: Tests (échouent)** — POST JSON-RPC sur `repondreMcp` : sans clé → 401 ; `initialize` → 200 avec `serverInfo.name = 'referentiel-ideal-audition'` ; `tools/list` → les 8 noms ; `tools/call lire_centre { code: <existant> }` → JSON avec `societeExploitante` ; `tools/call lire_centre {}` et outil `inconnu` → erreur MCP, pas d'exception ; chaque `tools/call` écrit une ligne `appel_externe` (`porte='mcp'`, `cible` = nom de l'outil).
- [ ] **Step 2:** Implémenter avec `McpServer` + le transport HTTP « web standard » du SDK (`Request` → `Response`), en mode **sans session** (`sessionIdGenerator: undefined`) et réponse JSON ; un serveur neuf par requête. Vérifier le nom exact de l'export dans la version installée ; s'il n'existe pas, adapter avec le transport Streamable HTTP Node. `route.ts` : `POST` délègue ; `GET` et `DELETE` → 405.
- [ ] **Step 3:** Tests verts. Vérifier à la main avec `npx @modelcontextprotocol/inspector` sur `http://localhost:3000/api/mcp`. Commit.

### Task 6: Onglet « Accès externes » dans Administration

**Files:**
- Modify: `src/app/actions.ts`, `src/app/(app)/admin/page.tsx`
- Create: `src/components/formulaires/AccesExternes.tsx`
- Test: `test/acces-externe.test.ts` (validation de la purge), vérification navigateur

**Interfaces:**
- Consumes: tâche 2 ; `ROUTES_API` (tâche 4) ; `OUTILS_MCP` (tâche 5) ; `executer`, `lire`, `Resultat` de `actions.ts` ; `Dialogue`, `StatusBadge`, `PrimaryButton`, `CollapsibleCard`.
- Produces (Server Actions, toutes `exigerSession('administrateur')`) : `creerAccesExterne(_, fd): Promise<Resultat & { cle?: string }>` ; `changerEtatAccesExterne(_, fd)` ; `compterPurgeAppels(jours: number): Promise<number>` ; `purgerAppelsExternes(_, fd)`.

- [ ] **Step 1:** Dans `page.tsx`, ajouter à `ONGLETS` l'entrée `{ id: 'externes', libelle: 'Accès externes', admin: true, … }` et charger `listerAcces()`, `derniersAppels(50)` ; adresse de base = protocole + hôte lus dans les en-têtes de la requête (`x-forwarded-proto`, `host`).
- [ ] **Step 2:** `AccesExternes.tsx`, quatre blocs :
  1. **Les accès** — une ligne par accès : nom, préfixe de clé suivi de « … », `StatusBadge` « Actif » / « Coupé », dernière utilisation (« Jamais utilisé » sinon), bouton discret « Je coupe cet accès » / « Je réactive cet accès ». Bouton principal « Je crée un accès » (champ nom).
  2. **Fenêtre de création** (`Dialogue`) — « Copiez cette clé maintenant : elle ne sera plus jamais affichée. », la clé, et les exemples du bloc 3 avec la clé insérée ; bouton « J'ai copié la clé ».
  3. **Comment se brancher** (`CollapsibleCard`) — adresse API, adresse MCP, en-tête, table de `ROUTES_API`, liste de `OUTILS_MCP`, exemples à copier (curl ; `claude mcp add --transport http referentiel <adresse>/api/mcp --header "Authorization: Bearer <clé>"` ; connecteur personnalisé Claude ; Excel › Données › À partir du web avec l'en-tête), réponses 200 / 401 / 404.
  4. **Historique des appels** — 50 derniers : date, accès (« Clé inconnue » si nul), porte, cible, `StatusBadge` « Réussi » / « Refusé » + statut, adresse IP ; filtre par accès. Dessous, formulaire discret « Je vide l'historique de plus de [60] jours » → `compterPurgeAppels` → `Dialogue` « N appels de plus de n jours seront effacés. Cette action est définitive. » (ou « Aucun appel de plus de n jours. ») → `purgerAppelsExternes`.
- [ ] **Step 3:** Test : `purgerAppelsExternes` avec `jours` = '', '0', '-3', '1.5', '3651' → `{ ok: false, refus: 'Indiquez un nombre de jours entre 1 et 3650.' }`, aucune ligne effacée.
- [ ] **Step 4:** Vérifier dans le navigateur, en 375 px et 1440 px : créer un accès, copier l'exemple curl, l'exécuter → 200 ; l'appel apparaît dans l'historique ; couper l'accès → 401 et ligne « Refusé » ; purge. Un compte `referent` ne voit pas l'onglet. Commit.

### Task 7: Documentation

**Files:**
- Modify: `docs/EXPLOITATION.md`, `docs/MODELE.md`, `CLAUDE.md`, `README.md`

- [ ] **Step 1:** `EXPLOITATION.md` : section « Brancher un outil externe » (créer l'accès, où coller la clé pour Claude, Claude Code, Echo ; couper un accès ; purge). `MODELE.md` : les deux tables. `CLAUDE.md` : lignes d'architecture (`acces-externe.ts`, `lecture-externe.ts`, portes), règle 7 complétée (« routes externes : `verifierCle` »), exception de suppression pour `appel_externe`. `README.md` : une ligne.
- [ ] **Step 2:** `npm run lint && npm test && npm run test:integration && npm run build` → verts. Commit.
