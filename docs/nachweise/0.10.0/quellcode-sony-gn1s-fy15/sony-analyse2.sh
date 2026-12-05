#!/bin/sh
# Zweiter, gezielter Lesedurchgang (relative Pfade, damit der Arbeitsordnername nicht mitzaehlt).
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
A=/opt/tvsmart/quellcode-sony-gn1s-fy15
cd "$A/linux/linux-3.0" || exit 1
echo "== Kernel"
echo "-- MediaTek-Konfigurationen"; ls arch/arm/configs | grep -iE '^mt' | tr '\n' ' '; echo
echo "-- Herstellerverzeichnisse"; find . -type d | grep -iE 'mt5[0-9]{3}|mt53|mtk|mediatek' | head -n 30
echo "-- Ton: Quelltext oder nur Objektdateien?"; ls sound/drivers/mtk
echo "-- Herstellerteile nur als Objekt ohne gleichnamige .c"
find . -name '*.o' ! -name '*.mod.o' | while read -r o; do [ -f "${o%.o}.c" ] || [ -f "${o%.o}.S" ] || echo "$o"; done | grep -v '^./scripts' | head -n 30
echo "-- Hinweise auf Tuner/Demodulator der MediaTek-Plattform"; grep -rIl -iE 'tuner|demod' arch/arm/mach-mt53xx drivers 2>/dev/null | grep -iE 'mt|mtk' | head -n 15
echo "-- Anzeige (Framebuffer/Panel) der Plattform"; grep -rIl -iE 'panel|framebuffer|fb_info' arch/arm/mach-mt53xx 2>/dev/null | head -n 10
echo "-- IR-Fernbedienung der Plattform"; grep -rIl -iE '\bir(rx|rc)?\b|infrared' arch/arm/mach-mt53xx 2>/dev/null | head -n 10
echo "-- Dateien in mach-mt53xx"; ls arch/arm/mach-mt53xx | tr '\n' ' '; echo
echo "-- Kernel-Konfiguration im Baum (.config)"; [ -f .config ] && grep -E '^CONFIG_(ARCH_MT|MT53|MT58|MODULE_SIG|SECURITY|DM_VERITY|CRYPTO_RSA|ARCH_MT5880|ARCH_MT5890)' .config | head -n 20
echo
cd "$A/uboot/uboot" || exit 1
echo "== U-Boot (Herstelleraufbau)"
cat readme 2>/dev/null | head -n 20
echo "-- drv_lib/mt5880"; ls drv_lib/mt5880 drv_lib/mt5880/drv_cust | head -n 40
echo "-- Konfigurationen"; ls u-boot-2011.12/include/configs | grep -iE '^mt|mtk' | tr '\n' ' '; echo
C=$(ls u-boot-2011.12/include/configs/ | grep -iE '^mt5880|^mt58' | head -n 1)
echo "-- $C: Start, USB, Pruefungen"
[ -n "$C" ] && grep -nE 'BOOTCOMMAND|BOOTDELAY|CMD_USB|USB_STORAGE|CMD_FAT|RSA|SIGNATURE|SECURE|VERIFY|SHA' "u-boot-2011.12/include/configs/$C" | head -n 40
echo "-- Fundstellen im Herstellercode: USB-Update, Signatur, Secure Boot (nur Dateinamen und Anzahl)"
for m in 'usb.*upgrade|upgrade.*usb' 'secure_?boot' 'signature|rsa_verify|verify_sig' 'sha256|sha1'; do
	printf '%s: %s Dateien\n' "$m" "$(grep -rIliE "$m" drv_lib u-boot-2011.12/board u-boot-2011.12/common 2>/dev/null | wc -l)"
done
grep -rIliE 'secure_?boot' drv_lib u-boot-2011.12/board u-boot-2011.12/common 2>/dev/null | head -n 8
echo "-- Binaerteile in U-Boot"; find . -type f \( -name '*.a' -o -name '*.o' -o -name '*.bin' -o -name '*.lib' \) | head -n 15; echo "Anzahl: $(find . -type f \( -name '*.a' -o -name '*.o' -o -name '*.lib' \) | wc -l)"
