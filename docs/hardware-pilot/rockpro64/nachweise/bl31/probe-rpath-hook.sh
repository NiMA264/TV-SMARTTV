#!/bin/bash
# Probe von rpath-erfassen.sh und des Waechters an echten Dateien aus Lauf 6 (nur in /tmp).
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
A=/opt/tvsmart/bau-0.9.1-rp64-l6
G=/mnt/f/Projekte/TV-SMARTTV/os/br2-external/board
RE=$A/host/bin/aarch64-linux-readelf
P=/tmp/rpath-probe; rm -rf $P; mkdir -p $P/vor/usr/lib $P/build
# "vor fix-rpath": Bauordner-Fassung mit $ORIGIN-RPATH; dazu eine Datei mit absolutem RPATH (eudev aus altem Stand fehlt, daher kuenstlich)
cp $A/build/gst1-plugins-base-1.24.13/buildroot-build/gst-libs/gst/pbutils/libgstpbutils-1.0.so.0.2413.0 $P/vor/usr/lib/
sh $G/tvsmart-arm64-gemeinsam/rpath-erfassen.sh $P/vor $RE $P/build/tvs-rpath
cat $P/build/tvs-rpath.relativ $P/build/tvs-rpath.absolut
# "nach fix-rpath": Datei aus dem Zielsystem (X-Folge)
mkdir -p $P/ziel/usr/lib $P/ziel/etc/init.d $P/ziel/usr/libexec
cp $A/target/usr/lib/libgstpbutils-1.0.so.0.2413.0 $P/ziel/usr/lib/
touch $P/ziel/etc/init.d/S00x $P/ziel/usr/libexec/tvs-x
echo "== Waechter mit Liste (erwartet: bestanden)"
TARGET_DIR=$P/ziel BUILD_DIR=$P/build BR2_CONFIG=/dev/null BASE_DIR=/nicht sh $G/tvsmart-qemu-aarch64/post-build.sh && echo "ERG bestanden" || echo "ERG abgelehnt"
echo "== Waechter mit falscher Laenge (erwartet: abgelehnt)"
sed -i 's/ \$ORIGIN/ $ORIGINx/' $P/build/tvs-rpath.relativ
TARGET_DIR=$P/ziel BUILD_DIR=$P/build BR2_CONFIG=/dev/null BASE_DIR=/nicht sh $G/tvsmart-qemu-aarch64/post-build.sh && echo "ERG bestanden" || echo "ERG abgelehnt"
echo "== Waechter ohne Liste (erwartet: abgelehnt, wie bisher)"
TARGET_DIR=$P/ziel BUILD_DIR=/tmp/leer BR2_CONFIG=/dev/null BASE_DIR=/nicht sh $G/tvsmart-qemu-aarch64/post-build.sh && echo "ERG bestanden" || echo "ERG abgelehnt"
rm -rf $P
