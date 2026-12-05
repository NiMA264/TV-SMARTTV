#!/bin/sh
# Phase A Schritt 8 (2026-11-29): aktive Bauordner und gemeinsame Download-Caches unveraendert; aktive Umgebung
# funktioniert ohne die vier Ordner (nur in eigenem Mount-Namensraum verdeckt, nichts geloescht). Aufruf: vorher|nachher
set -u
AUS=/mnt/e/DevTools/tvsmart-arbeit/archiv-s3
B=/opt/tvsmart/vollbau-0.9-s3
echo "== $1 $(date -u +%FT%TZ)"
echo "== Gegenstuecke der 217 Inoden mit Links ausserhalb der vier"
xargs -d '\n' sha256sum < "$AUS/hl-aussen.txt" | awk '{print $1}' | LC_ALL=C sort | sha256sum | sed 's/^/summe_hl_aussen /'
echo "== dl (Download-Cache): Inhalt"
(cd /opt/tvsmart/dl && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum) | sha256sum | sed 's/^/summe_dl /'
echo "== Fingerabdruck aktiver Ordner (Liste wie nachpruefung.sh) plus Exporte und s3-x86-a4/b4"
cd /opt/tvsmart && for a in bau bau-aarch64 bau-0.9-aarch64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.0-fc7f0fc schluessel ansicht s4-proto vollbau-0.8; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | sed 's/^/fingerabdruck_alt /'
cd /opt/tvsmart && for a in quelle-0.9.0-d932f58 quelle-0.9.0-9c8aa56 quelle-0.9.0-fd806d0 vollbau-0.9-s3/s3-x86-a4 vollbau-0.9-s3/s3-x86-b4; do find "$a" -xdev -printf '%p %y %m %s %T@\n'; done | sort | sha256sum | sed 's/^/fingerabdruck_neu /'
[ "$1" = nachher ] || exit 0
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unshare -m sh -c '
  mount --make-rprivate /
  for n in s3-x86-a s3-x86-b s3-arm-a3 s3-arm-b3; do mount -t tmpfs -o size=1m,ro leer /opt/tvsmart/vollbau-0.9-s3/$n; done
  echo "verdeckt: $(for n in s3-x86-a s3-x86-b s3-arm-a3 s3-arm-b3; do ls -A /opt/tvsmart/vollbau-0.9-s3/$n | wc -l; done | tr "\n" " ")Eintraege sichtbar"
  for O in /opt/tvsmart/bau /opt/tvsmart/bau-0.9-aarch64 /opt/tvsmart/vollbau-0.9-s3/s3-x86-a4; do
    echo "== make -n in $O"
    make -n -C "$O" > /tmp/tvs-make-n.txt 2>&1; rc=$?
    echo "rc=$rc zeilen=$(wc -l < /tmp/tvs-make-n.txt) verweise_auf_die_vier=$(grep -cE "vollbau-0.9-s3/(s3-x86-a|s3-x86-b|s3-arm-a3|s3-arm-b3)/" /tmp/tvs-make-n.txt)"
  done
  echo "toolchains: $(/opt/tvsmart/bau/host/bin/x86_64-linux-gcc --version | head -1) / $(/opt/tvsmart/bau-0.9-aarch64/host/bin/aarch64-linux-gcc --version | head -1)"
  rm -f /tmp/tvs-make-n.txt
'
echo "== nach Verlassen des Namensraums sichtbar: $(ls $B | tr '\n' ' ')"
