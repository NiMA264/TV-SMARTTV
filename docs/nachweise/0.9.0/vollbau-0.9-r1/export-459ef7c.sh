#!/bin/sh
# Export von 459ef7c (git archive, auf E: erzeugt) nach /opt/tvsmart/quelle-0.9.0-459ef7c; bricht ab, wenn das Ziel existiert.
set -eu
Z=/opt/tvsmart/quelle-0.9.0-459ef7c
T=/mnt/e/DevTools/tvsmart-arbeit/quelle-0.9.0-459ef7c.tar
[ ! -e "$Z" ] || { echo "ZIEL EXISTIERT: $Z"; exit 1; }
mkdir "$Z"
tar -xf "$T" -C "$Z"
echo "tar_sha256 $(sha256sum "$T" | cut -d' ' -f1)"
echo "dateien $(find "$Z" -type f | wc -l) belegt_kib $(du -sk "$Z" | cut -f1)"
echo "fix_x86 $(grep -c 'usr/bin/aserver' $Z/os/br2-external/board/tvsmart-qemu/post-build.sh) fix_arm $(grep -c 'usr/bin/aserver' $Z/os/br2-external/board/tvsmart-qemu-aarch64/post-build.sh)"
echo "topology_aus $(grep -l 'BR2_PACKAGE_ALSA_LIB_TOPOLOGY is not set' $Z/os/br2-external/configs/*_defconfig | wc -l)"
echo "modi_post $(stat -c '%a %n' $Z/os/br2-external/board/*/post-build.sh $Z/os/br2-external/board/*/nach-genimage.sh 2>/dev/null | tr '\n' ';')"
df -B1 --output=used,avail / | tail -1 | sed 's/^/df_used_avail /'
