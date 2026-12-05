#!/bin/bash
A=/opt/tvsmart/bau-0.9.1-rp64-l6
RE=$A/host/bin/aarch64-linux-readelf
L=/mnt/e/DevTools/tvsmart-arbeit/bau-rp64-l6/bau.log
echo "== eudev Bindezeile udevadm"
grep -n 'libtool.*--mode=link.*-o udevadm\|-o udevadm ' $L | head -3 | cut -c1-1500
echo "== .la in staging mit libdir"
grep -l "libdir=" $A/staging/usr/lib/*.la 2>/dev/null | head;
echo "== eudev libtool-Patch angewandt?"
grep -n 'eudev' $L | grep -i -E 'libtool|patch' | head -5
ls $A/build/eudev-3.2.14/.stamp_*
grep -n 'hardcode_into_libs=\|sys_lib_dlsearch_path_spec=' $A/build/eudev-3.2.14/libtool | head
echo "== meson-Beispiele (relativ?)"
for f in $(find $A/build/gst1-plugins-base-1.24.13 -name 'libgstsdp-1.0.so.0.2413.0' -type f | head -1) $(find $A/build/gst1-plugins-base-1.24.13 -name 'libgstplayback.so' -type f | head -1) $(find $A/build/gstreamer1-1.24.13 -name 'gst-transcoder-1.0' -type f | head -1) $(find $A/build -path '*gst1-plugins-bad*' -name 'gst-transcoder-1.0' -type f | head -1); do
  echo "$f: $($RE -d $f | grep -E 'R(UN)?PATH')"
done
