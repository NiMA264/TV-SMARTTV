#!/bin/sh
# Nur lesend: Inhalt der von make -n neu erzeugten .br2-external.*-Dateien in s3-x86-a4 gegen das unberuehrte s3-x86-b4
# (Pfadnamen a4->b4 angeglichen); fuer bau und bau-0.9-aarch64 Inhalt zur Sichtpruefung.
V=/opt/tvsmart/vollbau-0.9-s3
n=0
for f in $(cd $V/s3-x86-b4 && ls -A | grep '^\.br2-external'); do
	if sed 's#s3-x86-a4#s3-x86-b4#g' "$V/s3-x86-a4/$f" | cmp -s - "$V/s3-x86-b4/$f"; then echo "GLEICH $f"; else echo "VERSCHIEDEN $f"; n=$((n+1)); fi
	echo "  b4 mtime $(stat -c %y "$V/s3-x86-b4/$f")"
done
echo "verschieden=$n"
for O in /opt/tvsmart/bau /opt/tvsmart/bau-0.9-aarch64; do echo "== $O/.br2-external.mk"; cat "$O/.br2-external.mk"; done
