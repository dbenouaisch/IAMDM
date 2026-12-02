# Déploiement sur un VPS OVH (Docker)

## Ce qu'il faut
- Un VPS OVH (2 vCPU, 4 Go de RAM, 40 Go suffisent largement), Ubuntu 24.04 ou Debian 12.
- Un nom de domaine (ex. `referentiel.ideal-audition.fr`) dont l'enregistrement **A** pointe vers l'adresse IP du VPS.
- Les ports 80 et 443 ouverts (pare-feu OVH et pare-feu du serveur).

## 1. Préparer le serveur (une fois)
```bash
ssh ubuntu@IP_DU_VPS
sudo apt update && sudo apt -y upgrade
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker
sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw --force enable
```

## 2. Installer l'application
```bash
git clone <dépôt> IAMDM && cd IAMDM      # ou : copier le dossier avec scp
cp .env.example .env
nano .env    # DOMAINE, EMAIL_ACME, POSTGRES_PASSWORD, SESSION_SECRET, ADMIN_MOT_DE_PASSE
```
Générer les secrets : `openssl rand -base64 32` (mot de passe de base) et `openssl rand -base64 48` (SESSION_SECRET).

Le fichier des centres de départ est `data/liste-centres.xlsx`.

```bash
mkdir -p sauvegardes
docker compose up -d --build
docker compose logs -f installation    # « Migrations appliquées. » puis « Installation terminée : 91 centres… »
```
Ouvrir `https://DOMAINE` : le certificat HTTPS est obtenu automatiquement par Caddy (quelques secondes au premier accès).
Se connecter avec `ADMIN_IDENTIFIANT` / `ADMIN_MOT_DE_PASSE`, puis **retirer `ADMIN_MOT_DE_PASSE` du fichier `.env`**.

## 3. Mettre à jour
```bash
cd IAMDM && git pull
docker compose up -d --build          # le service « installation » rejoue les migrations (sans effet si déjà faites)
docker image prune -f
```

## Ce qui tourne
| Service | Rôle | Exposé |
|---|---|---|
| `db` | PostgreSQL 16, données dans le volume `donnees_db` | Non (réseau interne isolé) |
| `installation` | Migrations SQL + données de départ, puis s'arrête | Non |
| `app` | Application Next.js (port 3000 interne), sonde `/api/sante` | Non (via Caddy) |
| `caddy` | HTTPS automatique, en-têtes de sécurité | 80, 443 |
| `sauvegarde` | `pg_dump` chaque nuit à 2 h 30, gardé 14 jours dans `./sauvegardes` | Non |

Voir `docs/EXPLOITATION.md` pour la sauvegarde, la restauration et les comptes.
