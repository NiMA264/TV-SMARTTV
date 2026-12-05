#!/bin/sh
# Bau RockPro64 (0.9.1 M2) aus einem Git-Export, OHNE Netz und OHNE TF-A (nicht im Downloadordner, Download nicht
# freigegeben): TF-A wird in der Konfiguration abgeschaltet, binman erlaubt die fehlende BL31 (BINMAN_ALLOW_MISSING).
# Ergebnis: idbloader (TPL+SPL) vollstaendig, u-boot.itb OHNE BL31 und damit nicht startfaehig.
#   sh bau-rp64.sh COMMIT
set -eu
C=$1
P=/mnt/f/Projekte/TV-SMARTTV
Q=/opt/tvsmart/quelle-0.9.1-$C
AUS=/opt/tvsmart/bau-0.9.1-rp64
BR=/opt/tvsmart/buildroot-2026.02.3
L=/mnt/e/DevTools/tvsmart-arbeit/bau-rp64
mkdir -p "$L"
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unset PERL_MM_OPT CDPATH
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 ftp_proxy=http://127.0.0.1:9 \
	HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 no_proxy= GIT_ALLOW_PROTOCOL=file
export TVS_SYSTEM_VERSION=0.9.1 TVS_SYSTEM_FOLGE=810
export SOURCE_DATE_EPOCH=1795564800 E2FSPROGS_FAKE_TIME=1795564800 E2FSCK_TIME=1795564800
# Testmedien: ffmpeg des Zielsystems laeuft nicht auf dem x86-Bauhost (wie bau-c4.sh)
export TVS_MEDIEN_QUELLE=/opt/tvsmart/bau/target/usr/share/tvs/medien
echo "beginn $(date -u +%FT%TZ) commit=$C offline_ohne_tfa" > "$L/zeiten.txt"
df -B1 / | tail -1 >> "$L/zeiten.txt"
[ -d "$Q" ] || { mkdir -p "$Q"; git -C "$P" archive "$C" | tar -x -C "$Q"; }
make -C "$BR" O="$AUS" BR2_EXTERNAL="$Q/os/br2-external" tvsmart_rockpro64_defconfig > "$L/defconfig.log" 2>&1
# Offline-Abweichung von der defconfig (dokumentiert): ohne TF-A
"$BR/utils/config" --file "$AUS/.config" --disable BR2_TARGET_ARM_TRUSTED_FIRMWARE \
	--disable BR2_TARGET_UBOOT_NEEDS_ATF_BL31 --disable BR2_TARGET_UBOOT_NEEDS_ATF_BL31_ELF \
	--set-str BR2_TARGET_UBOOT_CUSTOM_MAKEOPTS "BINMAN_ALLOW_MISSING=1"
make -C "$AUS" olddefconfig >> "$L/defconfig.log" 2>&1
grep -E '^(# )?BR2_TARGET_(ARM_TRUSTED_FIRMWARE|UBOOT_NEEDS_ATF_BL31|UBOOT_CUSTOM_MAKEOPTS)[ =]' "$AUS/.config" >> "$L/zeiten.txt"
if [ -d "$AUS/build" ]; then
	make -C "$AUS" uboot-dirclean tvs-oberflaeche-dirclean >> "$L/defconfig.log" 2>&1
	[ "${TVS_LINUX_NEU:-0}" = 1 ] && make -C "$AUS" linux-dirclean >> "$L/defconfig.log" 2>&1
fi
make -C "$AUS" source > "$L/source.log" 2>&1 || { echo "QUELLEN FEHLEN (Download noetig)"; tail -20 "$L/source.log"; exit 3; }
echo "quellen_vollstaendig $(date -u +%FT%TZ)" >> "$L/zeiten.txt"
make -C "$AUS" > "$L/bau.log" 2>&1 || { echo "BAU FEHLGESCHLAGEN"; tail -40 "$L/bau.log"; exit 1; }
echo "ende $(date -u +%FT%TZ)" >> "$L/zeiten.txt"
df -B1 / | tail -1 >> "$L/zeiten.txt"
du -sb "$AUS" >> "$L/zeiten.txt"
ls -l "$AUS/images" > "$L/images.txt"
echo FERTIG
