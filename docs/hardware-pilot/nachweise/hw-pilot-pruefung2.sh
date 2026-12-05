#!/bin/sh
# Nur lesend: Detailpruefung ausgewaehlter Quelldateien
R=/mnt/f/Projekte/TV-SMARTTV-Releases/0.9.0-beta.1/lizenzen/aarch64/sources
K=$R/linux-6.18.7/linux-6.18.7.tar.xz
U=$R/uboot-2026.01/u-boot-2026.01.tar.bz2
T=/mnt/e/DevTools/tvsmart-arbeit/hw-pilot/auszug
mkdir -p "$T"
tar -xf "$K" -C "$T" --wildcards \
  'linux-6.18.7/drivers/staging/media/meson/vdec/vdec_platform.c' \
  'linux-6.18.7/drivers/staging/media/meson/vdec/TODO' \
  'linux-6.18.7/drivers/media/platform/verisilicon/hantro_drv.c' \
  'linux-6.18.7/drivers/media/platform/rockchip/rkvdec/rkvdec.c' \
  'linux-6.18.7/arch/arm64/boot/dts/amlogic/meson-gxl-s905x-libretech-cc.dts' \
  'linux-6.18.7/arch/arm64/boot/dts/amlogic/meson-sm1-odroid-c4.dts' \
  'linux-6.18.7/arch/arm64/boot/dts/amlogic/meson-sm1-odroid.dtsi' \
  'linux-6.18.7/arch/arm64/boot/dts/amlogic/meson-gx-libretech-pc.dtsi' \
  'linux-6.18.7/arch/arm64/boot/dts/amlogic/meson-khadas-vim3.dtsi' \
  'linux-6.18.7/arch/arm64/boot/dts/broadcom/bcm2712-rpi-5-b.dts' 2>/dev/null
tar -xf "$U" -C "$T" --wildcards 'u-boot-2026.01/configs/rpi_arm64_defconfig' 'u-boot-2026.01/doc/board/amlogic/libretech-cc.rst' 'u-boot-2026.01/doc/board/amlogic/odroid-c4.rst' 'u-boot-2026.01/doc/board/amlogic/khadas-vim3.rst' 'u-boot-2026.01/doc/board/amlogic/pre-generated-fip.rst' 2>/dev/null
cd "$T"
echo "=== vdec Plattformen und Formate"; grep -nE 'vdec_platform_|V4L2_PIX_FMT_|\.revision' linux-6.18.7/drivers/staging/media/meson/vdec/vdec_platform.c | head -60
echo "=== vdec TODO"; cat linux-6.18.7/drivers/staging/media/meson/vdec/TODO
echo "=== hantro rk3588"; grep -n 'rk3588' linux-6.18.7/drivers/media/platform/verisilicon/hantro_drv.c
echo "=== rkvdec compatibles"; grep -n 'compatible' linux-6.18.7/drivers/media/platform/rockchip/rkvdec/rkvdec.c
echo "=== IR / CEC in DTS"; for f in $(find linux-6.18.7/arch -name '*.dts*'); do echo "-- $f"; grep -nE '^&(ir|cec_AO|cecb_AO|hdmi_tx|sd_emmc_b|spifc)|linux,rc-map-name|status = "okay"' "$f" | head -20; done
echo "=== U-Boot rpi_arm64 (bcm2712?)"; grep -nE 'DEFAULT_DEVICE_TREE|OF_LIST|2712' u-boot-2026.01/configs/rpi_arm64_defconfig
echo "=== U-Boot Doku"; for f in u-boot-2026.01/doc/board/amlogic/*.rst; do echo "-- $f"; head -60 "$f"; done
