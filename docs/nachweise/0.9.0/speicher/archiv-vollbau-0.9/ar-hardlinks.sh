#!/bin/sh
# Hardlinks der vollbau-0.9-Ordner genauer aufschluesseln (nur lesend)
set -u
AUS=/mnt/e/DevTools/tvsmart-arbeit/archiv-0.9
H=$AUS/hardlinks.txt
echo "== Pfadmuster der mehrfach verlinkten Dateien (Ebene 2 im Bauordner)"
awk '{split($3,a,"/"); print a[5]"/"a[6]"/"a[7]}' "$H" | sort | uniq -c | sort -rn | head -20
echo "== Linkzahlen"
awk '{print $2}' "$H" | sort -n | uniq -c
echo "== Gesamtgroesse der Inoden mit Links ausserhalb (einmal gezaehlt)"
awk '{z[$1]++; n[$1]=$2; p[$1]=$3} END{for(k in z) if(z[k]<n[k]) print p[k]}' "$H" > "$AUS/hl-aussen.txt"
xargs -d '\n' stat -c '%s' < "$AUS/hl-aussen.txt" | awk '{s+=$1} END{print s, "Bytes", NR, "Inoden"}'
echo "== Wo liegen die anderen Links? (Inodensuche ausserhalb vollbau, Stichprobe 5)"
INO=$(awk '{z[$1]++; n[$1]=$2} END{for(k in z) if(z[k]<n[k]) print k}' "$H" | head -5 | tr '\n' ' ')
for i in $INO; do find /opt /root /home -xdev -inum "$i" 2>/dev/null; echo --; done
echo "== Kandidaten fuer Downloadordner"
ls -d /opt/tvsmart/* ; grep -h '^BR2_DL_DIR' /opt/tvsmart/vollbau-0.9/*/.config 2>/dev/null | sort | uniq -c
