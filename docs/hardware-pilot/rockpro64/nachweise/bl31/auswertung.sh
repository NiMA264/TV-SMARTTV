#!/bin/sh
# Auswertung eines RockPro64-Laufs mit BL31 und GStreamer (nur lesend):
# GStreamer im Abbild, Verlinkung der Oberflaeche, Warnungen beim Uebersetzen, udev, Groessen, Lizenzen (show-info).
#   sh auswertung.sh LAUF
N=$1
AUS=/opt/tvsmart/bau-0.9.1-rp64-l$N
L=/mnt/e/DevTools/tvsmart-arbeit/bau-rp64-l$N
T=$AUS/target
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
echo "== GStreamer-Plugins im Abbild"
ls $T/usr/lib/gstreamer-1.0/ 2>/dev/null
echo "== v4l2codecs-Elemente (Quelltext der Registrierung, Geraete erst am Board)"
strings $T/usr/lib/gstreamer-1.0/libgstv4l2codecs.so 2>/dev/null | grep -E '^v4l2sl[a-z0-9]*dec$|v4l2sl%s' | sort -u | head
echo "== Oberflaeche: benoetigte Bibliotheken"
$AUS/host/bin/aarch64-linux-readelf -d $T/usr/bin/tvs-oberflaeche | grep NEEDED
echo "== Symbol des Adapters"
$AUS/host/bin/aarch64-linux-nm -D --defined-only $T/usr/bin/tvs-oberflaeche 2>/dev/null | grep -c . >/dev/null
strings $T/usr/bin/tvs-oberflaeche | grep -E '^gstreamer-v4l2request$|^v4l2request$|^software-ersatz$|^v4l2sl$' | sort -u
echo "== Warnungen beim Uebersetzen der Oberflaeche (vdec_gst.c, video_ffmpeg.c, hal.c)"
grep -E '(vdec_gst|video_ffmpeg|hal)\.c:[0-9]+:[0-9]+: (warning|error)' $L/bau.log | head -20
echo "anzahl=$(grep -cE '(vdec_gst|video_ffmpeg|hal)\.c:[0-9]+:[0-9]+: (warning|error)' $L/bau.log)"
echo "== Uebersetzt mit TVS_GSTREAMER?"
grep -c 'DTVS_GSTREAMER' $L/bau.log
echo "== udev im Abbild"
ls $T/sbin/udevd $T/etc/init.d/S10udev $T/usr/lib/libudev.so* $T/usr/lib/libgudev-1.0.so* 2>&1
ls $T/etc/init.d/ | tr '\n' ' '; echo
echo "== Profil"
grep -E '^video' $T/etc/tvs/profil.conf
echo "== Groessen"
ls -l $AUS/images | awk '{print $5, $9}'
$AUS/host/sbin/dumpe2fs -h $AUS/images/rootfs.ext2 2>/dev/null | grep -E 'Block count|Free blocks|Block size'
du -sb $T/usr/lib/gstreamer-1.0 $T/usr/lib/libgst* $T/usr/lib/libglib* $T/usr/lib/libgobject* $T/usr/lib/libgio* 2>/dev/null | awk '{s+=$1} END {print "gstreamer_glib_bytes=" s}'
cat $AUS/images/system.werte 2>/dev/null | head -5
echo "== Bootkette"
cat $AUS/images/bootkette.werte
echo "== Lizenzen (Buildroot show-info)"
make -s -C $AUS show-info 2>/dev/null > /tmp/rp64-info-$N.json
python3 -I - /tmp/rp64-info-$N.json <<'EOF'
import json, sys
i = json.load(open(sys.argv[1]))
for n in ('arm-trusted-firmware', 'host-tvs-arm-none-eabi-gcc', 'host-tvs-arm-none-eabi-binutils', 'gstreamer1',
          'gst1-plugins-base', 'gst1-plugins-bad', 'libglib2', 'eudev', 'libgudev', 'host-gperf', 'host-libxcrypt',
          'host-gmp', 'host-mpfr', 'host-mpc', 'host-arm-gnu-toolchain'):
    p = i.get(n)
    print(n, '|', p.get('version') if p else '-', '|', p.get('licenses') if p else 'NICHT IM BAU')
EOF
