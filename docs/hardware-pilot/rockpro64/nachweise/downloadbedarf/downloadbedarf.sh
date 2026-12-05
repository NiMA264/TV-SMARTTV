#!/bin/bash
# Nur Konfiguration, kein Bau, kein Netz (Proxy ins Leere): Welche Quellarchive fehlen fuer TF-A und den GStreamer-Weg?
# Ausgabeordner nur auf E: (Hilfsordner), BR2_EXTERNAL aus dem Export des aktuellen RockPro64-Baus.
set -u
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 ftp_proxy=http://127.0.0.1:9
BR=/opt/tvsmart/buildroot-2026.02.3
Q=/opt/tvsmart/quelle-0.9.1-25da618
O=/mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/info
mkdir -p $O
make -s -C $BR O=$O BR2_EXTERNAL=$Q/os/br2-external BR2_DL_DIR=/opt/tvsmart/dl tvsmart_rockpro64_defconfig >/dev/null 2>&1 || { echo "defconfig FEHLER"; exit 1; }
C="$BR/utils/config --file $O/.config"
$C --enable BR2_PACKAGE_GSTREAMER1 --enable BR2_PACKAGE_GST1_PLUGINS_BASE --enable BR2_PACKAGE_GST1_PLUGINS_BAD \
   --enable BR2_PACKAGE_GST1_PLUGINS_BAD_PLUGIN_V4L2CODECS --enable BR2_PACKAGE_GST1_PLUGINS_BASE_PLUGIN_APP \
   --enable BR2_PACKAGE_GST1_PLUGINS_BASE_PLUGIN_VIDEOCONVERTSCALE \
   --disable BR2_ROOTFS_DEVICE_CREATION_DYNAMIC_MDEV --enable BR2_ROOTFS_DEVICE_CREATION_DYNAMIC_EUDEV
make -s -C $BR O=$O BR2_EXTERNAL=$Q/os/br2-external BR2_DL_DIR=/opt/tvsmart/dl olddefconfig >/dev/null 2>&1
echo "== relevante Optionen nach olddefconfig"
grep -E '^BR2_(TARGET_ARM_TRUSTED_FIRMWARE|TARGET_UBOOT_NEEDS_ATF|PACKAGE_GST1|PACKAGE_GSTREAMER1|ROOTFS_DEVICE_CREATION|PACKAGE_EUDEV|PACKAGE_LIBGUDEV|PACKAGE_LIBGLIB2)[A-Z0-9_]*=' $O/.config
echo "== fehlende Quellarchive (Paket, Version, Datei, Lizenz)"
make -s -C $BR O=$O BR2_EXTERNAL=$Q/os/br2-external BR2_DL_DIR=/opt/tvsmart/dl show-info 2>/dev/null > $O/show-info.json
python3 -I - $O/show-info.json <<'PY'
import json, os, sys
info = json.load(open(sys.argv[1]))
dl = '/opt/tvsmart/dl'
fehl = []
for name, p in sorted(info.items()):
    for d in p.get('downloads', []):
        f = d.get('source')
        if not f: continue
        pfad = os.path.join(dl, p.get('dl_dir', name), f)
        if not os.path.exists(pfad):
            fehl.append((name, p.get('version', ''), f, p.get('licenses', ''), (d.get('uris') or [''])[0]))
for z in fehl: print('\t'.join(z)); print('pruefsumme', z[0], open(os.path.join('/opt/tvsmart/buildroot-2026.02.3', info[z[0]]['hashes'][0]) if info[z[0]].get('hashes') and os.path.exists(os.path.join('/opt/tvsmart/buildroot-2026.02.3', info[z[0]]['hashes'][0])) else os.devnull).read().count(z[2]))
print('anzahl_fehlend', len(fehl))
PY
