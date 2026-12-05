#!/bin/bash
# Nur lesend (bis auf eigenes Temp-Verzeichnis auf E:): Klaerung probe_sha256-Abweichung s3-x86-a4
Z=/mnt/f/Projekte/TV-SMARTTV-archiv/speicher-2026-12-01
P=/mnt/e/DevTools/tvsmart-arbeit/speicher-2026-12-01/pruefziel
W=/mnt/e/DevTools/tvsmart-arbeit/speicher-2026-12-01/pruefe-s3-arbeit
O=$Z/s3-x86-a4.original.sha256; Q=$P/s3-x86-a4.probe.sha256
rm -rf $W; mkdir -p $W/x
wc -l $O $Q
diff $O $Q | grep '^<' | sed 's/^< //' > $W/nur-o.txt
diff $O $Q | grep '^>' | sed 's/^> //' > $W/nur-q.txt
wc -l $W/nur-o.txt $W/nur-q.txt
echo "ungueltige_zeilen original=$(grep -cvE '^[0-9a-f]{64}  \./' $W/nur-o.txt) probe=$(grep -cvE '^[0-9a-f]{64}  \./' $W/nur-q.txt)"
echo "== erste 3 Zeilen je Seite"; head -3 $W/nur-o.txt; head -3 $W/nur-q.txt
cut -c67- $W/nur-o.txt | LC_ALL=C sort > $W/po; cut -c67- $W/nur-q.txt | LC_ALL=C sort > $W/pq
cmp -s $W/po $W/pq && echo "pfadmenge GLEICH" || echo "pfadmenge VERSCHIEDEN"
sed 's|^\./|s3-x86-a4/|' $W/po > $W/members
xz -T16 -dc $Z/s3-x86-a4.tar.xz | tar -C $W/x -xf - -T $W/members; echo "extrakt rc=$?"
( cd /opt/tvsmart/vollbau-0.9-s3 && while read -r m; do sha256sum "$m"; done < $W/members ) > $W/h-orig
( cd $W/x && while read -r m; do sha256sum "$m"; done < $W/members ) > $W/h-arch
cmp -s $W/h-orig $W/h-arch && echo "frisch: original GLEICH archiv n=$(wc -l < $W/h-orig)" || echo "frisch: original UNGLEICH archiv"
sed 's|  s3-x86-a4/|  ./|' $W/h-orig | LC_ALL=C sort -k2 > $W/h-ref
LC_ALL=C sort -k2 $W/nur-o.txt | cmp -s - $W/h-ref && echo "original-manifest-zeilen KORREKT" || echo "original-manifest-zeilen FALSCH"
LC_ALL=C sort -k2 $W/nur-q.txt | cmp -s - $W/h-ref && echo "probe-manifest-zeilen KORREKT" || echo "probe-manifest-zeilen FALSCH"
echo "== Unterschied je Pfad (orig-Manifest | probe-Manifest | frisch)"
join -1 2 -2 2 <(LC_ALL=C sort -k2 $W/nur-o.txt) <(LC_ALL=C sort -k2 $W/nur-q.txt) | head -4
head -4 $W/h-ref
rm -rf $W/x
