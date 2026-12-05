#!/bin/sh
# Nach genimage (RockPro64): Mindestzaehler eintragen und den Aufbau der microSD offline pruefen:
#   idbloader bei 32 KiB, u-boot.itb bei 8 MiB bytegleich; Zaehler bei 3 / 3,5 MiB; alle Luecken leer;
#   keine Ueberschneidung mit MBR (Sektor 0) und erster Partition (16 MiB); danach Installationsmedium.
set -e
BOARD_DIR=$(cd "$(dirname "$0")" && pwd)
MIB=1048576
D="$BINARIES_DIR/disk.img"
dd if="$BINARIES_DIR/sicher.block" of="$D" bs=1024 seek=3072 conv=notrunc 2>/dev/null
dd if="$BINARIES_DIR/sicher.block" of="$D" bs=1024 seek=3584 conv=notrunc 2>/dev/null
python3 -I - "$D" "$BINARIES_DIR/idbloader.img" "$BINARIES_DIR/u-boot.itb" "$BINARIES_DIR/sicher.block" <<'EOF' > "$BINARIES_DIR/disk.werte"
import sys
MIB = 1 << 20
d, idb, itb, sicher = (open(p, 'rb').read() for p in sys.argv[1:5])
def fehler(t): sys.exit('Abbild: ' + t)
bereiche = [('mbr', 0, 512), ('idbloader', 32 * 1024, len(idb)), ('zaehler1', 3 * MIB, 1024),
            ('zaehler2', 3 * MIB + 512 * 1024, 1024), ('u-boot.itb', 8 * MIB, len(itb))]
for a, b in zip(bereiche, bereiche[1:]):
    if a[1] + a[2] > b[1]:
        fehler(f'{a[0]} ({a[1]}+{a[2]}) ueberschneidet {b[0]} ({b[1]})')
if 8 * MIB + len(itb) > 16 * MIB:
    fehler('u-boot.itb reicht in die erste Partition')
if d[32 * 1024:32 * 1024 + len(idb)] != idb: fehler('idbloader nicht bei 32 KiB')
if d[8 * MIB:8 * MIB + len(itb)] != itb: fehler('u-boot.itb nicht bei 8 MiB')
for o in (3 * MIB, 3 * MIB + 512 * 1024):
    if d[o:o + 1024] != sicher: fehler(f'Zaehlerkopie bei {o} fehlt')
luecken = [(512, 32 * 1024), (32 * 1024 + len(idb), 3 * MIB), (3 * MIB + 1024, 3 * MIB + 512 * 1024),
           (3 * MIB + 512 * 1024 + 1024, 8 * MIB), (8 * MIB + len(itb), 16 * MIB)]
for a, b in luecken:
    if any(d[a:b]): fehler(f'Luecke {a}-{b} nicht leer')
if d[510:512] != b'\x55\xaa': fehler('keine MBR-Kennung')
import struct
starts = [struct.unpack_from('<I', d, 446 + 16 * i + 8)[0] for i in range(4)]
if starts[0] != 16 * MIB // 512: fehler(f'erste Partition bei Sektor {starts[0]} statt 32768')
if min(s for s in starts if s) < 16 * MIB // 512: fehler('Partition vor 16 MiB')
print('bootloader=idbloader@32KiB u-boot.itb@8MiB')
print(f'idbloader_bytes={len(idb)} u_boot_itb_bytes={len(itb)} luecken_leer=ja erste_partition_sektor={starts[0]}')
print('sicher_kopie1_bytes=3145728 sicher_kopie2_bytes=3670016')
EOF
python3 -I "$BOARD_DIR/../../../bauhost/mbr.py" liste "$D" >> "$BINARIES_DIR/disk.werte"
U=$(ls -d "$BUILD_DIR"/uboot-*/tools 2>/dev/null | head -n 1)
TVS_UBOOT_WERKZEUGE=$U TVS_DTC_ORDNER=$HOST_DIR/bin sh "$BOARD_DIR/../../../bauhost/installation-medium.sh" "$BINARIES_DIR" \
	"$BINARIES_DIR/installation.img" "${TVS_SYSTEM_VERSION:-0.8.0}" "${TVS_SYSTEM_FOLGE:-800}" gut > "$BINARIES_DIR/installation.werte"
cat "$BINARIES_DIR/disk.werte" "$BINARIES_DIR/installation.werte" "$BINARIES_DIR/bootkette.werte"
