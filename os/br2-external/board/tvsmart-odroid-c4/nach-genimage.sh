#!/bin/sh
# Nach genimage (ODROID-C4):
#  1. Mindestzaehler zweimal in den unpartitionierten Bereich von disk.img (3 MiB, 3,5 MiB)
#  2. Pruefen: Bootloaderbereich (Sektor 1 bis 3 MiB) leer, erste Partition bei 4 MiB, Bytes 0-439 des MBR leer
#  3. Installationsmedium fuer einen USB-Stick (wie qemu-aarch64, installation-medium.sh)
# Der Amlogic-Bootloader fehlt in disk.img absichtlich (fip-einsetzen.sh, nach gesonderter Freigabe).
set -e
BOARD_DIR=$(cd "$(dirname "$0")" && pwd)
MIB=1048576
D="$BINARIES_DIR/disk.img"
dd if="$BINARIES_DIR/sicher.block" of="$D" bs=1024 seek=3072 conv=notrunc 2>/dev/null
dd if="$BINARIES_DIR/sicher.block" of="$D" bs=1024 seek=3584 conv=notrunc 2>/dev/null
leer() { [ "$(dd if="$D" bs=1 skip="$1" count="$2" 2>/dev/null | tr -d '\000' | wc -c)" = 0 ]; }
leer 0 440 || { echo "MBR-Bootcode nicht leer"; exit 1; }
leer 512 $((3 * MIB - 512)) || { echo "Bootloaderbereich nicht leer"; exit 1; }
python3 -I "$BOARD_DIR/../../../bauhost/mbr.py" liste "$D" | grep -q '^p1 start=8192 ' \
	|| { echo "erste Partition nicht bei 4 MiB"; python3 -I "$BOARD_DIR/../../../bauhost/mbr.py" liste "$D"; exit 1; }
for k in 3072 3584; do
	dd if="$D" bs=1024 skip=$k count=1 2>/dev/null | cmp -s - "$BINARIES_DIR/sicher.block" || { echo "Zaehlerkopie bei $k KiB fehlt"; exit 1; }
done
{
	echo "bootloader=fehlt (Amlogic-FIP nicht im Projekt, fip-einsetzen.sh)"
	echo "sicher_kopie1_bytes=$((3 * MIB)) sicher_kopie2_bytes=$((3 * MIB + 512 * 1024))"
	python3 -I "$BOARD_DIR/../../../bauhost/mbr.py" liste "$D"
} > "$BINARIES_DIR/disk.werte"
U=$(ls -d "$BUILD_DIR"/uboot-*/tools 2>/dev/null | head -n 1)
TVS_UBOOT_WERKZEUGE=$U TVS_DTC_ORDNER=$HOST_DIR/bin sh "$BOARD_DIR/../../../bauhost/installation-medium.sh" "$BINARIES_DIR" \
	"$BINARIES_DIR/installation.img" "${TVS_SYSTEM_VERSION:-0.8.0}" "${TVS_SYSTEM_FOLGE:-800}" gut > "$BINARIES_DIR/installation.werte"
cat "$BINARIES_DIR/disk.werte" "$BINARIES_DIR/installation.werte"
