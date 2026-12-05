#!/bin/sh
# Inventar s3-x86-b4 (2026-11-29, Freigabe "Ja, b4 archivieren"), nur lesend. Verfahren wie as3-inventar.sh.
set -u
B=/opt/tvsmart/vollbau-0.9-s3
N=s3-x86-b4
d=$B/$N
AUS=/mnt/e/DevTools/tvsmart-arbeit/archiv-b4
mkdir -p "$AUS"
echo "== absoluter Pfad"; readlink -f "$d"
echo "== Belegung"; du -sk "$d"
echo "== Belegung a4 allein und a4+b4 zusammen"; du -sk "$B/s3-x86-a4"; (cd "$B" && du -skc s3-x86-a4 s3-x86-b4 | tail -1)
df -k /opt /mnt/f
printf 'dateien %s\n' "$(find "$d" -xdev -type f | wc -l)"
printf 'ordner %s\n' "$(find "$d" -xdev -type d | wc -l)"
printf 'symlinks %s\n' "$(find "$d" -xdev -type l | wc -l)"
printf 'sonstige %s\n' "$(find "$d" -xdev ! -type f ! -type d ! -type l | wc -l)"
printf 'dateien_mit_mehreren_links %s\n' "$(find "$d" -xdev -type f -links +1 | wc -l)"
printf 'symlinks_absolut_nach_aussen %s\n' "$(find "$d" -xdev -type l -lname '/*' ! -lname "$d/*" | wc -l)"
printf 'mountpunkte_darin %s\n' "$(find "$d" -mindepth 1 ! -xdev 2>/dev/null | wc -l)"
printf 'setuid_setgid_sticky %s\n' "$(find "$d" -xdev -perm /7000 | wc -l)"
printf 'nicht_root %s\n' "$(find "$d" -xdev \( ! -user root -o ! -group root \) | wc -l)"
(cd "$d" && find . -xdev -printf '%y\t%s\t%p\n' | LC_ALL=C sort -k3) > "$AUS/$N.dateiliste"
printf 'dateiliste_zeilen %s\n' "$(wc -l < "$AUS/$N.dateiliste")"
(cd "$d" && find . -xdev -type l -printf '%p\t%l\n' | LC_ALL=C sort) > "$AUS/$N.symlinks"
echo "== Hardlinks"
find "$d" -xdev -type f -links +1 -printf '%i %n %p\n' > "$AUS/hardlinks.txt"
wc -l < "$AUS/hardlinks.txt"
awk '{z[$1]++; n[$1]=$2; p[$1]=$3} END{x=0; for(k in z) if(z[k]<n[k]) {x++; print p[k] > "/mnt/e/DevTools/tvsmart-arbeit/archiv-b4/hl-aussen.txt"}; print "inoden_mit_links_ausserhalb", x}' "$AUS/hardlinks.txt"
[ -f "$AUS/hl-aussen.txt" ] && xargs -d '\n' stat -c '%s' < "$AUS/hl-aussen.txt" | awk '{s+=$1} END{print "bytes_mit_links_ausserhalb", s}'
echo "== Gegenstuecke (Stichprobe 8 Inoden, Ordner)"
for i in $(awk '{z[$1]++; n[$1]=$2} END{for(k in z) if(z[k]<n[k]) print k}' "$AUS/hardlinks.txt" | head -8); do
  find /opt/tvsmart -xdev -inum "$i" 2>/dev/null | grep -v "^$d/" | sed 's#^\(/opt/tvsmart/[^/]*\(/[^/]*\)\{0,1\}\).*#\1#'
done | sort | uniq -c
echo "== Verweise von aussen auf s3-x86-b4"
find /opt/tvsmart -xdev -path "$d" -prune -o -type l -lname '*s3-x86-b4*' -print 2>/dev/null | head
grep -rIlE 'vollbau-0.9-s3/s3-x86-b4([/" ]|$)' /opt/tvsmart --exclude-dir=s3-x86-b4 --include='*.conf' --include='*.config' --include='*.mk' --include='*.sh' --include='.config' 2>/dev/null | head
grep -rlaE 'vollbau-0.9-s3/s3-x86-b4/' $B/s3-x86-a4/.config $B/s3-x86-a4/Makefile 2>/dev/null | head
echo "== Benutzung"
n=0; for p in /proc/[0-9]*; do for l in "$p/cwd" "$p/root" "$p/exe" "$p"/fd/*; do z=$(readlink "$l" 2>/dev/null) || continue; case "$z" in "$d"|"$d"/*) echo "IN BENUTZUNG ${p#/proc/} -> $z"; n=$((n+1));; esac; done; done; echo "benutzung_treffer=$n"
