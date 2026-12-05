#!/bin/sh
# Groessenverteilung im Zielsystem Lauf 9 gegen den alten Stand ohne BL31/GStreamer (bau-0.9.1-rp64, Lauf 4/5).
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
for T in /opt/tvsmart/bau-0.9.1-rp64/target /opt/tvsmart/bau-0.9.1-rp64-l9/target; do
  echo "== $T gesamt $(du -sk $T | cut -f1) KiB"
done
N=/opt/tvsmart/bau-0.9.1-rp64-l9/target; O=/opt/tvsmart/bau-0.9.1-rp64/target
echo "== groesste neue/gewachsene Dateien (KiB, neu gegen alt)"
( cd $N && find . -type f -size +200k ) | while read f; do
  n=$(du -k "$N/$f" | cut -f1); o=$( [ -f "$O/$f" ] && du -k "$O/$f" | cut -f1 || echo 0 )
  [ $((n - o)) -gt 200 ] && echo "$((n - o)) $n $o $f"
done | sort -rn | head -25
echo "== Verzeichnisse"
du -sk $N/usr/lib/gstreamer-1.0 $N/etc/udev $N/lib/udev $N/usr/share $N/usr/lib/gio 2>/dev/null
dumpe2fs -h /opt/tvsmart/bau-0.9.1-rp64-l9/images/rootfs.ext2 2>/dev/null | grep -E 'Block count|Free blocks|Inode count|Free inodes'
