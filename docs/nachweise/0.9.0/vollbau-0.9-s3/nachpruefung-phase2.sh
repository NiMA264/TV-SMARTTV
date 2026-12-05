#!/bin/sh
# Phase 2 Schritt 5 (2026-11-29, nur lesend): gleiche Nachpruefung wie nach der Kompaktierung vom 2026-11-28, dazu
# die verbliebenen s3-Bauten gegen ihre eigenen Pruefsummen.
sh /mnt/f/Projekte/TV-SMARTTV/docs/nachweise/0.9.0/speicher/archiv-vollbau-0.9/nachpruefung.sh
echo "--- s3-Bauten"
ls -1 /opt/tvsmart/vollbau-0.9-s3
for d in s3-arm-a3 s3-arm-b3 s3-x86-a s3-x86-b; do
	f=$(ls /opt/tvsmart/quelle-0.9.0-*/docs/nachweise/0.9.0/os/bau*/$d-*.sha256 | head -n 1)
	(cd /opt/tvsmart/vollbau-0.9-s3/$d/images && sha256sum -c --quiet "$f" 2>/dev/null); echo "$d bilder_exit $? ($f)"
done
