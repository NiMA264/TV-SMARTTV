#!/bin/sh
# Nur lesend: lokale Quellarchive fuer eine selbst gebaute arm-none-eabi-Toolchain und TF-A/GStreamer-Bestand.
DL=/opt/tvsmart/dl
for d in gcc binutils gmp mpfr mpc newlib arm-trusted-firmware gstreamer1 gst1-plugins-base gst1-plugins-bad libglib2 eudev libgudev host-arm-gnu-toolchain arm-gnu-toolchain; do
  if [ -d $DL/$d ]; then for f in $DL/$d/*; do [ -f "$f" ] && printf '%s\t%s\t%s\n' "$d" "$(stat -c %s "$f")" "$(basename "$f")"; done
  else printf '%s\t-\tnicht vorhanden\n' "$d"; fi
done
echo "== Buildroot: Paketdefinition TF-A arm32-Toolchain"
grep -n "ARM32_TOOLCHAIN\|arm-gnu-toolchain\|M0_CROSS\|CROSS_COMPILE" /opt/tvsmart/buildroot-2026.02.3/boot/arm-trusted-firmware/arm-trusted-firmware.mk | head -20
grep -rn "version\|_SITE\b\|_SITE =" /opt/tvsmart/buildroot-2026.02.3/package/arm-gnu-toolchain/*.mk 2>/dev/null | head -8
cat /opt/tvsmart/buildroot-2026.02.3/package/arm-gnu-toolchain/*.hash 2>/dev/null | head -8
echo "== TF-A rk3399 M0: Compiler-Optionen (aus Buildroot-Patches/Quellen nicht lokal, daher nur Hinweis)"
df -B1 / | tail -1
