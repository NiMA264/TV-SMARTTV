#!/bin/sh
# Nach dem Bau des Dateisystems (ODROID-C4): gemeinsame Schritte des ARM64-Profils, dann Geraetename und
# Pruefung der Kernelkonfiguration (jede Pflichtoption muss =y sein, sonst Abbruch).
set -e
BOARD_DIR=$(cd "$(dirname "$0")" && pwd)
sh "$BOARD_DIR/../tvsmart-qemu-aarch64/post-build.sh" "$@"
sed -i 's/^geraet=.*/geraet=tvsmart-odroid-c4/' "$TARGET_DIR/etc/tvs/bau.conf"
grep -qx 'geraet=tvsmart-odroid-c4' "$TARGET_DIR/etc/tvs/bau.conf"

K=$(ls -d "$BUILD_DIR"/linux-[0-9]* 2>/dev/null | head -n 1)
[ -f "$K/.config" ] || { echo "Kernelkonfiguration fehlt"; exit 1; }
fehlt=""
for o in ARCH_MESON MMC_MESON_GX DRM_MESON DRM_MESON_DW_HDMI DRM_DW_HDMI DRM_DISPLAY_CONNECTOR SND_MESON_AXG_SOUND_CARD \
	SND_MESON_AXG_FRDDR SND_MESON_AXG_TDMOUT SND_MESON_G12A_TOHDMITX SND_SOC_HDMI_CODEC COMMON_CLK_AXG_AUDIO IR_MESON RC_MAP \
	CEC_MESON_G12A_AO MEDIA_CEC_RC VIDEO_MESON_VDEC MESON_CANVAS STMMAC_ETH DWMAC_MESON REALTEK_PHY MDIO_BUS_MUX_MESON_G12A USB_DWC3_MESON_G12A \
	PHY_MESON_G12A_USB2 PHY_MESON_G12A_USB3_PCIE USB_STORAGE MESON_GXBB_WATCHDOG PWM_MESON REGULATOR_PWM SERIAL_MESON_CONSOLE \
	MESON_EE_PM_DOMAINS DM_VERITY DM_INIT INPUT_EVDEV EXT4_FS PSI; do
	grep -qx "CONFIG_$o=y" "$K/.config" || fehlt="$fehlt $o"
done
# Keine Textkonsole auf dem Bildschirm: FRAMEBUFFER_CONSOLE und DRM_FBDEV_EMULATION aus. CONFIG_VT selbst bleibt wie im
# Emulatorprofil an (ohne CONFIG_EXPERT nicht abschaltbar; Bau 4 gemessen), es gibt dann nur die Dummy-Konsole.
for o in MODULES DEVMEM NVMEM_MESON_EFUSE SPI_MESON_SPIFC MTD FRAMEBUFFER_CONSOLE DRM_FBDEV_EMULATION; do
	! grep -qx "CONFIG_$o=y" "$K/.config" || fehlt="$fehlt !$o"
done
[ -z "$fehlt" ] || { echo "Kernelkonfiguration ODROID-C4 unvollstaendig:$fehlt"; exit 1; }
echo "Kernelkonfiguration ODROID-C4: alle Pflichtoptionen gesetzt"
