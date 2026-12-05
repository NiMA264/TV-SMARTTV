#!/bin/sh
# Erzeugt kodierte Testmedien mit dem FFmpeg des Zielsystems (ohne fremde Dateien, nur Testquellen von FFmpeg).
#   sh erzeuge-av.sh ZIELSYSTEM AUSGABE
# ZIELSYSTEM ist das Buildroot-Zielverzeichnis; dessen ffmpeg laeuft ueber den musl-Lader, wenn der Bauhost
# dieselbe Architektur hat. Jede Datei hat einen eigenen, erkennbaren Ton, damit die Abnahme am Tonausgang
# nachweisen kann, welche Datei wirklich dekodiert wurde.
set -eu
ZS=$1
AUS=$2
mkdir -p "$AUS"
# Fremde Zielarchitektur (z. B. aarch64 auf einem x86-Bauhost): ffmpeg des Zielsystems laeuft hier nicht.
# Dann die Dateien aus einem x86-Bau desselben Quellstands uebernehmen (Daten, unabhaengig von der Architektur).
if [ -n "${TVS_MEDIEN_QUELLE:-}" ]; then
	for d in film-mpeg4-aac.mp4 clip-mjpeg-mp2.avi musik-flac.flac defekt-abgeschnitten.mp4 nur-untertitel.mkv; do
		cp "$TVS_MEDIEN_QUELLE/$d" "$AUS/$d"
	done
	echo "Testmedien uebernommen aus $TVS_MEDIEN_QUELLE"
	exit 0
fi
LADER=$(ls "$ZS"/lib/ld-musl-*.so.1 2>/dev/null | head -n 1 || true)
ff() {
	if [ -n "$LADER" ]; then
		"$LADER" --library-path "$ZS/lib:$ZS/usr/lib" "$ZS/usr/bin/ffmpeg" "$@"
	else
		"$ZS/usr/bin/ffmpeg" "$@"
	fi
}
VORN="-y -nostdin -loglevel error"
# Ausgabeoptionen: ohne Versionsangaben und Metadaten, ein Faden, damit gleiche Eingaben gleiche Bytes ergeben.
AUSG="-fflags +bitexact -flags:v +bitexact -flags:a +bitexact -map_metadata -1 -threads 1"

# 1. Film: 20 s, 480x270, 25 Bilder/s, MPEG-4 Part 2 + AAC 48 kHz Stereo, 1000 Hz. Index vorne (faststart).
ff $VORN -f lavfi -i "testsrc2=size=480x270:rate=25:duration=20" \
	-f lavfi -i "sine=frequency=1000:sample_rate=48000:duration=20" $AUSG \
	-c:v mpeg4 -q:v 6 -g 25 -bf 0 -c:a aac -b:a 128k -ac 2 -movflags +faststart \
	"$AUS/film-mpeg4-aac.mp4"
# 2. Zweiter Container und Kodierung: AVI mit MJPEG und MP2, 44,1 kHz Mono, 440 Hz (Umrechnung auf die Ausgabe).
ff $VORN -f lavfi -i "testsrc=size=320x180:rate=15:duration=8" \
	-f lavfi -i "sine=frequency=440:sample_rate=44100:duration=8" $AUSG \
	-c:v mjpeg -q:v 5 -pix_fmt yuvj420p -c:a mp2 -b:a 96k -ac 1 \
	"$AUS/clip-mjpeg-mp2.avi"
# 3. Nur Ton: FLAC 48 kHz Stereo, 660 Hz.
ff $VORN -f lavfi -i "sine=frequency=660:sample_rate=48000:duration=10" $AUSG -ac 2 -c:a flac "$AUS/musik-flac.flac"
# 4. Defekt: der Film, nach gut einem Drittel abgeschnitten (Kopf gueltig, Daten enden vorzeitig).
groesse=$(wc -c < "$AUS/film-mpeg4-aac.mp4")
head -c $((groesse * 35 / 100)) "$AUS/film-mpeg4-aac.mp4" > "$AUS/defekt-abgeschnitten.mp4"
# 5. Nicht unterstuetzt: Matroska nur mit Untertitelspur.
printf '1\n00:00:00,000 --> 00:00:05,000\nNur Untertitel, kein Bild und kein Ton\n\n' > "$AUS/untertitel.srt"
ff $VORN -i "$AUS/untertitel.srt" $AUSG -c:s srt "$AUS/nur-untertitel.mkv"
rm -f "$AUS/untertitel.srt"
ls -l "$AUS"
