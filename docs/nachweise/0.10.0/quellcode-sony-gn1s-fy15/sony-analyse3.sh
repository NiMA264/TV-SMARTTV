#!/bin/sh
# Dritter Lesedurchgang: nur Bestaetigung zweier Aussagen fuer den Bericht.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
cd /opt/tvsmart/quellcode-sony-gn1s-fy15/uboot/uboot || exit 1
echo "-- Erwaehnung von Secure Boot/Signatur in den Laderkopfdateien (nur Zeilen mit Kennungen)"
grep -nIiE 'secure_?boot|signature|rsa' drv_lib/mt5880/inc/x_ldr_env.h drv_lib/mt5880/inc/x_bim.h | cut -c1-140 | head -n 12
echo "-- nptv (Bildverarbeitung): Dateiarten"
find drv_lib/mt5880/nptv -type f | sed 's/.*\.//' | sort | uniq -c
echo "-- Panel-Tabelle: Quelltext vorhanden"; wc -l drv_lib/mt5880/drv_cust/panel_table.c
cd /opt/tvsmart/quellcode-sony-gn1s-fy15/linux/linux-3.0 || exit 1
echo "-- Kernel: star_mac Quelltext"; ls drivers/net/star_mac | head
echo "-- Kernel: DVB-Kern und Frontends in der Konfiguration"; grep -E '^CONFIG_(DVB_CORE|DVB_[A-Z0-9_]+|MEDIA_TUNER|VIDEO_DEV|FB|INPUT_EVDEV|IR_CORE|RC_CORE)=' .config | head -n 15
echo "-- Kernel: vfy-Variante der Konfiguration (Unterschied zur normalen, nur Namen)"
diff <(grep -E '^CONFIG' arch/arm/configs/mt5880_mod_defconfig | sort) <(grep -E '^CONFIG' arch/arm/configs/mt5880_mod_vfy_defconfig | sort) 2>/dev/null | head -n 15
