#!/bin/sh
# Hypothese: Der Unterschied ist ein mit X ueberschriebener Rest eines Bauordnerpfads (RPATH), seine Laenge haengt von
# der Laenge des Bauordnernamens ab (s3-x86-a = 8 Zeichen, s3-x86-a4 = 9 Zeichen).
R=/opt/tvsmart/bau/host/bin/x86_64-linux-readelf
for d in s3-x86-a s3-x86-b s3-x86-a4 s3-x86-b4; do
	for r in usr/bin/aserver usr/lib/libatopology.so.2.0.0; do
		f=/opt/tvsmart/vollbau-0.9-s3/$d/target/$r
		x=$(strings -n 6 "$f" | grep -E '^X{20,}$' | awk '{print length($0)}' | tr '\n' ' ')
		echo "$d $r runpath=[$($R -d "$f" | grep -E 'RPATH|RUNPATH' | sed 's/.*\[//;s/\]//')] x_laengen=$x"
	done
done
echo "--- Pfadlaengen"
for d in s3-x86-a s3-x86-a4; do p=/opt/tvsmart/vollbau-0.9-s3/$d; echo "$p ${#p}"; done
echo "--- weitere X-Reste im Zielsystem (alle Bauten, Anzahl Dateien)"
for d in s3-x86-a4 s3-arm-a3; do
	n=0; for f in $(find /opt/tvsmart/vollbau-0.9-s3/$d/target -type f); do strings -n 20 "$f" 2>/dev/null | grep -qE '^X{20,}$' && { n=$((n+1)); echo "  $d ${f#/opt/tvsmart/vollbau-0.9-s3/$d/target}"; }; done; echo "$d dateien_mit_x_rest $n"
done
