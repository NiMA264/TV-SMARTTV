#!/bin/sh
# Zusatz zu vergleiche.sh (R1-S3-1 Phase C): gesamter legal-info-Baum (Lizenztexte, Quellen, Patches, gespeicherte
# Konfiguration) je Datei per SHA-256. Ausgabe aller Unterschiede; Exit 0 nur bei Gleichheit.
set -u
A=$1; B=$2
s() { (cd "$1/legal-info" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 -r sha256sum); }
s "$A" > /tmp/tvs-li-a.txt; s "$B" > /tmp/tvs-li-b.txt
echo "legal-info dateien a=$(wc -l < /tmp/tvs-li-a.txt) b=$(wc -l < /tmp/tvs-li-b.txt)"
if cmp -s /tmp/tvs-li-a.txt /tmp/tvs-li-b.txt; then r=0; echo "LEGAL-INFO GLEICH"; else r=1; echo "LEGAL-INFO VERSCHIEDEN"; diff /tmp/tvs-li-a.txt /tmp/tvs-li-b.txt; fi
rm -f /tmp/tvs-li-a.txt /tmp/tvs-li-b.txt
exit $r
