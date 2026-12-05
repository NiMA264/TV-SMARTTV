#!/bin/bash
# Probe (Lauf-7-Befund): rpath-erfassen.sh (mit .vorher) und Waechter an echten Dateien, nur in /tmp.
#  - gio, libgstapp.so: Meson-X-Folgen schon vor fix-rpath (Zielsystem l7; fix-rpath aendert sie nicht, kein RPATH mehr)
#  - pcre2test als usr/bin/andere: vorher absoluter RPATH (l6 nach pcre2-Neubau), nachher fix-rpath-X-Folge (l7)
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
L6=/opt/tvsmart/bau-0.9.1-rp64-l6
L7=/opt/tvsmart/bau-0.9.1-rp64-l7
G=/mnt/f/Projekte/TV-SMARTTV/os/br2-external/board
RE=$L7/host/bin/aarch64-linux-readelf
P=/tmp/rpath-probe2; rm -rf $P; mkdir -p $P/vor/usr/bin $P/vor/usr/lib/gstreamer-1.0 $P/build
cp $L7/target/usr/bin/gio $P/vor/usr/bin/
cp $L7/target/usr/lib/gstreamer-1.0/libgstapp.so $P/vor/usr/lib/gstreamer-1.0/
cp $L6/target/usr/bin/pcre2test $P/vor/usr/bin/andere
sh $G/tvsmart-arm64-gemeinsam/rpath-erfassen.sh $P/vor $RE $P/build/tvs-rpath
echo "-- vorher:"; cat $P/build/tvs-rpath.vorher; echo "-- absolut:"; cat $P/build/tvs-rpath.absolut
neu_ziel() { rm -rf $P/ziel; cp -a $P/vor $P/ziel; mkdir -p $P/ziel/etc/init.d $P/ziel/usr/libexec
  touch $P/ziel/etc/init.d/S00x $P/ziel/usr/libexec/tvs-x; }
lauf() { TARGET_DIR=$P/ziel BUILD_DIR=$1 BR2_CONFIG=/dev/null BASE_DIR=/nicht sh $G/tvsmart-qemu-aarch64/post-build.sh \
  && echo "ERG bestanden" || echo "ERG abgelehnt"; }
echo "== 1 fix-rpath-Folge in usr/bin/andere (erwartet: abgelehnt, nur andere genannt)"
neu_ziel; cp $L7/target/usr/bin/pcre2test $P/ziel/usr/bin/andere; lauf $P/build
echo "== 2 ohne andere, nur Meson-Folgen (erwartet: bestanden, 2 Dateien)"
neu_ziel; rm $P/ziel/usr/bin/andere; lauf $P/build
echo "== 3 pcre2test/pcre2grep/libpcre2-posix werden entfernt (erwartet: bestanden, Dateien weg)"
neu_ziel; rm $P/ziel/usr/bin/andere; cp $L7/target/usr/bin/pcre2test $L7/target/usr/bin/pcre2grep $P/ziel/usr/bin/
cp $L7/target/usr/lib/libpcre2-posix.so.3.0.7 $P/ziel/usr/lib/; lauf $P/build; ls $P/ziel/usr/bin $P/ziel/usr/lib
echo "== 4 ohne Listen (erwartet: abgelehnt)"
neu_ziel; rm $P/ziel/usr/bin/andere; lauf /tmp/leer
rm -rf $P
