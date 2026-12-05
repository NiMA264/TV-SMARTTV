#!/bin/bash
# Speicherbereinigung 2026-12-01: Archivierung nach F:, Pruefung und Wiederherstellungsprobe.
# Gleiches Verfahren wie docs/nachweise/0.9.0/speicher/archiv-vollbau-0.9-s3/as3-archivieren.sh.
# Liest die Originale nur; loescht NICHTS ausser der eigenen Probeabbilddatei auf E:.
#   bash archivieren.sh BASISORDNER NAME [NAME ...]
set -u
B=$1; shift
Z=/mnt/f/Projekte/TV-SMARTTV-archiv/speicher-2026-12-01
P=/mnt/e/DevTools/tvsmart-arbeit/speicher-2026-12-01/pruefziel
M=/mnt/tvs-pruefziel
MKE2FS=/opt/tvsmart/bau-0.9-aarch64/host/sbin/mke2fs
TAROPT="--format=posix --xattrs --xattrs-include=* --acls -S --numeric-owner"
mkdir -p "$Z" "$P" "$M"
ts() { date '+%F %T'; }

manifest() { # VERZ ZIELPRAEFIX
  ( cd "$1" && find . -xdev -printf '%p\t%y\t%m\t%U\t%G\t%s\t%T@\t%l\n' ) \
    | awk -F'\t' 'BEGIN{OFS="\t"} $2=="d"{$6="-"} {print}' | LC_ALL=C sort > "$2.meta"
  ( cd "$1" && find . -xdev -type f -links +1 -printf '%i\t%p\n' ) \
    | LC_ALL=C sort | awk -F'\t' '{g[$1]=g[$1] " " $2} END{for(k in g) print g[k]}' \
    | while read -r l; do echo $l | tr ' ' '\n' | LC_ALL=C sort | tr '\n' ' '; echo; done \
    | awk 'NF>1' | LC_ALL=C sort > "$2.gruppen"
  ( cd "$1" && find . -xdev -type f -print0 | xargs -0 -r -P8 -n 4000 sha256sum ) | LC_ALL=C sort -k2 > "$2.sha256"
}

ERG=0
for N in "$@"; do
  A=$(echo "$N" | tr / _)
  echo "== $(ts) $N: Manifest Original"
  manifest "$B/$N" "$Z/$A.original"
  wc -l "$Z/$A.original.meta" "$Z/$A.original.gruppen" "$Z/$A.original.sha256"
  if [ -e "$Z/$A.tar.xz" ]; then echo "FEHLER: $Z/$A.tar.xz existiert schon"; ERG=1; continue; fi
  echo "== $(ts) $N: Archiv erstellen"
  tar -C "$B" $TAROPT --sort=name -cf - "$N" | xz -T16 -2 > "$Z/$A.tar.xz.teil"
  RC=("${PIPESTATUS[@]}"); echo "tar=${RC[0]} xz=${RC[1]}"
  [ "${RC[0]}" = 0 ] && [ "${RC[1]}" = 0 ] || { echo "FEHLER Archiv $N"; ERG=1; continue; }
  mv "$Z/$A.tar.xz.teil" "$Z/$A.tar.xz"
  ( cd "$Z" && sha256sum "$A.tar.xz" > "$A.tar.xz.sha256" && cat "$A.tar.xz.sha256" )
  ls -l "$Z/$A.tar.xz"
  echo "== $(ts) $N: Pruefung xz -t und tar --compare gegen Original"
  xz -T16 -t "$Z/$A.tar.xz" && echo "xz_test=0" || { echo "xz_test=FEHLER"; ERG=1; }
  xz -T16 -dc "$Z/$A.tar.xz" | tar -C "$B" $TAROPT -d -f - > "$Z/$A.vergleich-tar.txt" 2>&1
  RC=("${PIPESTATUS[@]}"); echo "tar_compare=${RC[1]} zeilen=$(wc -l < "$Z/$A.vergleich-tar.txt")"
  [ "${RC[1]}" = 0 ] || { head -20 "$Z/$A.vergleich-tar.txt"; ERG=1; }
  echo "== $(ts) $N: Wiederherstellungsprobe auf separatem Pruefziel (E:)"
  IMG=$P/probe-$A.ext4
  G=$(( $(du -sb "$B/$N" | cut -f1) * 14 / 10 / 1073741824 + 4 ))
  rm -f "$IMG"; truncate -s ${G}G "$IMG"
  "$MKE2FS" -q -t ext4 -i 8192 -E lazy_itable_init=1,lazy_journal_init=1 -L tvsprobe "$IMG" || { echo "FEHLER mke2fs"; ERG=1; continue; }
  mount -o loop "$IMG" "$M" || { echo "FEHLER mount"; ERG=1; continue; }
  xz -T16 -dc "$Z/$A.tar.xz" | tar -C "$M" $TAROPT --same-permissions --same-owner -xf -
  RC=("${PIPESTATUS[@]}"); echo "entpacken xz=${RC[0]} tar=${RC[1]}"
  manifest "$M/$N" "$P/$A.probe"
  for t in meta gruppen sha256; do
    if cmp -s "$Z/$A.original.$t" "$P/$A.probe.$t"; then echo "probe_$t=GLEICH"
    else echo "probe_$t=ABWEICHUNG"; diff "$Z/$A.original.$t" "$P/$A.probe.$t" | head -20; ERG=1; fi
  done
  cp "$P/$A.probe.meta" "$Z/$A.probe.meta"
  umount "$M"
  rm -f "$IMG"
  echo "== $(ts) $N: fertig"
done
echo "== $(ts) GESAMT ERG=$ERG"
# Nachtrag 2026-12-01 nach Lauf 1: Fehlercode an lauf.sh weitergeben (fehlte; lauf.sh meldete deshalb ERG=0 trotz Abweichung).
exit $ERG
