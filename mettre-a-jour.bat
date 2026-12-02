@echo off
rem Mise a jour du referentiel sur ce PC : recupere la derniere version sur GitHub,
rem puis reconstruit et relance l'application avec Docker. Double-cliquer pour lancer.
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title Mise à jour du référentiel

echo.
echo === 1/3  Récupération de la dernière version sur GitHub ===
git pull --ff-only
if errorlevel 1 (
  echo.
  echo ÉCHEC : la récupération du code n'a pas abouti.
  echo Vérifiez la connexion Internet, ou qu'aucun fichier n'a été modifié à la main dans ce dossier.
  goto fin
)

echo.
echo === 2/3  Construction et redémarrage de l'application (2 à 5 minutes) ===
docker compose up -d --build
if errorlevel 1 (
  echo.
  echo ÉCHEC : Docker n'a pas pu reconstruire l'application.
  echo L'ancienne version continue de tourner. Vérifiez que Docker Desktop est démarré.
  goto fin
)

echo.
echo === 3/3  État des services ===
docker compose ps -a
echo.
echo Terminé. Version en ligne :
git log --oneline -1

:fin
echo.
pause
