#!/bin/sh
# Erzeugt das Installationsmedium (installation.img, ab S3, qemu-aarch64) aus den Abbildern eines Baus:
#   Partition 1  Wiederherstellungssystem (Slot-Format, signiertes FIT ab 10 MiB; U-Boot startet es, wenn intern
#                nichts startfaehig ist)
#   Partition 2  Paket TVS-UPDATE-2, ziel=system: Slot-Abbild fuer Partition A (system.img)
#   Partition 3  Paket TVS-UPDATE-2, ziel=installation: Vorlage der Partitionstabelle (1 MiB, mbr.py vorlage) und
#                Wiederherstellungs-Slot fuer Partition 6 (24 MiB), beides unter einer signierten Pruefsumme
#   sh installation-medium.sh ORDNER AUSGABE.img VERSION FOLGE [ART]
# ORDNER: images/ eines Baus oder dist/os/VERSION/aarch64 (disk.img, system.img, wiederherstellung.img).
# ART (Pruefungen im Emulator; Vorgabe gut):
#   gut                    alles gueltig signiert
#   wh-unsigniert          Partition 1 mit FIT ohne Signatur (U-Boot darf es nicht starten)
#   paket-pruefsumme       Partition 2: ein Byte der Nutzdaten nach dem Signieren veraendert
#   paket-fremd            Partition 2 mit nicht zugelassenem Schluessel signiert
#   vorlage-manipuliert    Partition 3: ein Byte der Tabellenvorlage nach dem Signieren veraendert
#   rueckschritt           Partition 2 gueltig signiert mit Folge 700 (unter dem Mindestzaehler)
# Schluessel: /opt/tvsmart/schluessel (testschluessel.sh), Ed25519 wie update-paket.sh; Signaturen sind
# deterministisch, das Medium ist bei gleicher Eingabe bytegleich.
set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
ORDNER=$1 AUS=$2 VERSION=$3 FOLGE=$4 ART=${5:-gut}
HIER=$(cd "$(dirname "$0")" && pwd)
ORT=${TVS_SCHLUESSELORT:-/opt/tvsmart/schluessel}
MIB=1048576
case "$ART" in gut|wh-unsigniert|paket-pruefsumme|paket-fremd|vorlage-manipuliert|rueckschritt) ;; *) echo "unbekannte Art $ART"; exit 2 ;; esac
for f in disk.img system.img wiederherstellung.img; do [ -f "$ORDNER/$f" ] || { echo "fehlt: $ORDNER/$f"; exit 1; }; done
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT

# Geraet aus dem System (wie update-paket.sh)
dd if="$ORDNER/system.img" of="$T/system.ext4" bs=$MIB count=80 2>/dev/null
GERAET=$(debugfs -R "cat /etc/tvs/bau.conf" "$T/system.ext4" 2>/dev/null | sed -n 's/^geraet=//p')
[ -n "$GERAET" ] || { echo "geraet fehlt in /etc/tvs/bau.conf"; exit 1; }

kennung() { openssl pkey -in "$1" -pubout -outform DER | tail -c 32 | sha256sum | cut -c1-16; }
# paket NUTZDATEN AUSGABE ZIEL FOLGE SCHLUESSEL: Kopf (Manifest + signatur=) im ersten 4-KiB-Block, Nutzdaten ab 1 MiB
paket() {
	bytes=$(wc -c < "$1")
	[ $((bytes % MIB)) -eq 0 ] || { echo "Nutzdaten kein Vielfaches von 1 MiB"; exit 1; }
	[ -r "$5" ] || { echo "Schluessel fehlt: $5 (zuerst testschluessel.sh)"; exit 1; }
	printf 'format=TVS-UPDATE-2\ngeraet=%s\nversion=%s\nfolge=%s\nziel=%s\nbytes=%s\nsha256=%s\nart=%s\nschluessel=%s\n' \
		"$GERAET" "$VERSION" "$4" "$3" "$bytes" "$(sha256sum "$1" | cut -d' ' -f1)" "installation-$ART" "$(kennung "$5")" > "$T/manifest"
	openssl pkeyutl -sign -inkey "$5" -rawin -in "$T/manifest" -out "$T/sig"
	[ "$(wc -c < "$T/sig")" = 64 ] || { echo "Signatur nicht 64 Bytes"; exit 1; }
	{ cat "$T/manifest"; printf 'signatur=%s\n' "$(od -An -tx1 "$T/sig" | tr -d ' \n')"; } > "$T/kopf"
	[ "$(wc -c < "$T/kopf")" -le 4096 ] || { echo "Manifest groesser als 4 KiB"; exit 1; }
	head -c $MIB /dev/zero > "$2"
	dd if="$T/kopf" of="$2" conv=notrunc 2>/dev/null
	cat "$1" >> "$2"
}
kippe() { printf 'X' | dd of="$1" bs=1 seek="$2" conv=notrunc 2>/dev/null; }

# Partition 1: Wiederherstellung (bei wh-unsigniert neu gebaut, FIT ohne Signaturknoten)
cp "$ORDNER/wiederherstellung.img" "$T/p1.img"
if [ "$ART" = wh-unsigniert ]; then
	U=${TVS_UBOOT_WERKZEUGE:-$(ls -d /opt/tvsmart/bau-0.9-aarch64/build/uboot-*/tools /opt/tvsmart/bau-aarch64/build/uboot-*/tools 2>/dev/null | head -n 1)}
	for w in mkimage dumpimage; do [ -x "$U/$w" ] || { echo "$w aus dem U-Boot-Bau fehlt"; exit 1; }; done
	dd if="$ORDNER/wiederherstellung.img" of="$T/wh.ext4" bs=$MIB count=8 2>/dev/null
	dd if="$ORDNER/wiederherstellung.img" of="$T/wh.itb" bs=$MIB skip=10 count=14 2>/dev/null
	"$U/dumpimage" -T flat_dt -p 0 -o "$T/kernel.gz" "$T/wh.itb" >/dev/null
	"$U/dumpimage" -T flat_dt -p 1 -o "$T/linux.dtb" "$T/wh.itb" >/dev/null
	B=$(cd "$HIER/../br2-external/board/tvsmart-qemu-aarch64" && pwd)
	MKIMAGE=$U/mkimage TVS_DTC_ORDNER=${TVS_DTC_ORDNER:-/opt/tvsmart/bau-0.9-aarch64/host/bin} TVS_ROLLE=wiederherstellung \
		TVS_FIT_UNSIGNIERT=1 SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH:-1795564800} \
		sh "$B/slot-bauen.sh" "$T/wh.ext4" "$T/kernel.gz" "$T/linux.dtb" "$VERSION" "$FOLGE" "$((FOLGE - 1))" "$ORT/start" "$T/p1.img" >/dev/null
fi

# Partition 2: System A
F2=$FOLGE; [ "$ART" = rueckschritt ] && F2=700
S2=$ORT/test-update.key; [ "$ART" = paket-fremd ] && S2=$ORT/fremd.key
paket "$ORDNER/system.img" "$T/p2.img" system "$F2" "$S2"
[ "$ART" = paket-pruefsumme ] && kippe "$T/p2.img" $((MIB + 48 * MIB + 4097))

# Partition 3: Tabellenvorlage und Wiederherstellungs-Slot
python3 -I "$HIER/mbr.py" vorlage "$ORDNER/disk.img" "$T/vorlage.bin" >/dev/null
cat "$T/vorlage.bin" "$ORDNER/wiederherstellung.img" > "$T/inst.bin"
paket "$T/inst.bin" "$T/p3.img" installation "$FOLGE" "$ORT/test-update.key"
[ "$ART" = vorlage-manipuliert ] && kippe "$T/p3.img" $((MIB + 4096 + 500))

mkdir -p "$(dirname "$AUS")"
python3 -I "$HIER/mbr.py" medium "$AUS" 0x54565349 "$T/p1.img" "$T/p2.img" "$T/p3.img" >/dev/null
[ -z "${SOURCE_DATE_EPOCH:-}" ] || touch -d "@$SOURCE_DATE_EPOCH" "$AUS"
# Nur der Dateiname: die Zeile landet im Bau als images/installation.werte, ein absoluter Pfad machte sie vom
# Bauordner abhaengig (R1 S3 Lauf 2, 2026-11-28).
echo "installation $(basename "$AUS") art=$ART version=$VERSION folge=$FOLGE folge_system=$F2 geraet=$GERAET sha256=$(sha256sum "$AUS" | cut -d' ' -f1)"
