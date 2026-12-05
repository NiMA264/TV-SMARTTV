#!/bin/sh
# Vor genimage (RockPro64): Steuerpartition, Mindestzaehler, Systemslot, Wiederherstellung (wie ODROID-C4) und
# Pruefung der Bootkette:
#  - kein externer DDR-Initialisierer: CONFIG_ROCKCHIP_EXTERNAL_TPL aus, TPL aus Quellen gebaut, und der TPL aus dem
#    U-Boot-Bau steckt Byte fuer Byte in idbloader.img
#  - oeffentlicher Pruefschluessel im Devicetree von U-Boot (required = "conf"), FIT dagegen geprueft
#  - TF-A BL31: mit TF-A in der Konfiguration Pflicht und Byte fuer Byte in u-boot.itb geprueft, ohne HDCP-Anteil;
#    ohne TF-A (alter Offline-Bau) als fehlend gemeldet, u-boot.itb dann nicht startfaehig -> bootkette.werte
set -e
BOARD_DIR=$(cd "$(dirname "$0")" && pwd)
Q=$BOARD_DIR/../tvsmart-qemu-aarch64
MIB=1048576
block() {
	n=$(wc -c < "$1")
	{ cat "$1"; head -c $((895 - n)) /dev/zero | tr '\000' '#'; printf '\n'; } > "$2"
	printf 'pruef=%s\n' "$(sha256sum "$2" | cut -c1-64)" > "$2.pruef"
	m=$(wc -c < "$2.pruef")
	{ cat "$2.pruef"; head -c $((127 - m)) /dev/zero | tr '\000' '#'; printf '\n'; } >> "$2"
	rm -f "$2.pruef"
	[ "$(wc -c < "$2")" = 1024 ]
}
ARBEIT="$BINARIES_DIR/rp64-arbeit"
rm -rf "$ARBEIT"; mkdir -p "$ARBEIT"

# ---------- 1. Steuerpartition, 2. Mindestzaehler ----------
ROH="$BINARIES_DIR/steuerung.roh"
head -c $MIB /dev/zero > "$ROH"
printf 'tvs_env=1\naktiv=A\ngut_A=1\n' > "$ARBEIT/text"
block "$ARBEIT/text" "$ARBEIT/block"
dd if="$ARBEIT/block" of="$ROH" bs=512 seek=0 conv=notrunc 2>/dev/null
dd if="$ARBEIT/block" of="$ROH" bs=512 seek=64 conv=notrunc 2>/dev/null
printf 'tvs_sicher=1\ntvs_minfolge=0\ntvs_minwh=0\n' > "$ARBEIT/sicher"
block "$ARBEIT/sicher" "$BINARIES_DIR/sicher.block"
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$ROH" "$BINARIES_DIR/sicher.block"

# ---------- 3. Devicetree fuer Linux ----------
[ -s "$BINARIES_DIR/tvsmart-rockpro64.dtb" ] || { echo "tvsmart-rockpro64.dtb fehlt (Kernelbau)"; exit 1; }
cp "$BINARIES_DIR/tvsmart-rockpro64.dtb" "$BINARIES_DIR/linux.dtb"
"$HOST_DIR/bin/dtc" -q -I dtb -O dts "$BINARIES_DIR/linux.dtb" > "$ARBEIT/linux.dts"
for c in rockchip,rk3399-vdec rockchip,rk3399-vpu gpio-ir-receiver rc-odroid; do
	grep -q "$c" "$ARBEIT/linux.dts" || { echo "Devicetree ohne $c"; exit 1; }
done

# ---------- 4. Systempartition A ----------
SCHLUESSEL=${TVS_STARTSCHLUESSEL:-/opt/tvsmart/schluessel/start}
UB=$(ls -d "$BUILD_DIR"/uboot-[0-9]* 2>/dev/null | head -n 1)
MKIMAGE=$UB/tools/mkimage
[ -x "$MKIMAGE" ] || { echo "mkimage aus dem U-Boot-Bau fehlt"; exit 1; }
FOLGE=${TVS_SYSTEM_FOLGE:-800}
FOLGE_MIN=${TVS_SYSTEM_FOLGE_MIN:-$((FOLGE - 1))}
gzip -9 -n -c "$BINARIES_DIR/Image" > "$ARBEIT/Image.gz"
echo "kernel_image_bytes=$(wc -c < "$BINARIES_DIR/Image") kernel_gz_bytes=$(wc -c < "$ARBEIT/Image.gz")" > "$BINARIES_DIR/kernel.werte"
MKIMAGE=$MKIMAGE TVS_DTC_ORDNER=$HOST_DIR/bin TVS_ROLLE=system TVS_ITS=$BOARD_DIR/tvs.its sh "$Q/slot-bauen.sh" \
	"$BINARIES_DIR/rootfs.ext2" "$ARBEIT/Image.gz" "$BINARIES_DIR/linux.dtb" "${TVS_SYSTEM_VERSION:-0.8.0}" "$FOLGE" "$FOLGE_MIN" \
	"$SCHLUESSEL" "$BINARIES_DIR/system.img" > "$BINARIES_DIR/system.werte"
mv -f "$BINARIES_DIR/system.img.itb" "$BINARIES_DIR/tvs.itb"

# ---------- 5. Datenpartition und Wiederherstellungssystem ----------
MKIMAGE=$MKIMAGE SCHLUESSEL=$SCHLUESSEL FOLGE=$FOLGE FOLGE_MIN=$FOLGE_MIN sh "$BOARD_DIR/../tvsmart-arm64-gemeinsam/wiederherstellung-bauen.sh" \
	"$ARBEIT" "$ARBEIT/Image.gz" "$BINARIES_DIR/linux.dtb" "$BOARD_DIR/tvs.its"

# ---------- 6. Bootkette pruefen ----------
C=$UB/.config
grep -qx 'CONFIG_TPL=y' "$C" || { echo "TPL nicht aus Quellen gebaut"; exit 1; }
! grep -qx 'CONFIG_ROCKCHIP_EXTERNAL_TPL=y' "$C" || { echo "externer DDR-Initialisierer (ROCKCHIP_EXTERNAL_TPL) eingeschaltet"; exit 1; }
grep -qx 'CONFIG_RAM_ROCKCHIP_LPDDR4=y' "$C" || { echo "LPDDR4-Initialisierung aus Quellen fehlt"; exit 1; }
SEKTOR=$(sed -n 's/^CONFIG_SYS_MMCSD_RAW_MODE_U_BOOT_SECTOR=//p' "$C")
[ "$((SEKTOR))" = $((0x4000)) ] || { echo "u-boot.itb-Sektor $SEKTOR statt 0x4000 (genimage.cfg)"; exit 1; }
for f in idbloader.img u-boot.itb; do [ -s "$BINARIES_DIR/$f" ] || { echo "$f fehlt"; exit 1; }; done
[ -s "$UB/tpl/u-boot-tpl.bin" ] && [ -s "$UB/spl/u-boot-spl.bin" ] || { echo "TPL/SPL aus dem Bau fehlen"; exit 1; }
python3 -I - "$BINARIES_DIR/idbloader.img" "$UB/tpl/u-boot-tpl.bin" "$UB/spl/u-boot-spl.bin" <<'EOF'
import sys
idb, tpl, spl = (open(p, 'rb').read() for p in sys.argv[1:4])
# Zusammensetzung vollstaendig erklaeren (kein fremder DDR-Initialisierer, kein unbekannter Inhalt), Bau 3 gemessen:
#   0..2047     Kopf von mkimage -T rksd (RC4-kodiert, erzeugt beim Bau)
#   2048..      TPL aus dem eigenen Bau; mkimage ersetzt dessen erste 4 Byte durch die SoC-Kennung "RK33"
#   danach      Nullen bis zum SPL, SPL aus dem eigenen Bau vollstaendig, danach nur Nullen
if idb[2048:2052] != b'RK33':
    sys.exit('idbloader: keine Kennung RK33 bei 2048')
if idb[2052:2048 + len(tpl)] != tpl[4:]:
    sys.exit('tpl aus dem Bau nicht im idbloader.img')
s = idb.find(spl, 2048 + len(tpl))
if s < 0:
    sys.exit('spl aus dem Bau nicht im idbloader.img')
if any(idb[2048 + len(tpl):s]) or any(idb[s + len(spl):]):
    sys.exit('idbloader enthaelt unerklaerte Bytes neben TPL und SPL')
print(f'idbloader_bytes={len(idb)} kopf_bytes=2048 tpl_bytes={len(tpl)} spl_bei={s} spl_bytes={len(spl)} tpl_spl_aus_quellen=ja rest=null')
EOF
"$HOST_DIR/bin/dtc" -q -I dtb -O dts "$UB/u-boot.dtb" > "$ARBEIT/u-boot.dts"
grep -q 'key-tvs-start' "$ARBEIT/u-boot.dts" && grep -q 'required = "conf"' "$ARBEIT/u-boot.dts" \
	|| { echo "Pruefschluessel fehlt im U-Boot-Devicetree"; exit 1; }
for f in "$BINARIES_DIR/tvs.itb" "$ARBEIT/wiederherstellung.itb"; do
	"$UB/tools/fit_check_sign" -f "$f" -k "$UB/u-boot.dtb" -c tvs > "$ARBEIT/pruefung.txt" 2>&1 \
		|| { cat "$ARBEIT/pruefung.txt"; echo "FIT $f nicht gegen den Schluessel in u-boot.dtb pruefbar"; exit 1; }
done
"$UB/tools/dumpimage" -l "$BINARIES_DIR/u-boot.itb" > "$ARBEIT/itb.txt" 2>&1 || true
if grep -qx 'BR2_TARGET_ARM_TRUSTED_FIRMWARE=y' "$BR2_CONFIG"; then
	# Mit TF-A in der Konfiguration ist BL31 Pflicht: jedes ladbare Segment von bl31.elf steckt Byte fuer Byte in
	# u-boot.itb, kein HDCP-Anteil (hdcp.bin nur mit PLAT_RK_DP_HDCP) und kein BINMAN_ALLOW_MISSING.
	[ -s "$BINARIES_DIR/bl31.elf" ] || { echo "bl31.elf fehlt trotz TF-A in der Konfiguration"; exit 1; }
	grep -q 'atf' "$ARBEIT/itb.txt" || { echo "u-boot.itb ohne atf-Teil"; exit 1; }
	! grep -q 'BINMAN_ALLOW_MISSING' "$BR2_CONFIG" || { echo "BINMAN_ALLOW_MISSING in der Konfiguration"; exit 1; }
	! grep -qi 'hdcp' "$BINARIES_DIR/bl31.elf" || { echo "bl31.elf enthaelt HDCP-Anteile (PLAT_RK_DP_HDCP)"; exit 1; }
	python3 -I - "$BINARIES_DIR/bl31.elf" "$BINARIES_DIR/u-boot.itb" > "$ARBEIT/bl31.txt" <<'EOF'
import struct, sys
elf, itb = (open(p, 'rb').read() for p in sys.argv[1:3])
if elf[:4] != b'\x7fELF' or elf[4] != 2:
    sys.exit('bl31.elf ist kein ELF64')
phoff, = struct.unpack_from('<Q', elf, 0x20)
phentsize, phnum = struct.unpack_from('<HH', elf, 0x36)
n = 0
for i in range(phnum):
    typ, flags, off, vaddr, paddr, filesz, memsz, align = struct.unpack_from('<IIQQQQQQ', elf, phoff + i * phentsize)
    if typ != 1 or filesz == 0:
        continue
    if itb.find(elf[off:off + filesz]) < 0:
        sys.exit(f'bl31-Segment bei 0x{vaddr:x} ({filesz} B) nicht in u-boot.itb')
    n += 1
    print(f'segment=0x{vaddr:x} bytes={filesz} in_u_boot_itb=ja')
if n == 0:
    sys.exit('bl31.elf ohne ladbare Segmente')
print(f'bl31_segmente={n}')
EOF
	bl31="aus TF-A-Quellbau v2.14, in u-boot.itb geprueft ($(grep -c '^segment=' "$ARBEIT/bl31.txt") Segmente), ohne HDCP, sha256 $(sha256sum "$BINARIES_DIR/bl31.elf" | cut -c1-64)"
else
	bl31="fehlt (Offline-Bau ohne TF-A; u-boot.itb NICHT startfaehig)"
fi
{
	echo "tpl=U-Boot TPL aus Quellen (RAM_ROCKCHIP_LPDDR4), ROCKCHIP_EXTERNAL_TPL aus"
	echo "spl=U-Boot SPL aus Quellen"
	echo "bl31=$bl31"
	echo "u_boot_itb_sektor=$SEKTOR"
	echo "idbloader_sha256=$(sha256sum "$BINARIES_DIR/idbloader.img" | cut -c1-64)"
	echo "u_boot_itb_sha256=$(sha256sum "$BINARIES_DIR/u-boot.itb" | cut -c1-64)"
	if [ -s "$ARBEIT/bl31.txt" ]; then echo "== bl31"; cat "$ARBEIT/bl31.txt"; fi
	echo "== u-boot.itb"; sed -n '1,60p' "$ARBEIT/itb.txt"
} > "$BINARIES_DIR/bootkette.werte"
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$BINARIES_DIR/tvs.itb" "$BINARIES_DIR/system.img" "$BINARIES_DIR/wiederherstellung.img" \
	"$BINARIES_DIR/linux.dtb"
rm -rf "$ARBEIT"
