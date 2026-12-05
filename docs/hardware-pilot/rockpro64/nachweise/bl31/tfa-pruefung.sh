#!/bin/bash
# Lizenz- und Binaerdateipruefung TF-A v2.14 (nur lesend; Entpacken in eigenen, neuen Ordner).
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
A=/opt/tvsmart/dl/arm-trusted-firmware/arm-trusted-firmware-v2.14-git4.tar.gz
Z=/opt/tvsmart/pruef-tfa-2.14
rm -rf "$Z"; mkdir -p "$Z"
tar -xzf "$A" -C "$Z"
T=$(ls -d $Z/*/ | head -1)
echo "baum=$T"
echo "== Herkunft (Download-Protokoll)"
grep -h -E 'git clone|Cloning|trustedfirmware|wget|curl|https?://' /mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/download/download.log | grep -v '^make' | sort -u | head -30
echo "== Version"
grep -E '^VERSION_(MAJOR|MINOR|PATCH)' "$T/Makefile"
echo "== docs/license.rst (Anfang)"
sed -n '1,40p' "$T/docs/license.rst"
echo "== Lizenzkennungen in plat/rockchip (SPDX, gezaehlt)"
grep -rhoE 'SPDX-License-Identifier: *[^ */]+' "$T/plat/rockchip" | sort | uniq -c
echo "== Nicht-Textdateien im gesamten Baum (ohne .git)"
find "$T" -type f ! -path '*/.git/*' -print0 | while IFS= read -r -d '' f; do
  if ! grep -Iq . "$f" 2>/dev/null; then [ -s "$f" ] && printf '%s\t%s\n' "$(stat -c %s "$f")" "${f#$T}"; fi
done | sort -k2 > /tmp/tfa-binaer.txt
wc -l < /tmp/tfa-binaer.txt
grep -v -E '\.(png|jpg|jpeg|svg|gif|ico|dia|pdf)$' /tmp/tfa-binaer.txt
echo "== davon unter plat/rockchip"
grep 'plat/rockchip' /tmp/tfa-binaer.txt || echo keine
echo "== HDCP-Bezug rk3399"
grep -rn -i 'hdcp' "$T/plat/rockchip/rk3399/platform.mk" "$T/plat/rockchip/rk3399/drivers/dp" 2>/dev/null | head -30
ls -la "$T/plat/rockchip/rk3399/drivers/dp" 2>/dev/null
echo "== M0-Firmware: Makefile (Compiler, Bibliotheken)"
sed -n '1,200p' "$T/plat/rockchip/rk3399/drivers/m0/Makefile" | grep -n -E 'CC|LD|CFLAGS|ASFLAGS|LDFLAGS|nostdlib|ffreestanding|lib|mcpu|mthumb|CROSS'
echo "== M0 Includes"
grep -rhoE '#include *<[^>]+>' "$T/plat/rockchip/rk3399/drivers/m0" | sort | uniq -c
echo "== platform.mk: M0, PLAT_RK_DP_HDCP"
grep -n -E 'M0|HDCP|incbin|\.bin' "$T/plat/rockchip/rk3399/platform.mk"
