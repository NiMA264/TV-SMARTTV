#!/bin/bash
# Diagnose im fehlgeschlagenen Lauf-6-Ordner: nur eudev mit dem Arbeitsbaum (external.mk) neu bauen, offline.
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unset PERL_MM_OPT CDPATH
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 SOURCE_DATE_EPOCH=1795564800
A=/opt/tvsmart/bau-0.9.1-rp64-l6
E=/mnt/f/Projekte/TV-SMARTTV/os/br2-external
L=/mnt/e/DevTools/tvsmart-arbeit/rp64-fertig/probe-eudev.log
make -C $A BR2_EXTERNAL=$E eudev-dirclean eudev > $L 2>&1 || { echo FEHLER; tail -30 $L; exit 1; }
for f in src/udev/udevadm src/udev/udevd src/ata_id/ata_id; do
  echo "$f: $($A/host/bin/aarch64-linux-readelf -d $A/build/eudev-3.2.14/$f 2>/dev/null | grep -E 'R(UN)?PATH' || echo 'kein RPATH')"
done
grep -c 'lt_cv_sys_lib_dlsearch_path_spec' $L
