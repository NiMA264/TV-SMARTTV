#!/bin/bash
# Syntaxpruefung der Oberflaeche OHNE GStreamer (wie alle Profile ausser RockPro64), gegen den Staging-Baum des
# bisherigen RockPro64-Baus. Nur lesend; Ausgabe nach /tmp.
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
A=/opt/tvsmart/bau-0.9.1-rp64
CC=$A/host/bin/aarch64-linux-gcc
S=$A/staging
Q=/mnt/f/Projekte/TV-SMARTTV/os/oberflaeche
F="-std=gnu11 -Wall -Wextra -Wno-unused-parameter -Werror -Wno-error=cpp -Wno-cpp -fsyntax-only -I$Q -I$Q/hal -I$S/usr/src/lvgl -DLV_CONF_INCLUDE_SIMPLE -DTVS_VERSION=\"t\" -I$S/usr/include/libdrm"
for f in hal/video_ffmpeg.c hal/hal.c; do
  $CC --sysroot=$S $F $Q/$f && echo "ok $f" || echo "FEHLER $f"
done
