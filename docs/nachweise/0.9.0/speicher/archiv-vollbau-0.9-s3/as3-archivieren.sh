#!/bin/bash
# Phase A R1-S3-1 (2026-11-29): Archivierung von s3-x86-a, s3-x86-b, s3-arm-a3, s3-arm-b3 nach F:, Pruefung und
# Wiederherstellungsprobe. Gleiches Verfahren wie archiv-vollbau-0.9/ar-archivieren.sh.
# Liest die Originale nur; loescht nichts ausser der eigenen Probeabbilddatei auf E:.
set -u
B=/opt/tvsmart/vollbau-0.9-s3
Z=/mnt/f/Projekte/TV-SMARTTV-archiv/vollbau-0.9-s3
P=/mnt/e/DevTools/tvsmart-arbeit/pruefziel-s3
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
  ( cd "$1" && find . -xdev -type f -print0 | xargs -0 -P8 -n 4000 sha256sum ) | LC_ALL=C sort -k2 > "$2.sha256"
}

ERG=0
for N in "$@"; do
  echo "== $(ts) $N: Manifest Original"
  manifest "$B/$N" "$Z/$N.original"
  wc -l "$Z/$N.original.meta" "$Z/$N.original.gruppen" "$Z/$N.original.sha256"

  if [ -e "$Z/$N.tar.xz" ]; then echo "FEHLER: $Z/$N.tar.xz existiert schon"; ERG=1; continue; fi
  echo "== $(ts) $N: Archiv erstellen"
  tar -C "$B" $TAROPT --sort=name -cf - "$N" | xz -T16 -2 > "$Z/$N.tar.xz.teil"
  RC=("${PIPESTATUS[@]}"); echo "tar=${RC[0]} xz=${RC[1]}"
  [ "${RC[0]}" = 0 ] && [ "${RC[1]}" = 0 ] || { echo "FEHLER Archiv $N"; ERG=1; continue; }
  mv "$Z/$N.tar.xz.teil" "$Z/$N.tar.xz"
  ( cd "$Z" && sha256sum "$N.tar.xz" > "$N.tar.xz.sha256" && cat "$N.tar.xz.sha256" )
  ls -l "$Z/$N.tar.xz"

  echo "== $(ts) $N: Pruefung xz -t und tar --compare gegen Original"
  xz -T16 -t "$Z/$N.tar.xz" && echo "xz_test=0" || { echo "xz_test=FEHLER"; ERG=1; }
  xz -T16 -dc "$Z/$N.tar.xz" | tar -C "$B" $TAROPT -d -f - > "$Z/$N.vergleich-tar.txt" 2>&1
  RC=("${PIPESTATUS[@]}"); echo "tar_compare=${RC[1]} zeilen=$(wc -l < "$Z/$N.vergleich-tar.txt")"
  [ "${RC[1]}" = 0 ] || { head -20 "$Z/$N.vergleich-tar.txt"; ERG=1; }

  echo "== $(ts) $N: Wiederherstellungsprobe auf separatem Pruefziel (E:)"
  IMG=$P/probe-$N.ext4
  rm -f "$IMG"; truncate -s 24G "$IMG"
  "$MKE2FS" -q -t ext4 -i 8192 -E lazy_itable_init=1,lazy_journal_init=1 -L tvsprobe "$IMG" || { echo "FEHLER mke2fs"; ERG=1; continue; }
  mount -o loop "$IMG" "$M" || { echo "FEHLER mount"; ERG=1; continue; }
  xz -T16 -dc "$Z/$N.tar.xz" | tar -C "$M" $TAROPT --same-permissions --same-owner -xf -
  RC=("${PIPESTATUS[@]}"); echo "entpacken xz=${RC[0]} tar=${RC[1]}"
  manifest "$M/$N" "$P/$N.probe"
  for t in meta gruppen sha256; do
    if cmp -s "$Z/$N.original.$t" "$P/$N.probe.$t"; then echo "probe_$t=GLEICH"
    else echo "probe_$t=ABWEICHUNG"; diff "$Z/$N.original.$t" "$P/$N.probe.$t" | head -20; ERG=1; fi
  done
  cp "$P/$N.probe.meta" "$Z/$N.probe.meta"
  umount "$M"
  rm -f "$IMG"
  echo "== $(ts) $N: fertig"
done
echo "== $(ts) GESAMT ERG=$ERG"
df -k /opt
