#!/bin/bash
A=/opt/tvsmart/bau-0.9.1-rp64-l6
RE=$A/host/bin/aarch64-linux-readelf
for f in $(grep -rlaE 'X{32,}' $A/target); do
  l=$(grep -aoE 'X{32,}' "$f" | awk '{print length($0)}' | sort -u | tr '\n' ,)
  echo "$l ${f#$A/target}"
done > /tmp/xl.txt
awk '{print $1}' /tmp/xl.txt | sort | uniq -c
echo "== Laengen ungleich 53"
grep -v '^53,$' /tmp/xl.txt | awk '$1 != "53,"' | head -40
echo "== Bauordner-RPATH je Paket (build-Ordner, vor Installation)"
for d in $A/build/*/; do
  n=$(basename $d)
  c=$(find $d -type f \( -perm -u+x -o -name '*.so*' \) -size -20M 2>/dev/null | head -400 | while read -r f; do $RE -d "$f" 2>/dev/null | grep -E 'R(UN)?PATH' | grep -q "$A" && echo x; done | wc -l)
  [ "$c" -gt 0 ] && echo "$n $c"
done
