#!/bin/bash
# Gesamtlauf Archivierung 2026-12-01 mit Fingerabdruck der aktiven Ordner vorher/nachher und Gewinnrechnung.
D=/mnt/e/DevTools/tvsmart-arbeit/speicher-2026-12-01
MAN=/mnt/f/Projekte/TV-SMARTTV/docs/nachweise/0.9.0/speicher/manifest.py
AKTIV="bau bau-aarch64 bau-0.9-aarch64 bau-0.9.1-c4 bau-0.9.1-rp64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.1-d59aef4 quelle-0.9.1-25da618 schluessel ansicht s4-proto"
fingerabdruck() { cd /opt/tvsmart && for a in $AKTIV; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | cut -d' ' -f1; }
echo "beginn $(date -u +%FT%TZ)"; df -B1 / | tail -1
F0=$(fingerabdruck); echo "fingerabdruck_aktiv_vorher $F0"
ERG=0
bash $D/archivieren.sh /opt/tvsmart quelle-0.9.0-fc7f0fc quelle-0.9.0-9c8aa56 quelle-0.9.0-d932f58 quelle-0.9.0-fd806d0 quelle-0.9.0-459ef7c \
	quelle-0.9.1-909956f quelle-0.9.1-1761d50 quelle-0.9.1-6988619 quelle-0.9.1-a2c17e0 quelle-0.9.1-a835db5 quelle-0.9.1-698507a \
	quelle-0.9.1-306dc1b quelle-0.9.1-75c839e || ERG=1
bash $D/archivieren.sh /opt/tvsmart/vollbau-0.9-s3 s3-x86-a4 || ERG=1
bash $D/archivieren.sh /opt/tvsmart/vollbau-0.9-r1 r1-arm-a r1-arm-bbbbb r1-x86-a r1-x86-bbbbb || ERG=1
bash $D/archivieren.sh /opt/tvsmart laeufe || ERG=1
echo "== Gewinnrechnung (Bloecke nur in den Kandidaten)"
cd /opt/tvsmart && python3 -I $MAN gewinn /opt/tvsmart quelle-0.9.0-fc7f0fc quelle-0.9.0-9c8aa56 quelle-0.9.0-d932f58 quelle-0.9.0-fd806d0 \
	quelle-0.9.0-459ef7c quelle-0.9.1-909956f quelle-0.9.1-1761d50 quelle-0.9.1-6988619 quelle-0.9.1-a2c17e0 quelle-0.9.1-a835db5 \
	quelle-0.9.1-698507a quelle-0.9.1-306dc1b quelle-0.9.1-75c839e vollbau-0.9-s3/s3-x86-a4 vollbau-0.9-r1/r1-arm-a \
	vollbau-0.9-r1/r1-arm-bbbbb vollbau-0.9-r1/r1-x86-a vollbau-0.9-r1/r1-x86-bbbbb $(cd /opt/tvsmart && ls -d laeufe/*)
F1=$(fingerabdruck); echo "fingerabdruck_aktiv_nachher $F1"
[ "$F0" = "$F1" ] && echo "aktive Ordner unveraendert" || { echo "AKTIVE ORDNER VERAENDERT"; ERG=1; }
(cd /mnt/f/Projekte/TV-SMARTTV-archiv/speicher-2026-12-01 && sha256sum -c --quiet *.tar.xz.sha256 && echo "archive_sha256_ok")
df -B1 / | tail -1
echo "ende $(date -u +%FT%TZ) ERG=$ERG"
