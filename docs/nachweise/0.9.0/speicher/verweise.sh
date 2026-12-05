#!/bin/sh
# Verweisen aktive Ordner auf Kandidaten? (nur lesend)
cd /opt/tvsmart
MUSTER='/opt/tvsmart/vollbau-0.8|/opt/tvsmart/bau-1|/opt/tvsmart/bau-2'
for a in bau bau-aarch64 bau-0.9-aarch64 buildroot-2026.02.3 dl quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd; do
  n=$(grep -rlE "$MUSTER" "$a" 2>/dev/null | wc -l)
  echo "$a: $n Dateien mit Verweis"
  grep -rlE "$MUSTER" "$a" 2>/dev/null | head -5
done
echo "--- Symlinks aktiver Ordner auf Kandidaten"
find bau bau-aarch64 bau-0.9-aarch64 buildroot-2026.02.3 dl -xdev -type l -printf '%l\n' 2>/dev/null | grep -cE "$MUSTER"
echo "--- Projekt (Git-Stand, nur Werkzeuge und os)"
grep -rlE "$MUSTER" /mnt/f/Projekte/TV-SMARTTV/werkzeuge /mnt/f/Projekte/TV-SMARTTV/os /mnt/f/Projekte/TV-SMARTTV/package.json 2>/dev/null
