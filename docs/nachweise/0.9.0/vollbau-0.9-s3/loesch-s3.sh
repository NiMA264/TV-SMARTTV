#!/bin/sh
# Entfernt nach Freigabe des Nutzers (2026-11-28 "Ja, freigeben") genau drei Bauordner aus R1 S3:
# s3-arm-a (Lauf 1, fehlgeschlagen), s3-arm-a2 und s3-arm-b2 (Lauf 2). Protokolle und Nachweise sind gesichert.
# Bleiben: s3-x86-a, s3-x86-b, s3-arm-a3, s3-arm-b3 und alle anderen Ordner.
V=/opt/tvsmart/vollbau-0.9-s3
echo "start $(date -u +%FT%TZ)"
df -B1 --output=used,avail / | tail -n 1 | sed 's/^/df_vorher /'
for n in s3-arm-a s3-arm-a2 s3-arm-b2; do
	p=$V/$n
	case "$p" in /opt/tvsmart/vollbau-0.9-s3/s3-arm-*) ;; *) echo "ABBRUCH Pfad $p"; exit 1 ;; esac
	[ -d "$p" ] || { echo "fehlt $p"; continue; }
	echo "$n belegt_kib $(du -sk "$p" | cut -f1)"
	rm -rf --one-file-system "$p"; echo "$n rm_exit $?"
done
ls -1 $V | sed 's/^/bleibt /'
df -B1 --output=used,avail / | tail -n 1 | sed 's/^/df_nachher /'
fstrim -v /; echo "fstrim_exit $?"
echo "ende $(date -u +%FT%TZ)"
