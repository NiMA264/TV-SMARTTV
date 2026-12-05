#!/bin/sh
nproc; free -m; tar --version | head -1
tar --help | grep -E -- '--(xattrs|acls|selinux|sparse)' | head
command -v losetup mkfs.ext4 mke2fs python3 getfattr
ls /dev/loop* 2>/dev/null | head -3
echo "== xattrs vorhanden?"; for d in /opt/tvsmart/vollbau-0.9/arm-a; do getfattr -R -d -m - "$d" 2>/dev/null | grep -c '^# file' ; done
echo "== Dateien mit Sparse-Anteil (Stichprobe images)"
for f in /opt/tvsmart/vollbau-0.9/*/images/*; do [ -f "$f" ] && printf '%s %s %s\n' "$(stat -c %s "$f")" "$(du -k "$f" | cut -f1)" "$f"; done
echo "== Eigentuemer"; find /opt/tvsmart/vollbau-0.9 -xdev \( ! -user root -o ! -group root \) | head -5
echo "== setuid/setgid/sticky"; find /opt/tvsmart/vollbau-0.9 -xdev -perm /7000 | head -10
echo "== Schreibtest F:"; mkdir -p /mnt/f/Projekte/TV-SMARTTV-archiv/vollbau-0.9 && dd if=/dev/zero of=/mnt/f/Projekte/TV-SMARTTV-archiv/vollbau-0.9/schreibtest.bin bs=1M count=1024 conv=fsync 2>&1 | tail -1; rm -f /mnt/f/Projekte/TV-SMARTTV-archiv/vollbau-0.9/schreibtest.bin
