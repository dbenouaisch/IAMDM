#!/bin/sh
# Sauvegarde quotidienne de la base (format compressé pg_dump), conservée $JOURS jours.
# Restaurer : voir docs/EXPLOITATION.md
set -eu
echo "Sauvegarde programmée chaque jour à ${HEURE}, conservée ${JOURS} jours."
while true; do
  maintenant=$(date +%s)
  cible=$(date -d "$(date +%Y-%m-%d) ${HEURE}" +%s 2>/dev/null || date -D "%Y-%m-%d %H:%M" -d "$(date +%Y-%m-%d) ${HEURE}" +%s)
  [ "$cible" -le "$maintenant" ] && cible=$((cible + 86400))
  sleep $((cible - maintenant))
  fichier="/sauvegardes/mdm-$(date +%Y-%m-%d_%H%M).dump"
  if pg_dump -Fc -f "$fichier.tmp"; then mv "$fichier.tmp" "$fichier"; echo "OK $fichier"; else echo "ÉCHEC de la sauvegarde" >&2; rm -f "$fichier.tmp"; fi
  find /sauvegardes -name 'mdm-*.dump' -mtime +"$JOURS" -delete
done
