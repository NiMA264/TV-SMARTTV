#!/bin/sh
# Nur lesend: Unterstuetzung der Pilot-Kandidaten in den Quellen von 0.9.0 pruefen
R=/mnt/f/Projekte/TV-SMARTTV-Releases/0.9.0-beta.1/lizenzen/aarch64/sources
A=/mnt/e/DevTools/tvsmart-arbeit/hw-pilot
mkdir -p "$A"
K=$(ls "$R"/linux-6.18.7/*.tar.* 2>/dev/null | head -1)
U=$(ls "$R"/uboot-2026.01/*.tar.* 2>/dev/null | head -1)
echo "Kernelarchiv: $K"; echo "U-Boot-Archiv: $U"
[ -f "$A/kernel.lst" ] || tar -tf "$K" > "$A/kernel.lst"
[ -f "$A/uboot.lst" ] || tar -tf "$U" > "$A/uboot.lst"
echo "=== Kernel: Geraetebaeume"
grep -E 'dts/(amlogic/meson-gxl-s905x-libretech-cc|amlogic/meson-gxl-s905x-libretech-cc-v2|amlogic/meson-sm1-odroid-c4|amlogic/meson-g12b-a311d-khadas-vim3|amlogic/meson-g12b-odroid-n2|broadcom/bcm2712-rpi-5-b|rockchip/rk3588-rock-5b|rockchip/rk3588s-orangepi-5)\.dts$' "$A/kernel.lst"
echo "=== Kernel: Treiber"
grep -E '(staging/media/meson/vdec/vdec\.c|media/rc/meson-ir\.c|media/cec/platform/meson/ao-cec(-g12a)?\.c|gpu/drm/meson/meson_drv\.c|gpu/drm/lima/lima_drv\.c|gpu/drm/panfrost/panfrost_drv\.c|sound/soc/meson/axg-card\.c|sound/soc/meson/gx-card\.c|media/platform/raspberrypi/hevc_dec|gpu/drm/vc4/vc4_drv\.c|gpu/drm/v3d/v3d_drv\.c|media/platform/rockchip/rkvdec/rkvdec\.c|staging/media/rkvdec/rkvdec\.c|media/platform/verisilicon/hantro_drv\.c|gpu/drm/rockchip/rockchip_drm_drv\.c|media/cec/platform/.*rpi|gpu/drm/rockchip/dw_hdmi_qp|watchdog/meson_gxbb_wdt\.c|watchdog/bcm2835_wdt\.c)' "$A/kernel.lst" | sed 's|^[^/]*/||'
echo "=== Kernel: rkvdec VDPU381/383 (RK3588)"
tar -xOf "$K" --wildcards '*/drivers/media/platform/rockchip/rkvdec/Makefile' 2>/dev/null || echo "kein rkvdec-Makefile unter platform/rockchip"
echo "=== U-Boot: defconfigs"
grep -E 'configs/(libretech-cc_defconfig|libretech-cc_v2_defconfig|odroid-c4_defconfig|khadas-vim3_defconfig|odroid-n2_defconfig|rpi_arm64_defconfig|rpi_5_defconfig|rock5b-rk3588_defconfig|orangepi-5-rk3588s_defconfig)$' "$A/uboot.lst" | sed 's|^[^/]*/||'
echo "=== Buildroot: defconfigs"
BR=$(find / -maxdepth 4 -type d -name configs -path '*buildroot*' 2>/dev/null | head -3)
echo "$BR"
for d in $BR; do ls "$d" | grep -E '^(libre|odroid|khadas|raspberrypi5|rock5b|orangepi_5|amlogic)' ; done
