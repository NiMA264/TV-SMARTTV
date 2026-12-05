#!/bin/sh
# Wiederholungsbau: Ergebnisse von Lauf 9 und Lauf 10 Byte fuer Byte vergleichen. Beide vollstaendig neu gebaut, in
# getrennten Ordnern mit UNTERSCHIEDLICH langen Pfaden (bau-0.9.1-rp64-l9, bau-0.9.1-rp64-l10-pfadlaenge), zeitgleich.
# Nur lesend. (Dateiname aus Lauf 6 beibehalten; Lauf 6 und Lauf 7/8 scheiterten am Waechter, siehe BL31-GSTREAMER.md.)
A=/opt/tvsmart/bau-0.9.1-rp64-l9/images
B=/opt/tvsmart/bau-0.9.1-rp64-l10-pfadlaenge/images
ERG=0
echo "== Lauf 10 gegen Lauf 9 (getrennte Ordner, Pfadlaenge ${#A} gegen ${#B}, beide vollstaendig neu gebaut)"
for f in disk.img idbloader.img u-boot.itb bl31.elf installation.img system.img wiederherstellung.img tvs.itb Image \
	linux.dtb rootfs.ext2; do
	if cmp -s "$A/$f" "$B/$f"; then echo "$f gleich $(sha256sum "$A/$f" | cut -c1-64)"
	else echo "$f VERSCHIEDEN"; ERG=1; fi
done
echo "ERG=$ERG"
exit $ERG
