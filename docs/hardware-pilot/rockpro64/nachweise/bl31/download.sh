#!/bin/bash
# Freigegebene Downloads R1, R3a-c, R4a-e (Freigabe 2026-12-01, Variante B, R2 ausdruecklich NICHT).
# Nur ueber Buildroot (<paket>-source): Pruefsummenzwang (BR2_DOWNLOAD_FORCE_CHECK_HASHES), nur offizielle Quellen
# (BR2_BACKUP_SITE leer, kein Ausweichen auf sources.buildroot.net). Danach Bestandsliste mit sha256.
set -u
BR=/opt/tvsmart/buildroot-2026.02.3
Q=/opt/tvsmart/quelle-0.9.1-25da618
O=/mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/info
L=/mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/download
mkdir -p $L
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unset PERL_MM_OPT CDPATH
unset http_proxy https_proxy ftp_proxy HTTP_PROXY HTTPS_PROXY
C="$BR/utils/config --file $O/.config"
# Variante B: kein Arm-Binaerpaket in der Konfiguration, damit es nie angefordert wird
$C --disable BR2_TARGET_ARM_TRUSTED_FIRMWARE_NEEDS_ARM32_TOOLCHAIN --set-str BR2_BACKUP_SITE "" --enable BR2_DOWNLOAD_FORCE_CHECK_HASHES
make -s -C $BR O=$O BR2_EXTERNAL=$Q/os/br2-external BR2_DL_DIR=/opt/tvsmart/dl olddefconfig >/dev/null 2>&1
grep -E '^(# )?BR2_(BACKUP_SITE|DOWNLOAD_FORCE_CHECK_HASHES|TARGET_ARM_TRUSTED_FIRMWARE_NEEDS_ARM32_TOOLCHAIN|PACKAGE_HOST_ARM_GNU_TOOLCHAIN)[ =]' $O/.config | tee $L/konfig.txt
df -B1 / | tail -1 | tee $L/df-vorher.txt
ERG=0
for p in arm-trusted-firmware gstreamer1 gst1-plugins-base gst1-plugins-bad libglib2 eudev libgudev host-gperf host-libxcrypt; do
  echo "== $p $(date -u +%FT%TZ)" | tee -a $L/download.log
  if make -C $BR O=$O BR2_EXTERNAL=$Q/os/br2-external BR2_DL_DIR=/opt/tvsmart/dl $p-source >> $L/download.log 2>&1; then
    echo "ok $p" | tee -a $L/ergebnis.txt
  else
    echo "FEHLER $p" | tee -a $L/ergebnis.txt; ERG=1
  fi
done
df -B1 / | tail -1 | tee $L/df-nachher.txt
echo "== Bestand (sha256, Bytes)" | tee $L/bestand.txt
for f in arm-trusted-firmware/arm-trusted-firmware-v2.14-git4.tar.gz gstreamer1/gstreamer-1.24.13.tar.xz \
  gst1-plugins-base/gst-plugins-base-1.24.13.tar.xz gst1-plugins-bad/gst-plugins-bad-1.24.13.tar.xz \
  libglib2/glib-2.86.5.tar.xz eudev/eudev-3.2.14.tar.gz libgudev/libgudev-238.tar.xz gperf/gperf-3.3.tar.gz \
  libxcrypt/libxcrypt-4.5.2.tar.xz; do
  if [ -f /opt/tvsmart/dl/$f ]; then printf '%s  %s  %s\n' "$(sha256sum /opt/tvsmart/dl/$f | cut -d' ' -f1)" "$(stat -c %s /opt/tvsmart/dl/$f)" "$f"; else echo "FEHLT $f"; ERG=1; fi
done | tee -a $L/bestand.txt
ls /opt/tvsmart/dl | grep -i -E 'arm-gnu|host-arm' && { echo "ARM-BINAERPAKET VORHANDEN?"; ERG=1; } || echo "kein Arm-Binaerpaket im Downloadordner" | tee -a $L/bestand.txt
echo "ERG=$ERG" | tee -a $L/ergebnis.txt
exit $ERG
