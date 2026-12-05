#!/bin/sh
# Vollstaendiger Bau RockPro64 (0.9.1) MIT TF-A BL31 und GStreamer-Request-Weg, aus einem Git-Export, OHNE Netz
# (Proxy ins Leere), in einem NEUEN, leeren Ausgabeordner. Keine Abweichung von der defconfig (kein
# BINMAN_ALLOW_MISSING). Die arm-none-eabi-Werkzeuge fuer die M0-Firmware entstehen aus lokalen Quellen (Variante B).
#   sh bau-rp64-bl31.sh COMMIT LAUF        (LAUF z. B. 6 -> /opt/tvsmart/bau-0.9.1-rp64-l6)
set -eu
C=$1
N=$2
P=/mnt/f/Projekte/TV-SMARTTV
Q=/opt/tvsmart/quelle-0.9.1-$C
AUS=/opt/tvsmart/bau-0.9.1-rp64-l$N
BR=/opt/tvsmart/buildroot-2026.02.3
L=/mnt/e/DevTools/tvsmart-arbeit/bau-rp64-l$N
VHDX=/mnt/e/DevTools/wsl/TVSMART-Bau/ext4.vhdx
mkdir -p "$L"
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unset PERL_MM_OPT CDPATH
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 ftp_proxy=http://127.0.0.1:9 \
	HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 no_proxy= GIT_ALLOW_PROTOCOL=file
export TVS_SYSTEM_VERSION=0.9.1 TVS_SYSTEM_FOLGE=810
export SOURCE_DATE_EPOCH=1795564800 E2FSPROGS_FAKE_TIME=1795564800 E2FSCK_TIME=1795564800
export TVS_MEDIEN_QUELLE=/opt/tvsmart/bau/target/usr/share/tvs/medien
# Speicherrahmen: VHDX hoechstens 115 GB. Ein vollstaendiger Bau braucht geschaetzt bis 12 GB; Abbruch ab 100 GB.
V=$(stat -c %s "$VHDX")
echo "beginn $(date -u +%FT%TZ) commit=$C lauf=$N offline_mit_tfa vhdx=$V" > "$L/zeiten.txt"
[ "$V" -lt 100000000000 ] || { echo "VHDX $V B: zu wenig Reserve bis 115 GB"; exit 4; }
df -B1 / | tail -1 >> "$L/zeiten.txt"
[ ! -e "$AUS" ] || { echo "Ausgabeordner $AUS existiert schon (kein Ueberschreiben, kein Loeschen)"; exit 5; }
[ -d "$Q" ] || { mkdir -p "$Q"; git -C "$P" archive "$C" | tar -x -C "$Q"; }
make -C "$BR" O="$AUS" BR2_EXTERNAL="$Q/os/br2-external" tvsmart_rockpro64_defconfig > "$L/defconfig.log" 2>&1
grep -E '^(# )?BR2_(TARGET_ARM_TRUSTED_FIRMWARE[A-Z_]*|TARGET_UBOOT_NEEDS_ATF_BL31[A-Z_]*|TARGET_UBOOT_CUSTOM_MAKEOPTS|PACKAGE_HOST_TVS_ARM_NONE_EABI_GCC|PACKAGE_HOST_ARM_GNU_TOOLCHAIN|PACKAGE_GST1_PLUGINS_BAD_PLUGIN_V4L2CODECS|ROOTFS_DEVICE_CREATION_DYNAMIC_EUDEV)[ =]' "$AUS/.config" >> "$L/zeiten.txt"
make -C "$AUS" source > "$L/source.log" 2>&1 || { echo "QUELLEN FEHLEN (Download noetig)"; tail -20 "$L/source.log"; exit 3; }
echo "quellen_vollstaendig $(date -u +%FT%TZ)" >> "$L/zeiten.txt"
make -C "$AUS" > "$L/bau.log" 2>&1 || { echo "BAU FEHLGESCHLAGEN"; tail -60 "$L/bau.log"; exit 1; }
echo "ende $(date -u +%FT%TZ)" >> "$L/zeiten.txt"
df -B1 / | tail -1 >> "$L/zeiten.txt"
du -sb "$AUS" >> "$L/zeiten.txt"
echo "vhdx_nachher=$(stat -c %s "$VHDX")" >> "$L/zeiten.txt"
ls -l "$AUS/images" > "$L/images.txt"
( cd "$AUS/images" && sha256sum disk.img idbloader.img u-boot.itb bl31.elf installation.img system.img \
	wiederherstellung.img tvs.itb Image linux.dtb rootfs.ext2 ) > "$L/sha256.txt"
cp "$AUS/images/bootkette.werte" "$L/" 2>/dev/null || true
echo FERTIG
