#!/bin/bash
# Nur lesend: Nachpruefung nach der VHDX-Kompaktierung 2026-12-01.
D=/mnt/e/DevTools/tvsmart-arbeit/speicher-2026-12-01
bash $D/kompakt-zustand.sh nachher
echo "== Vergleich mit vorher"
V=$(grep -A1 '== Fingerabdruck' $D/kompakt-zustand-vorher.txt | tail -1)
N=$(grep -A1 '== Fingerabdruck' $D/kompakt-zustand-nachher.txt 2>/dev/null | tail -1)
echo "fingerabdruck vorher $V"
echo "== Archive auf F: (sha256sum -c ueber alle 19)"
(cd /mnt/f/Projekte/TV-SMARTTV-archiv/speicher-2026-12-01 && cat *.tar.xz.sha256 | sha256sum -c) && echo "archive_sha256_ok" || echo "ARCHIVPRUEFUNG FEHLGESCHLAGEN"
echo "ende $(date -u +%FT%TZ)"
