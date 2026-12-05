#!/bin/bash
A=/opt/tvsmart/bau-0.9.1-rp64-l6
RE=$A/host/bin/aarch64-linux-readelf
echo "== Dateien mit X-Folge im Zielsystem: $(grep -rlaE 'X{32,}' $A/target | wc -l)"
grep -rlaE 'X{32,}' $A/target | sed "s|$A/target||" | awk -F/ '{print $2"/"$3}' | sort | uniq -c
echo "== RPATH/RUNPATH in staging (vor fix-rpath target)"
for f in $A/staging/usr/lib/libgio-2.0.so.0 $A/staging/usr/lib/libgstreamer-1.0.so.0 $A/staging/usr/lib/libudev.so.1; do
  echo "$f: $($RE -d $f 2>/dev/null | grep -E 'RPATH|RUNPATH')"
done
echo "== im Bauordner der Pakete"
for f in $(find $A/build/libglib2-2.86.5 -name 'libgio-2.0.so.0*' -type f | head -2) $(find $A/build/eudev-3.2.14 -name udevadm -type f | head -1); do
  echo "$f: $($RE -d $f | grep -E 'RPATH|RUNPATH')"
done
echo "== Buildroot meson cross-file / Flags"
grep -n -i rpath $A/host/etc/meson/cross-compilation.conf 2>/dev/null
grep -rn -i 'rpath' /opt/tvsmart/buildroot-2026.02.3/package/pkg-meson.mk | head
grep -n -i 'rpath' $A/build/eudev-3.2.14/config.log 2>/dev/null | head -3
echo "== Zielsystem-Beispiel: X-Folge Laenge und Abschnitt"
f=$A/target/usr/lib/libgio-2.0.so.0.8600.5
grep -aoE 'X{32,}' $f | awk '{print length($0)}' | head -3
echo "${#A}"
