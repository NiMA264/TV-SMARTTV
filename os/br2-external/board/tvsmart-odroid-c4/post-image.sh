#!/bin/sh
# Vor genimage (ODROID-C4). Gleiche Schritte wie board/tvsmart-qemu-aarch64/post-image.sh, mit drei Unterschieden:
#  - Devicetree fuer Linux ist tvsmart-odroid-c4.dtb aus dem Kernelbau (nicht aus QEMU)
#  - Mindestzaehler: kein sicher.img (Flash-Bank), sondern ein 1-KiB-Block, den nach-genimage.sh zweimal in den
#    unpartitionierten Bereich der microSD schreibt (3 MiB und 3,5 MiB)
#  - Pruefschluessel der Startkette kommt in den Devicetree von U-Boot selbst (u-boot-tvs.dtb), daraus entsteht
#    u-boot-tvs.bin = u-boot-nodtb.bin + u-boot-tvs.dtb. Das ist BL33; der bootfaehige Amlogic-Bootloader entsteht
#    daraus erst mit den Amlogic-Startbausteinen (fip-einsetzen.sh, nicht Teil dieses Baus).
# Die Liste der Programme im Wiederherstellungssystem ist dieselbe wie im Emulatorprofil (test/c4-bsp.test.js).
set -e
BOARD_DIR=$(cd "$(dirname "$0")" && pwd)
Q=$BOARD_DIR/../tvsmart-qemu-aarch64
MIB=1048576

block() {  # block TEXTDATEI AUSGABE (Format der Bootsteuerung, wie qemu-aarch64)
	n=$(wc -c < "$1")
	{ cat "$1"; head -c $((895 - n)) /dev/zero | tr '\000' '#'; printf '\n'; } > "$2"
	printf 'pruef=%s\n' "$(sha256sum "$2" | cut -c1-64)" > "$2.pruef"
	m=$(wc -c < "$2.pruef")
	{ cat "$2.pruef"; head -c $((127 - m)) /dev/zero | tr '\000' '#'; printf '\n'; } >> "$2"
	rm -f "$2.pruef"
	[ "$(wc -c < "$2")" = 1024 ]
}

ARBEIT="$BINARIES_DIR/c4-arbeit"
rm -rf "$ARBEIT"; mkdir -p "$ARBEIT"

# ---------- 1. Steuerpartition ----------
ROH="$BINARIES_DIR/steuerung.roh"
head -c $MIB /dev/zero > "$ROH"
printf 'tvs_env=1\naktiv=A\ngut_A=1\n' > "$ARBEIT/text"
block "$ARBEIT/text" "$ARBEIT/block"
dd if="$ARBEIT/block" of="$ROH" bs=512 seek=0 conv=notrunc 2>/dev/null
dd if="$ARBEIT/block" of="$ROH" bs=512 seek=64 conv=notrunc 2>/dev/null
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$ROH"

# ---------- 2. Mindestzaehler (1 KiB, Zaehler anfangs 0) ----------
printf 'tvs_sicher=1\ntvs_minfolge=0\ntvs_minwh=0\n' > "$ARBEIT/sicher"
block "$ARBEIT/sicher" "$BINARIES_DIR/sicher.block"
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$BINARIES_DIR/sicher.block"

# ---------- 3. Devicetree fuer Linux ----------
[ -s "$BINARIES_DIR/tvsmart-odroid-c4.dtb" ] || { echo "tvsmart-odroid-c4.dtb fehlt (Kernelbau)"; exit 1; }
cp "$BINARIES_DIR/tvsmart-odroid-c4.dtb" "$BINARIES_DIR/linux.dtb"
"$HOST_DIR/bin/dtc" -q -I dtb -O dts "$BINARIES_DIR/linux.dtb" > "$ARBEIT/linux.dts"
grep -q 'amlogic,sm1-vdec' "$ARBEIT/linux.dts" || { echo "Devicetree ohne Videodekoder"; exit 1; }

# ---------- 4. Systempartition A ----------
SCHLUESSEL=${TVS_STARTSCHLUESSEL:-/opt/tvsmart/schluessel/start}
MKIMAGE=$(ls "$BUILD_DIR"/uboot-*/tools/mkimage 2>/dev/null | head -n 1)
[ -x "$MKIMAGE" ] || { echo "mkimage aus dem U-Boot-Bau fehlt"; exit 1; }
FOLGE=${TVS_SYSTEM_FOLGE:-800}
FOLGE_MIN=${TVS_SYSTEM_FOLGE_MIN:-$((FOLGE - 1))}
gzip -9 -n -c "$BINARIES_DIR/Image" > "$ARBEIT/Image.gz"
echo "kernel_image_bytes=$(wc -c < "$BINARIES_DIR/Image") kernel_gz_bytes=$(wc -c < "$ARBEIT/Image.gz")" > "$BINARIES_DIR/kernel.werte"
MKIMAGE=$MKIMAGE TVS_DTC_ORDNER=$HOST_DIR/bin TVS_ROLLE=system TVS_ITS=$BOARD_DIR/tvs.its sh "$Q/slot-bauen.sh" \
	"$BINARIES_DIR/rootfs.ext2" "$ARBEIT/Image.gz" "$BINARIES_DIR/linux.dtb" "${TVS_SYSTEM_VERSION:-0.8.0}" "$FOLGE" "$FOLGE_MIN" \
	"$SCHLUESSEL" "$BINARIES_DIR/system.img" > "$BINARIES_DIR/system.werte"
mv -f "$BINARIES_DIR/system.img.itb" "$BINARIES_DIR/tvs.itb"

# ---------- 5. Datenpartition und Wiederherstellungssystem (gemeinsam mit RockPro64, wie qemu-aarch64) ----------
MKIMAGE=$MKIMAGE SCHLUESSEL=$SCHLUESSEL FOLGE=$FOLGE FOLGE_MIN=$FOLGE_MIN sh "$BOARD_DIR/../tvsmart-arm64-gemeinsam/wiederherstellung-bauen.sh" \
	"$ARBEIT" "$ARBEIT/Image.gz" "$BINARIES_DIR/linux.dtb" "$BOARD_DIR/tvs.its"

# ---------- 6. U-Boot mit Pruefschluessel (BL33) ----------
UB=$(dirname "$MKIMAGE")/..
for f in u-boot-nodtb.bin u-boot.dtb u-boot.bin; do [ -s "$UB/$f" ] || { echo "U-Boot: $f fehlt"; exit 1; }; done
# Annahme pruefen: u-boot.bin ist u-boot-nodtb.bin gefolgt vom Devicetree (CONFIG_OF_SEPARATE)
cat "$UB/u-boot-nodtb.bin" "$UB/u-boot.dtb" | cmp -s - "$UB/u-boot.bin" \
	|| { echo "u-boot.bin ist nicht u-boot-nodtb.bin + u-boot.dtb"; exit 1; }
cp "$UB/u-boot.dtb" "$BINARIES_DIR/u-boot-tvs.dtb"
cp "$BINARIES_DIR/tvs.itb" "$ARBEIT/kopie.itb"
PATH=$HOST_DIR/bin:$PATH "$MKIMAGE" -F -k "$SCHLUESSEL" -K "$BINARIES_DIR/u-boot-tvs.dtb" -r "$ARBEIT/kopie.itb" > /dev/null
CHECK=$(dirname "$MKIMAGE")/fit_check_sign
for f in "$BINARIES_DIR/tvs.itb" "$ARBEIT/wiederherstellung.itb"; do
	"$CHECK" -f "$f" -k "$BINARIES_DIR/u-boot-tvs.dtb" -c tvs > "$ARBEIT/pruefung.txt" 2>&1 \
		|| { cat "$ARBEIT/pruefung.txt"; echo "FIT $f nicht gegen den Schluessel in u-boot-tvs.dtb pruefbar"; exit 1; }
done
"$HOST_DIR/bin/dtc" -q -I dtb -O dts "$BINARIES_DIR/u-boot-tvs.dtb" | grep -q 'required = "conf"' \
	|| { echo "Schluessel ohne required = conf"; exit 1; }
cat "$UB/u-boot-nodtb.bin" "$BINARIES_DIR/u-boot-tvs.dtb" > "$BINARIES_DIR/u-boot-tvs.bin"
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$BINARIES_DIR/u-boot-tvs.dtb" "$BINARIES_DIR/u-boot-tvs.bin" "$BINARIES_DIR/tvs.itb" \
	"$BINARIES_DIR/system.img" "$BINARIES_DIR/wiederherstellung.img" "$BINARIES_DIR/linux.dtb"
rm -rf "$ARBEIT"
