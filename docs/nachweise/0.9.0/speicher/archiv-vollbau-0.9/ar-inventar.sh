#!/bin/sh
# Inventar der vier vollbau-0.9-Ordner (nur lesend)
set -u
B=/opt/tvsmart/vollbau-0.9
AUS=/mnt/e/DevTools/tvsmart-arbeit/archiv-0.9
mkdir -p "$AUS"
echo "== Ordner unter $B"; ls -la "$B"
echo "== Werkzeuge"; for w in tar zstd xz pigz sha256sum; do command -v $w || echo "fehlt: $w"; done
echo "== Belegung (du -sk, einzeln)"; for d in "$B"/*/; do du -sk "$d"; done
echo "== Belegung gesamt (du -skc, Hardlinks einmal)"; du -skc "$B"/*/ | tail -1
echo "== Dateisystem /opt"; df -k /opt
for d in "$B"/*/; do
  n=$(basename "$d")
  echo "== $n"
  printf 'dateien %s\n' "$(find "$d" -xdev -type f | wc -l)"
  printf 'ordner %s\n' "$(find "$d" -xdev -type d | wc -l)"
  printf 'symlinks %s\n' "$(find "$d" -xdev -type l | wc -l)"
  printf 'sonstige %s\n' "$(find "$d" -xdev ! -type f ! -type d ! -type l | wc -l)"
  printf 'dateien_mit_mehreren_links %s\n' "$(find "$d" -xdev -type f -links +1 | wc -l)"
  printf 'symlinks_absolut_nach_aussen %s\n' "$(find "$d" -xdev -type l -lname '/*' ! -lname "$d*" | wc -l)"
  printf 'mountpunkte_darin %s\n' "$(find "$d" -mindepth 1 ! -xdev 2>/dev/null | wc -l)"
done
echo "== Hardlink-Gruppen ueber Ordnergrenzen"
find "$B" -xdev -type f -links +1 -printf '%i %n %p\n' > "$AUS/hardlinks.txt"
wc -l < "$AUS/hardlinks.txt"
awk '{split($3,a,"/"); k=$1; o=a[5]; if(!(k SUBSEP o in s)){s[k SUBSEP o]=1; c[k]++} n[k]=$2; z[k]++} END{x=0;y=0;for(k in c){if(c[k]>1)x++; if(z[k]<n[k])y++}; print "inoden_in_mehreren_ordnern", x; print "inoden_mit_links_ausserhalb_vollbau", y}' "$AUS/hardlinks.txt"
echo "== Verweise von aussen nach vollbau-0.9"
find /opt/tvsmart -xdev -path "$B" -prune -o -type l -lname "*vollbau-0.9*" -print 2>/dev/null | head
grep -rIl --exclude-dir=vollbau-0.9 "vollbau-0.9" /opt/tvsmart --include='*.conf' --include='*.config' --include='*.mk' --include='*.sh' --include='.config' 2>/dev/null | head
echo "== Absolute Symlinks nach aussen (Ziele)"
for d in "$B"/*/; do find "$d" -xdev -type l -lname '/*' ! -lname "$d*" -printf '%l\n'; done | sed 's#^\(/[^/]*/[^/]*/[^/]*\).*#\1#' | sort | uniq -c | head -30
echo "== Oberste Ebene je Ordner"; for d in "$B"/*/; do echo "-- $d"; du -sk "$d"/* 2>/dev/null | sort -rn | head -12; done
