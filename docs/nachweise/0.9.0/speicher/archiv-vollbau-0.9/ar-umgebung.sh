#!/bin/sh
# Kontrolle der aktiven Buildroot-Umgebung ohne vollbau-0.9 (nur in eigenem Mount-Namensraum verdeckt, nichts geloescht)
set -u
AUS=/mnt/e/DevTools/tvsmart-arbeit/archiv-0.9
echo "== Pruefsummen der Dateien, die Hardlinks mit vollbau-0.9 teilen (ausserhalb liegende Gegenstuecke)"
xargs -d '\n' sha256sum < "$AUS/hl-aussen.txt" | awk '{print $1}' | LC_ALL=C sort | sha256sum | sed 's/^/summe_ueber_217_inoden /'
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unshare -m sh -c '
  mount --make-rprivate /
  mount -t tmpfs -o size=1m,ro leer /opt/tvsmart/vollbau-0.9
  echo "verdeckt: $(ls -A /opt/tvsmart/vollbau-0.9 | wc -l) Eintraege sichtbar"
  for O in /opt/tvsmart/bau /opt/tvsmart/bau-0.9-aarch64; do
    echo "== make -n in $O"
    make -n -C "$O" > /tmp/tvs-make-n.txt 2>&1; rc=$?
    echo "rc=$rc zeilen=$(wc -l < /tmp/tvs-make-n.txt) verweise_vollbau=$(grep -c vollbau-0.9 /tmp/tvs-make-n.txt)"
    grep -i -m3 "error\|no rule\|missing" /tmp/tvs-make-n.txt
    echo "host-werkzeuge: $("$O"/host/bin/mkimage -V 2>/dev/null | head -1) / $("$O"/host/sbin/mke2fs -V 2>&1 | head -1)"
  done
  rm -f /tmp/tvs-make-n.txt
'
echo "== nach Verlassen des Namensraums sichtbar: $(ls /opt/tvsmart/vollbau-0.9 | tr '\n' ' ')"
