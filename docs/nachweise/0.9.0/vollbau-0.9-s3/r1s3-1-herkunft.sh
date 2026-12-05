#!/bin/sh
# R1-S3-1: Woher kommt die X-Folge in aserver/libatopology? Nur lesend.
V=/opt/tvsmart/vollbau-0.9-s3/s3-x86-a4
R=/opt/tvsmart/bau/host/bin/x86_64-linux-readelf
f=$V/target/usr/bin/aserver
echo "--- Kontext der X-Folge (strings -t x)"
strings -t x -n 4 "$f" | grep -B3 -A3 -E 'X{20,}'
echo "--- Abschnitt, in dem die X-Folge liegt"
off=$(strings -t x -n 20 "$f" | grep -E 'X{20,}' | awk '{print $1}' | head -n1); echo "offset 0x$off"
$R -S -W "$f" | grep -E '^\s+\[' | awk '{print $2, $5, $6}' | head -n 40
echo "--- Bauordner von alsa-lib"
B=$(ls -d $V/build/alsa-lib-*); echo "$B"
echo "--- Dateien im Bauordner mit X-Folge"
grep -rlE 'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXX' "$B" 2>/dev/null | head -n 20
echo "--- Dateien im Bauordner mit Bauordnerpfad (Auszug)"
for g in $(find "$B" -name 'aserver' -o -name 'libatopology.so*' -type f); do echo "$g"; strings -n 8 "$g" | grep -E 'vollbau|X{20,}' | head -n 3; $R -d "$g" 2>/dev/null | grep -E 'RPATH|RUNPATH'; done
echo "--- staging/host Kopien"
for g in $V/staging/usr/bin/aserver $V/staging/usr/lib/libatopology.so.2.0.0; do [ -f "$g" ] && { echo "$g"; strings -n 8 "$g" | grep -E 'vollbau|X{20,}' | head -n 3; $R -d "$g" | grep -E 'RPATH|RUNPATH'; }; done
echo "--- alsa-lib Paket in Buildroot"
ls /opt/tvsmart/buildroot-2026.02.3/package/alsa-lib/
grep -nE 'RPATH|rpath|sed|X' /opt/tvsmart/buildroot-2026.02.3/package/alsa-lib/alsa-lib.mk | head -n 30
grep -rnE 'XXXX|sed.*rpath' /opt/tvsmart/buildroot-2026.02.3/support/scripts/fix-rpath /opt/tvsmart/buildroot-2026.02.3/package/pkg-autotools.mk 2>/dev/null | head
grep -n "alsa" /opt/tvsmart/quelle-0.9.0-fd806d0/os/br2-external/configs/*_defconfig
