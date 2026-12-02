# Norme UI (v3, 2 décembre 2026) — mise en œuvre

Texte de référence : document `claude/norme-ui-client.md` du projet claude.ai « Afnor v2 ». Couleurs : `claude/charte-couleurs.md`.

| Exigence de la norme | Composant / fichier |
|---|---|
| Thème centralisé (orange #FF6701, marine #30395C, Raleway / Open Sans, coins 7 px, statuts) | `src/app/globals.css` (`@theme`) |
| En-tête de page : titre + phrase d'usage (+ recherche générale « / ») | `PageHeader`, `RechercheGlobale` |
| Bandeau d'indicateurs (1 à 3) | `KpiCard` dans `.grille` |
| Cartes par défaut, repliables « Voir le détail / Réduire » (`aria-expanded`) | `Card`, `CollapsibleCard`, `Champs` |
| Recherche sur chaque liste (accents ignorés, tous les mots) | `ListeInteractive` (+ `correspond`) |
| Tri multi-critère ▲ → ▼ → retiré, rang affiché, « Effacer le tri », vides en fin | `ListeInteractive` (+ `trier`, `basculerCritere`) |
| Vue Colonnes : **le tri se fait uniquement par les titres de colonnes** (flèche ↕ discrète, ▲/▼ + rang quand actif). Pas de boutons « Trier par » en double. La ligne de titres est **dans la barre d'outils collante** (reste visible au défilement), alignée sur les lignes par une grille partagée. Vue Cartes et mobile : boutons « Trier par » (pas de titres de colonnes) | `ListeInteractive` (`grilleCols`) |
| Bascule Cartes / Colonnes au-delà de 6 cartes, jamais sous 640 px, choix mémorisé | `ListeInteractive` (vue « Colonnes » = grille accessible : `role="table"`, `columnheader`, `aria-sort`) |
| Menus collants intelligents (caché en descendant, retour en remontant, ombre) | `StickyHeader` + classes `.entete-collante`, `.outils-collants`, `.panneau-collant` |
| Un seul bouton principal par écran, fixé en bas sur mobile | `PrimaryButton` (`fixeMobile`), `Formulaire` (`discret` pour les autres) |
| Statuts écrits en toutes lettres, jamais la couleur seule | `StatusBadge` |
| Information manquante → « Information à compléter » | `Champs`, constante `INFO` |
| Refus affiché dans une fenêtre à fermer, saisie conservée | `Dialogue`, `Formulaire` |
| Cibles ≥ 44 px, texte ≥ 16 px, WCAG AA, aucun défilement horizontal, animations réduites respectées | classes de `globals.css` ; vérifié en 375 px et 1440 px |

## Checklist avant livraison
- [ ] Message business visible immédiatement (en-tête + 1 à 3 indicateurs)
- [ ] 7 blocs au plus au chargement
- [ ] Cartes longues repliables
- [ ] Recherche et tri multi-critère sur chaque liste
- [ ] Vue Colonnes : tri par les titres de colonnes collants, sans boutons « Trier par »
- [ ] Bascule Cartes / Colonnes au-delà de 6 cartes, absente sur mobile
- [ ] En-tête et barre d'outils collants
- [ ] Testé en 375 px et 1440 px, sans défilement horizontal
- [ ] Aucun prix, garantie ou adresse inventé
- [ ] Textes courts, simples, rassurants, boutons à la première personne

## Onglets fonctionnels et choix multiples
- Une page qui mélange plusieurs usages (ex. Administration) se découpe en **onglets fonctionnels** (`Onglets`) : un onglet = un moment de l'histoire de l'utilisateur (« Au quotidien », « De temps en temps », « En cas de doute »). Ce sont de vrais liens (`?onglet=…`, `aria-current="page"`) : partageables, sans JavaScript, barre collante, 3 ou 4 onglets au plus, jamais de défilement horizontal.
- Choisir plusieurs éléments = **cases à cocher**, jamais une liste déroulante. Chaque case est une carte cliquable (`<label>`) avec son nom, sa définition en une phrase et un repère chiffré ; cartes regroupées par famille dans un `fieldset`/`legend` avec une case de groupe à trois états (`indeterminate`). Toujours : « Je coche tout » / « Je décoche tout », un compteur annoncé (`aria-live`), un bouton qui dit ce qu'il va faire (« J'exporte 3 tables en Excel ») et qui reste inactif, avec une explication, tant que rien n'est coché.
