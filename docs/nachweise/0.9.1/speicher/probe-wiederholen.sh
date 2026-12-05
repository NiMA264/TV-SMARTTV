#!/bin/bash
# Wiederholung der Wiederherstellungsprobe fuer ein bereits geprueftes Archiv (gleiches Verfahren wie archivieren.sh).
# Liest Archiv und Original-Manifest nur; loescht nur die eigene Probeabbilddatei auf E:.
#   bash probe-wiederholen.sh BASISORDNER NAME
set -u
B=$1; N=$2; A=$(echo "$N" | tr / _)
Z=/mnt/f/Projekte/TV-SMARTTV-archiv/speicher-2026-12-01
P=/mnt/e/DevTools/tvsmart-arbeit/speicher-2026-12-01/pruefziel
M=/mnt/tvs-pruefziel
MKE2FS=/opt/tvsmart/bau-0.9-aarch64/host/sbin/mke2fs
TAROPT="--format=posix --xattrs --xattrs-include=* --acls -S --numeric-owner"
. /mnt/e/DevTools/tvsmart-arbeit/speicher-2026-12-01/manifest-funktion.sh
ts() { date '+%F %T'; }
ERG=0
echo "== $(ts) $N: Archivpruefsumme"; ( cd "$Z" && sha256sum -c "$A.tar.xz.sha256" ) || ERG=1
echo "== $(ts) $N: Wiederholte Wiederherstellungsprobe"
IMG=$P/probe2-$A.ext4
G=$(( $(du -sb "$B/$N" | cut -f1) * 14 / 10 / 1073741824 + 4 ))
rm -f "$IMG"; truncate -s ${G}G "$IMG"
"$MKE2FS" -q -t ext4 -i 8192 -E lazy_itable_init=1,lazy_journal_init=1 -L tvsprobe "$IMG" || { echo "FEHLER mke2fs"; exit 1; }
mount -o loop "$IMG" "$M" || { echo "FEHLER mount"; exit 1; }
xz -T16 -dc "$Z/$A.tar.xz" | tar -C "$M" $TAROPT --same-permissions --same-owner -xf -
RC=("${PIPESTATUS[@]}"); echo "entpacken xz=${RC[0]} tar=${RC[1]}"
manifest "$M/$N" "$P/$A.probe2"
for t in meta gruppen sha256; do
  if cmp -s "$Z/$A.original.$t" "$P/$A.probe2.$t"; then echo "probe2_$t=GLEICH"
  else echo "probe2_$t=ABWEICHUNG"; ERG=1
    diff "$Z/$A.original.$t" "$P/$A.probe2.$t" | head -10
    if [ $t = sha256 ]; then
      echo "-- erneutes Lesen der abweichenden Dateien im Probeabbild:"
      diff "$Z/$A.original.$t" "$P/$A.probe2.$t" | grep '^>' | cut -c69- | head -10 | while read -r f; do ( cd "$M/$N" && sha256sum "./$f" ); done
    fi
  fi
done
cp "$P/$A.probe2.meta" "$Z/$A.probe2.meta"
cp "$P/$A.probe2.sha256" "$Z/$A.probe2.sha256"
umount "$M"
rm -f "$IMG"
echo "== $(ts) $N: wiederholte Probe ERG=$ERG"
exit $ERG
