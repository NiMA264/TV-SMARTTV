#!/bin/sh
# Nach dem Bau des Dateisystems (RockPro64): gemeinsame Schritte des ARM64-Profils, Geraetename, Pruefung der
# Kernelkonfiguration (jede Pflichtoption =y, sonst Abbruch).
set -e
BOARD_DIR=$(cd "$(dirname "$0")" && pwd)
sh "$BOARD_DIR/../tvsmart-qemu-aarch64/post-build.sh" "$@"
sed -i 's/^geraet=.*/geraet=tvsmart-rockpro64/' "$TARGET_DIR/etc/tvs/bau.conf"
grep -qx 'geraet=tvsmart-rockpro64' "$TARGET_DIR/etc/tvs/bau.conf"

K=$(ls -d "$BUILD_DIR"/linux-[0-9]* 2>/dev/null | head -n 1)
[ -f "$K/.config" ] || { echo "Kernelkonfiguration fehlt"; exit 1; }
fehlt=""
for o in ARCH_ROCKCHIP CLK_RK3399 PINCTRL_ROCKCHIP ROCKCHIP_PM_DOMAINS ROCKCHIP_IOMMU SERIAL_8250_DW SERIAL_8250_CONSOLE \
	I2C_RK3X MFD_RK8XX_I2C REGULATOR_RK808 REGULATOR_FAN53555 PWM_ROCKCHIP ROCKCHIP_THERMAL SENSORS_PWM_FAN \
	MMC_DW_ROCKCHIP DRM_ROCKCHIP ROCKCHIP_VOP ROCKCHIP_DW_HDMI DRM_DW_HDMI DRM_DW_HDMI_I2S_AUDIO DRM_DW_HDMI_CEC \
	SND_SOC_ROCKCHIP_I2S SND_SIMPLE_CARD SND_SOC_HDMI_CODEC IR_GPIO_CIR RC_MAP MEDIA_CEC_RC \
	MEDIA_CONTROLLER VIDEO_ROCKCHIP_VDEC VIDEO_HANTRO VIDEO_HANTRO_ROCKCHIP \
	STMMAC_ETH DWMAC_ROCKCHIP REALTEK_PHY USB_DWC3_OF_SIMPLE PHY_ROCKCHIP_INNO_USB2 PHY_ROCKCHIP_TYPEC USB_STORAGE \
	DW_WATCHDOG DM_VERITY DM_INIT INPUT_EVDEV EXT4_FS PSI; do
	grep -qx "CONFIG_$o=y" "$K/.config" || fehlt="$fehlt $o"
done
for o in MODULES DEVMEM NVMEM_ROCKCHIP_EFUSE NVMEM_ROCKCHIP_OTP SPI_ROCKCHIP MTD FRAMEBUFFER_CONSOLE DRM_FBDEV_EMULATION; do
	! grep -qx "CONFIG_$o=y" "$K/.config" || fehlt="$fehlt !$o"
done
[ -z "$fehlt" ] || { echo "Kernelkonfiguration RockPro64 unvollstaendig:$fehlt"; exit 1; }
echo "Kernelkonfiguration RockPro64: alle Pflichtoptionen gesetzt"
