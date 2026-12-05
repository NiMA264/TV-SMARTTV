#!/bin/sh
# Medien der beiden x86-Bauten bytegleich? SHA-256 je Datei (relativer Pfad), dann Vergleich. Exit 0 nur bei Gleichheit.
set -u
A=$1; B=$2
[ -d "$A" ] && [ -d "$B" ] || { echo "FEHLT: $A oder $B"; exit 2; }
(cd "$A" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum) > /tmp/tvs-medien-a.txt
(cd "$B" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum) > /tmp/tvs-medien-b.txt
echo "== $A"; cat /tmp/tvs-medien-a.txt
echo "== $B"; cat /tmp/tvs-medien-b.txt
echo "dateien a=$(wc -l < /tmp/tvs-medien-a.txt) b=$(wc -l < /tmp/tvs-medien-b.txt)"
if [ -s /tmp/tvs-medien-a.txt ] && cmp -s /tmp/tvs-medien-a.txt /tmp/tvs-medien-b.txt; then r=0; echo "MEDIEN GLEICH"; else r=1; echo "MEDIEN VERSCHIEDEN"; diff /tmp/tvs-medien-a.txt /tmp/tvs-medien-b.txt; fi
rm -f /tmp/tvs-medien-a.txt /tmp/tvs-medien-b.txt
exit $r
