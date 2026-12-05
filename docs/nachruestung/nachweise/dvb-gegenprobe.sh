#!/bin/sh
# Gegenprobe der DVB-Testdaten mit einem fremden Leser: ffprobe aus dem Zielsystem (musl) ueber dessen Lader.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Z=/opt/tvsmart/bau/target
T=$(mktemp -d)
python3 -I /mnt/f/Projekte/TV-SMARTTV/os/oberflaeche/medien/erzeuge-dvb.py "$T" > /dev/null
ls $Z/usr/bin/ffprobe $Z/usr/bin/ffmpeg 2>&1
L="$Z/lib/ld-musl-x86_64.so.1 --library-path $Z/usr/lib:$Z/lib"
for f in sat-a-dvbs2-11494000h.ts sat-a-dvbs-12188000h.ts antenne-dvbt2-474000.ts kabel-defekt-450000.ts; do
	echo "== $f"
	$L $Z/usr/bin/ffmpeg -hide_banner -i "$T/$f" 2>&1 | grep -E 'Program|service_name|service_provider|Stream|Invalid|error' | head -24
done
rm -rf "$T"
