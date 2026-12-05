#!/bin/sh
# Pruefstand der TV-Oberflaeche auf dem Bauhost (WSL-Distribution TVSMART-Bau): uebersetzt LVGL (aus dem gebauten
# Emulatorprofil, nur lesend), Oberflaeche und Empfangsschicht, erzeugt die DVB-Testdaten und fuehrt die Ablaeufe aus.
#   sh pruefstand.sh [BILDORDNER]      Bilder als PNG, Ausgabe der Ablaeufe als .log; Exitcode 0 = alle bestanden
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
HIER=$(cd "$(dirname "$0")" && pwd)
OB=$(cd "$HIER/../.." && pwd)
LV=${TVS_LVGL:-/opt/tvsmart/bau/staging/usr/src/lvgl}
ZIEL=${TVS_ZIEL:-/opt/tvsmart/bau/target}
W=${TVS_PRUEFSTAND:-/opt/tvsmart/pruefstand}
AUS=${1:-$W/bilder}
[ -f "$LV/lvgl.h" ] || { echo "not ok - LVGL-Quellen fehlen ($LV), erst das Emulatorprofil bauen"; exit 1; }
[ -f "$ZIEL/usr/share/fonts/dejavu/DejaVuSans.ttf" ] || { echo "not ok - Schrift fehlt in $ZIEL"; exit 1; }
mkdir -p "$W/lvgl" "$AUS"
rm -f "$AUS"/*.png "$AUS"/*.ppm "$AUS"/*.log "$AUS"/senderliste.conf   # eigene Ausgaben des letzten Laufs
CF="-std=gnu11 -O1 -I$HIER -I$LV -DLV_CONF_INCLUDE_SIMPLE -DTVS_ZIEL=$ZIEL"

# LVGL einmal uebersetzen (Zwischenstand bleibt in $W/lvgl)
n=0
for c in $(cd "$LV" && find src -name '*.c' | sort); do
	o="$W/lvgl/$(echo "$c" | tr '/' '_').o"
	[ "$o" -nt "$LV/$c" ] && [ "$o" -nt "$HIER/lv_conf.h" ] && [ "$o" -nt "$OB/lv_conf.h" ] && continue
	echo "$c $o"
	n=$((n + 1))
done > "$W/neu.txt"
if [ -s "$W/neu.txt" ]; then
	xargs -P 8 -L 1 sh -c "gcc $CF -w -c -o \"\$1\" \"$LV/\$0\"" < "$W/neu.txt" || { echo "not ok - LVGL uebersetzen"; exit 1; }
fi
echo "ok - LVGL 9 ($(ls "$W/lvgl" | wc -l) Dateien, $n neu)"

# Oberflaeche wie im Abbild mit -Wall -Wextra. Neue Dateien (fernsehen.c, empfang/) muessen warnungsfrei sein;
# bekannte aeltere Warnungen (LVGL-Hinweis LV_COLOR_DEPTH, Kuerzungen in ansichten.c) werden nur aufgefuehrt.
if gcc $CF -I"$OB" -Wall -Wextra -Wno-unused-parameter -Wno-cpp -o "$W/pruefstand" "$HIER/pruefstand.c" "$OB/app/ansichten.c" \
	"$OB/app/texte.c" "$OB/app/einstellungen.c" "$OB/hal/profil.c" "$OB"/empfang/*.c "$W"/lvgl/*.o -lm -lpthread 2> "$W/uebersetzen.log"; then
	neu=$(grep -E '(fernsehen\.c|/empfang/[a-z_]+\.[ch]):[0-9]+:[0-9]+: (warning|error)' "$W/uebersetzen.log" | wc -l)
	alt=$(grep -cE ': warning:' "$W/uebersetzen.log")
	if [ "$neu" = 0 ]; then echo "ok - Oberflaeche mit Empfangsschicht uebersetzt, neue Dateien ohne Warnung (aeltere Warnungen: $alt)"
	else echo "not ok - $neu Warnungen in fernsehen.c/empfang"; grep -E 'fernsehen\.c|/empfang/' "$W/uebersetzen.log"; exit 1; fi
	grep -E ': warning:' "$W/uebersetzen.log" | sed 's/^/# aeltere Warnung: /'
else
	echo "not ok - Oberflaeche uebersetzen"; cat "$W/uebersetzen.log"; exit 1
fi

D=$(mktemp -d)
python3 -I "$OB/medien/erzeuge-dvb.py" "$D/empfang" > /dev/null || { echo "not ok - Testdaten"; exit 1; }
basis() {
	printf 'name=pruefstand\nklasse=pruefstand\n'
	sed -n -e '/^taste\./p' "$OB/../br2-external/board/tvsmart-qemu/rootfs-overlay/etc/tvs/profil.conf"
}
{ basis; printf 'empfang=simuliert\nempfang.ort=%s/empfang\nempfang.warte_sperre_ms=20\nempfang.warte_tabelle_ms=800\nempfang.start.satellit=11494000\nempfang.start.kabel=114000\n' "$D"; } > "$D/profil-sim.conf"
{ basis; printf 'empfang=keins\n'; } > "$D/profil-keins.conf"

erg=0
lauf() {  # NAME PROFIL DATEN
	"$W/pruefstand" "$2" "$3" "$AUS" < "$HIER/ablauf-$1.txt" > "$AUS/$1.log" 2>&1
	r=$?
	grep '^PRUEF:' "$AUS/$1.log" | sed 's/^/# /'
	if [ $r = 0 ]; then echo "ok - Ablauf $1"; else echo "not ok - Ablauf $1"; erg=1; fi
}
lauf fernsehen "$D/profil-sim.conf" "$D/daten"
lauf neustart "$D/profil-sim.conf" "$D/daten"
# Hauptdatei beschaedigen (ein Zeichen eines Sendernamens), die Sicherung muss greifen
sed -i '0,/TVS Zwei/s//TVS Zwex/' "$D/daten/senderliste.conf"
lauf beschaedigt "$D/profil-sim.conf" "$D/daten"
lauf ohne-tuner "$D/profil-keins.conf" "$D/daten-keins"
cp "$D/daten/senderliste.conf" "$AUS/senderliste.conf" 2>/dev/null

# Varianten der Testanlage (Kopien im eigenen Zwischenordner): Signal weg, Tuner nur DVB-T/T2, Beschreibung defekt
variante() {  # NAME SED-AUSDRUCK|anhaengen TEXT
	cp -r "$D/empfang" "$D/empfang-$1"
	if [ "$2" = anhaengen ]; then printf '%s\n' "$3" >> "$D/empfang-$1/anlage.conf"; else sed -i "$2" "$D/empfang-$1/anlage.conf"; fi
	sed "s|^empfang.ort=.*|empfang.ort=$D/empfang-$1|" "$D/profil-sim.conf" > "$D/profil-$1.conf"
}
variante kein-signal 's/^tp \(\([^ ]* \)\{8\}\)[0-9][0-9]* /tp \10 /'
variante nur-antenne 's/^systeme .*/systeme dvbt dvbt2/'
variante tuner-defekt anhaengen 'unbekannte zeile'
cp -r "$D/daten" "$D/daten-kein-signal"
rm -f "$D/daten-kein-signal/letzter-sender"
lauf kein-signal "$D/profil-kein-signal.conf" "$D/daten-kein-signal"
lauf nur-antenne "$D/profil-nur-antenne.conf" "$D/daten-nur-antenne"
lauf tuner-defekt "$D/profil-tuner-defekt.conf" "$D/daten-tuner-defekt"

# Bilder nach PNG (Python, ohne Zusatzpakete)
python3 -I - "$AUS" <<'PY'
import os, struct, sys, zlib
ordner = sys.argv[1]
for name in sorted(os.listdir(ordner)):
    if not name.endswith('.ppm'):
        continue
    with open(os.path.join(ordner, name), 'rb') as f:
        kopf = f.readline(); groesse = f.readline(); f.readline(); daten = f.read()
    b, h = map(int, groesse.split())
    roh = b''.join(b'\x00' + daten[y * b * 3:(y + 1) * b * 3] for y in range(h))
    def block(typ, inhalt):
        return struct.pack('>I', len(inhalt)) + typ + inhalt + struct.pack('>I', zlib.crc32(typ + inhalt) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n' + block(b'IHDR', struct.pack('>IIBBBBB', b, h, 8, 2, 0, 0, 0)) + \
          block(b'IDAT', zlib.compress(roh, 9)) + block(b'IEND', b'')
    with open(os.path.join(ordner, name[:-4] + '.png'), 'wb') as f:
        f.write(png)
    os.remove(os.path.join(ordner, name))
PY
echo "# Bilder: $(ls "$AUS"/*.png 2>/dev/null | wc -l) PNG in $AUS"
rm -rf "$D"
exit $erg
