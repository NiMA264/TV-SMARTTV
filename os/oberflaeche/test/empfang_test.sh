#!/bin/sh
# Empfangsschicht: Testdaten zweimal erzeugen (Reproduzierbarkeit), uebersetzen (auch der Linux-DVB-Adapter gegen
# die Kernel-Kopfdateien des Bauhosts, nur statisch) und die Einheitstests gegen die simulierte Anlage ausfuehren.
#   sh empfang_test.sh            Ausgabe im TAP-Stil, Exitcode 0 nur ohne Fehler
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
HIER=$(cd "$(dirname "$0")" && pwd)
OB=$(cd "$HIER/.." && pwd)
T=$(mktemp -d)
erg=0

python3 -I "$OB/medien/erzeuge-dvb.py" "$T/d1" > /dev/null && python3 -I "$OB/medien/erzeuge-dvb.py" "$T/d2" > /dev/null
if [ $? = 0 ] && cmp -s "$T/d1/pruefsummen.txt" "$T/d2/pruefsummen.txt" && diff -r "$T/d1" "$T/d2" > /dev/null; then
	echo "ok - Testdaten reproduzierbar ($(wc -l < "$T/d1/pruefsummen.txt") Dateien, zweimal bytegleich)"
else
	echo "not ok - Testdaten nicht reproduzierbar"; erg=1
fi

if gcc -std=gnu11 -O1 -Wall -Wextra -Werror -Wno-unused-parameter -I "$OB" -o "$T/empfang_test" "$HIER/empfang_test.c" \
	"$OB"/empfang/*.c; then
	echo "ok - Uebersetzung mit -Werror (einschliesslich tuner_linuxdvb.c gegen linux/dvb)"
	# Testdaten mit Bild und Ton nur mit dem FFmpeg des gebauten x86-Zielsystems (TVS_ZIEL)
	ZIEL=${TVS_ZIEL:-/opt/tvsmart/bau/target}
	AV=""
	if [ -x "$ZIEL/usr/bin/ffmpeg" ] && sh "$OB/medien/erzeuge-dvb-av.sh" "$ZIEL" "$T/av" > /dev/null &&
		python3 -I "$OB/medien/erzeuge-dvb.py" "$T/dav" --av "$T/av" > /dev/null; then AV="$T/dav"; fi
	"$T/empfang_test" "$T/d1" "$T" $AV || erg=1
	# Gegenprobe der DVB-Untertitel mit dem dvbsub-Dekoder von FFmpeg (Toolchain und Bibliotheken des Zielsystems)
	KC=$(ls "$(dirname "$ZIEL")"/host/bin/*-buildroot-linux-musl-gcc 2>/dev/null | head -n 1)
	LADER=$(ls "$ZIEL"/lib/ld-musl-*.so.1 2>/dev/null | head -n 1)
	if [ -n "$AV" ] && [ -n "$KC" ] && [ -n "$LADER" ] && "$KC" -O1 -o "$T/dvbsub_pruefung" "$HIER/dvbsub_pruefung.c" -lavformat -lavcodec -lavutil; then
		if "$LADER" --library-path "$ZIEL/usr/lib:$ZIEL/lib" "$T/dvbsub_pruefung" "$AV/sat-a-dvbs2-11494000h.ts" > "$T/dvbsub.txt" 2>/dev/null; then
			echo "ok - DVB-Untertitel der Testdaten von FFmpeg dekodiert: $(grep -c Ausgabe "$T/dvbsub.txt") Anzeigesaetze, je 402x48 mit weissem Balken und schwarzem Rand"
		else
			echo "not ok - DVB-Untertitel der Testdaten nicht dekodierbar"; cat "$T/dvbsub.txt"; erg=1
		fi
	else
		echo "# DVB-Untertitel-Gegenprobe uebersprungen (Zielsystem mit FFmpeg fehlt)"
	fi
else
	echo "not ok - Uebersetzung der Empfangsschicht"; erg=1
fi
rm -rf "$T"
exit $erg
