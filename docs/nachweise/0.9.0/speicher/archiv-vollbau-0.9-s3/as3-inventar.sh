#!/bin/sh
# Phase A (2026-11-29): Inventar der vier s3-Ordner, nur lesend. Gleiches Verfahren wie archiv-vollbau-0.9/ar-inventar.sh.
set -u
B=/opt/tvsmart/vollbau-0.9-s3
AUS=/mnt/e/DevTools/tvsmart-arbeit/archiv-s3
ORDNER="s3-x86-a s3-x86-b s3-arm-a3 s3-arm-b3"
mkdir -p "$AUS"
echo "== Ordner unter $B"; ls -la "$B"
echo "== absolute Pfade"; for n in $ORDNER; do readlink -f "$B/$n"; done
echo "== Belegung (du -sk, einzeln)"; for n in $ORDNER; do du -sk "$B/$n"; done
echo "== Belegung der vier zusammen (du -skc, Hardlinks einmal)"; (cd "$B" && du -skc $ORDNER | tail -1)
echo "== Dateisystem /opt und F:"; df -k /opt /mnt/f
for n in $ORDNER; do
  d=$B/$n
  echo "== $n"
  printf 'dateien %s\n' "$(find "$d" -xdev -type f | wc -l)"
  printf 'ordner %s\n' "$(find "$d" -xdev -type d | wc -l)"
  printf 'symlinks %s\n' "$(find "$d" -xdev -type l | wc -l)"
  printf 'sonstige %s\n' "$(find "$d" -xdev ! -type f ! -type d ! -type l | wc -l)"
  printf 'dateien_mit_mehreren_links %s\n' "$(find "$d" -xdev -type f -links +1 | wc -l)"
  printf 'symlinks_absolut_nach_aussen %s\n' "$(find "$d" -xdev -type l -lname '/*' ! -lname "$d/*" | wc -l)"
  printf 'mountpunkte_darin %s\n' "$(find "$d" -mindepth 1 ! -xdev 2>/dev/null | wc -l)"
  printf 'setuid_setgid_sticky %s\n' "$(find "$d" -xdev -perm /7000 | wc -l)"
  printf 'nicht_root %s\n' "$(find "$d" -xdev \( ! -user root -o ! -group root \) | wc -l)"
  # Dateiliste mit Groessen (Phase A Schritt 1)
  (cd "$d" && find . -xdev -printf '%y\t%s\t%p\n' | LC_ALL=C sort -k3) > "$AUS/$n.dateiliste"
  printf 'dateiliste_zeilen %s\n' "$(wc -l < "$AUS/$n.dateiliste")"
  (cd "$d" && find . -xdev -type l -printf '%p\t%l\n' | LC_ALL=C sort) > "$AUS/$n.symlinks"
done
echo "== Hardlinks"
for n in $ORDNER; do find "$B/$n" -xdev -type f -links +1 -printf '%i %n %p\n'; done > "$AUS/hardlinks.txt"
wc -l < "$AUS/hardlinks.txt"
awk '{z[$1]++; n[$1]=$2; p[$1]=$3} END{x=0; for(k in z) if(z[k]<n[k]) {x++; print p[k] > "/mnt/e/DevTools/tvsmart-arbeit/archiv-s3/hl-aussen.txt"}; print "inoden_mit_links_ausserhalb_der_vier", x}' "$AUS/hardlinks.txt"
[ -f "$AUS/hl-aussen.txt" ] && xargs -d '\n' stat -c '%s' < "$AUS/hl-aussen.txt" | awk '{s+=$1} END{print "bytes_mit_links_ausserhalb", s}'
echo "== Wo liegen die Gegenstuecke (Ordner, Stichprobe 8 Inoden)"
for i in $(awk '{z[$1]++; n[$1]=$2} END{for(k in z) if(z[k]<n[k]) print k}' "$AUS/hardlinks.txt" | head -8); do
  find /opt/tvsmart -xdev -inum "$i" 2>/dev/null | grep -vE "/vollbau-0.9-s3/(s3-x86-a|s3-x86-b|s3-arm-a3|s3-arm-b3)/" | sed 's#^\(/opt/tvsmart/[^/]*\(/[^/]*\)\{0,1\}\).*#\1#'
done | sort | uniq -c
echo "== Verweise von aussen auf die vier (Symlinks, Konfiguration)"
find /opt/tvsmart -xdev -path "$B" -prune -o -type l \( -lname '*s3-x86-a*' -o -lname '*s3-x86-b*' -o -lname '*s3-arm-a3*' -o -lname '*s3-arm-b3*' \) -print 2>/dev/null | head
grep -rIlE --exclude-dir=vollbau-0.9-s3 'vollbau-0.9-s3/(s3-x86-a|s3-x86-b|s3-arm-a3|s3-arm-b3)([/" ]|$)' /opt/tvsmart --include='*.conf' --include='*.config' --include='*.mk' --include='*.sh' --include='.config' 2>/dev/null | head
echo "== Verweise der verbleibenden Ordner (s3-x86-a4/b4) auf die vier"
grep -rlaE 'vollbau-0.9-s3/(s3-x86-a|s3-x86-b|s3-arm-a3|s3-arm-b3)/' $B/s3-x86-a4/.config $B/s3-x86-b4/.config $B/s3-x86-a4/Makefile $B/s3-x86-b4/Makefile 2>/dev/null | head
