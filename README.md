# IAMDM — Référentiel du réseau Idéal Audition

La source unique et fiable des centres, sociétés et personnes du réseau. Consultez, corrigez, vérifiez.

- **Accueil** : ce qui demande votre attention, le réseau en France et le zoom Île-de-France.
- **À faire** : une seule liste, triée par importance (contrat, gérant, employeur, informations manquantes).
- **Centres, Sociétés, Personnes, Contrats** : cartes repliables, recherche, tri multi-critère, affichage en colonnes au-delà de 6 cartes.
- **Fiche d'un centre** : tout se fait depuis un seul endroit, avec des gestes simples :
  *Je change d'exploitant · J'ajoute quelqu'un à l'équipe · Quelqu'un quitte l'équipe · Je corrige une information · Je ferme le centre* (et *J'ouvre un centre* depuis la liste).
  L'application fait le reste : contrats, employeurs, dates, historique.
- **Administration** : le référent fait l'export et la mise à jour Excel, les listes de choix, l'historique ; l'administrateur gère en plus les comptes, les connexions et la sauvegarde.
- **Accès externes** (administrateur) : d'autres outils lisent le référentiel, sans le modifier, par une API (`/api/v1`) ou par MCP (`/api/mcp`) ; une clé par outil, créée et coupée dans l'Administration.
- **4 rôles** : Lecteur (consulte), Utilisateur (fait les gestes), Référent (soigne les données), Administrateur (tous les pouvoirs).

## Démarrer
- Développement : voir `CLAUDE.md` (commandes) — Node 22, PostgreSQL 16.
- Mise en production sur VPS OVH : `docs/DEPLOIEMENT-OVH.md`.
- Exploitation (sauvegardes, restauration, comptes) : `docs/EXPLOITATION.md`.
- Modèle de données et règles : `docs/MODELE.md`. Norme UI : `docs/NORME-UI.md`.

## Données
Au premier démarrage, les 91 centres du fichier `data/liste-centres.xlsx` sont importés avec leur numéro, adresse, téléphone, e-mail et fiche web. Le mode d'exploitation, la société exploitante et les équipes ne sont pas dans ce fichier : ils apparaissent dans « À faire ». L'adresse du Siège reste à saisir. Aucune donnée d'exemple n'est enregistrée.
