#!/bin/bash
# Probe Variante B: arm-none-eabi aus Quellen und TF-A BL31 rk3399, OHNE Netz, aus dem Arbeitsbaum (nicht aus einem
# Export; der eigentliche Bau folgt aus einem Commit). Ausgabeordner /opt/tvsmart/probe-m0 (VHDX auf E:).
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unset PERL_MM_OPT CDPATH
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 ftp_proxy=http://127.0.0.1:9 \
	HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 no_proxy= GIT_ALLOW_PROTOCOL=file
export SOURCE_DATE_EPOCH=1795564800
BR=/opt/tvsmart/buildroot-2026.02.3
O=/opt/tvsmart/probe-m0
E=/mnt/f/Projekte/TV-SMARTTV/os/br2-external
L=/mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/probe-m0
mkdir -p $L
df -B1 / | tail -1 > $L/df.txt
echo "beginn $(date -u +%FT%TZ)" > $L/zeiten.txt
make -C $BR O=$O BR2_EXTERNAL=$E tvsmart_rockpro64_defconfig > $L/defconfig.log 2>&1 || { echo DEFCONFIG-FEHLER; exit 1; }
grep -E '^(# )?BR2_(TARGET_ARM_TRUSTED_FIRMWARE_NEEDS_ARM32_TOOLCHAIN|PACKAGE_HOST_ARM_GNU_TOOLCHAIN|PACKAGE_HOST_TVS_ARM_NONE_EABI_GCC|TARGET_ARM_TRUSTED_FIRMWARE_ADDITIONAL_VARIABLES)[ =]' $O/.config | tee $L/konfig.txt
make -C $O host-tvs-arm-none-eabi-gcc > $L/toolchain.log 2>&1 || { echo TOOLCHAIN-FEHLER; tail -40 $L/toolchain.log; exit 2; }
echo "toolchain $(date -u +%FT%TZ)" >> $L/zeiten.txt
$O/host/bin/arm-none-eabi-gcc --version | head -1 | tee -a $L/zeiten.txt
make -C $O V=1 arm-trusted-firmware > $L/tfa.log 2>&1 || { echo TFA-FEHLER; tail -60 $L/tfa.log; exit 3; }
echo "tfa $(date -u +%FT%TZ)" >> $L/zeiten.txt
D=$(ls -d $O/build/arm-trusted-firmware-*/ | head -1)
ls -l $D/build/rk3399/release/bl31/bl31.elf $D/build/rk3399/release/m0/*.bin $O/images/bl31.elf 2>&1 | tee $L/ergebnis.txt
sha256sum $O/images/bl31.elf $D/build/rk3399/release/m0/*.bin | tee -a $L/ergebnis.txt
echo "== M0 mit arm-none-eabi aus Quellen uebersetzt?" | tee -a $L/ergebnis.txt
grep -c "$O/host/bin/arm-none-eabi-gcc" $L/tfa.log | tee -a $L/ergebnis.txt
echo "== HDCP in BL31?" | tee -a $L/ergebnis.txt
$O/host/bin/aarch64-linux-nm $O/images/bl31.elf 2>/dev/null | grep -i hdcp || echo "kein HDCP-Symbol" | tee -a $L/ergebnis.txt
grep -c 'cdn_dp' $L/tfa.log | sed 's/^/cdn_dp im Protokoll: /' | tee -a $L/ergebnis.txt
grep -c 'hdcp.bin' $L/tfa.log | sed 's/^/hdcp.bin im Protokoll: /' | tee -a $L/ergebnis.txt
ls $O/host/bin | grep -i -E 'arm-none-eabi' | tr '\n' ' ' | tee -a $L/ergebnis.txt; echo
ls /opt/tvsmart/dl | grep -i -E 'arm-gnu' && echo "ARM-BINAERPAKET?" || echo "kein Arm-Binaerpaket" | tee -a $L/ergebnis.txt
du -sb $O | tee -a $L/ergebnis.txt
df -B1 / | tail -1 >> $L/df.txt
echo FERTIG
