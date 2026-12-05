#!/bin/sh
# Bild und Ton fuer die simulierte Empfangsanlage: mit dem FFmpeg des Zielsystems (wie erzeuge-av.sh) kodierte
# Elementarstroeme in MPEG-TS, je Dienst unter genau den PIDs, die erzeuge-dvb.py in der PMT angibt. erzeuge-dvb.py
# entfernt die Tabellen von FFmpeg (PAT, PMT, SDT) und setzt eigene SI-Tabellen und DVB-Untertitel ein.
#   sh erzeuge-dvb-av.sh ZIELSYSTEM AUSGABE
# Jede Tonspur hat einen eigenen Ton, damit eine Abnahme am Tonausgang nachweisen kann, welche Spur lief:
#   TVS Eins HD   MPEG-2 1920x1080 25p, Deutsch MP2 1000 Hz, Englisch AC-3 500 Hz
#   TVS Zwei      MPEG-2 720x576 25p, Deutsch MP2 750 Hz
#   TVS Radio Klassik  nur Ton, MP2 660 Hz
#   TVS Pay       MPEG-2 720x576, MP2 300 Hz (erzeuge-dvb.py setzt die Verschluesselungsbits)
set -eu
ZS=$1
AUS=$2
mkdir -p "$AUS"
# Fremde Zielarchitektur: tvs-oberflaeche.mk uebernimmt dann die fertige Testanlage aus dem x86-Bau.
LADER=$(ls "$ZS"/lib/ld-musl-*.so.1 2>/dev/null | head -n 1 || true)
ff() {
	if [ -n "$LADER" ]; then "$LADER" --library-path "$ZS/lib:$ZS/usr/lib" "$ZS/usr/bin/ffmpeg" "$@"
	else "$ZS/usr/bin/ffmpeg" "$@"; fi
}
VORN="-y -nostdin -loglevel error"
AUSG="-fflags +bitexact -flags:v +bitexact -flags:a +bitexact -map_metadata -1 -threads 1"
TS="-f mpegts -mpegts_pmt_start_pid 0x1F00 -mpegts_flags -resend_headers -muxrate 0"
D=6

# TVS Eins HD (SID 0x1001): HD-Bild, zwei Tonspuren
ff $VORN -f lavfi -i "testsrc2=size=1920x1080:rate=25:duration=$D" \
	-f lavfi -i "sine=frequency=1000:sample_rate=48000:duration=$D" \
	-f lavfi -i "sine=frequency=500:sample_rate=48000:duration=$D" $AUSG \
	-map 0:v -map 1:a -map 2:a -c:v mpeg2video -b:v 4M -maxrate 6M -bufsize 2M -g 12 -bf 0 \
	-c:a:0 mp2 -b:a:0 192k -ac:a:0 2 -c:a:1 ac3 -b:a:1 192k -ac:a:1 2 \
	-streamid 0:0x101 -streamid 1:0x102 -streamid 2:0x103 -mpegts_service_id 0x1001 $TS "$AUS/av-1001.ts"
# TVS Zwei (SID 0x1002): SD
ff $VORN -f lavfi -i "testsrc=size=720x576:rate=25:duration=$D" \
	-f lavfi -i "sine=frequency=750:sample_rate=48000:duration=$D" $AUSG \
	-map 0:v -map 1:a -c:v mpeg2video -b:v 2M -g 12 -bf 0 -c:a mp2 -b:a 128k -ac 2 \
	-streamid 0:0x111 -streamid 1:0x112 -mpegts_service_id 0x1002 $TS "$AUS/av-1002.ts"
# TVS Radio Klassik (SID 0x1003): nur Ton
ff $VORN -f lavfi -i "sine=frequency=660:sample_rate=48000:duration=$D" $AUSG \
	-map 0:a -c:a mp2 -b:a 128k -ac 2 -streamid 0:0x121 -mpegts_service_id 0x1003 $TS "$AUS/av-1003.ts"
# TVS Pay (SID 0x1013): wird in erzeuge-dvb.py als verschluesselt markiert
ff $VORN -f lavfi -i "testsrc=size=720x576:rate=25:duration=2" \
	-f lavfi -i "sine=frequency=300:sample_rate=48000:duration=2" $AUSG \
	-map 0:v -map 1:a -c:v mpeg2video -b:v 1M -g 12 -bf 0 -c:a mp2 -b:a 96k -ac 2 \
	-streamid 0:0x221 -streamid 1:0x222 -mpegts_service_id 0x1013 $TS "$AUS/av-1013.ts"
ls -l "$AUS"
