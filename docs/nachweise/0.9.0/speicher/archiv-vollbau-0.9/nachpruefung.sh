#!/bin/sh
# Nachpruefung nach der Kompaktierung (nur lesend), 2026-11-28 nach Entfernen von vollbau-0.9. Fingerabdruck mit derselben Liste wie loesch-lauf.sh.
D=$(findmnt -n -o SOURCE /)
echo "geraet $D"
echo "df: $(df -B1 --output=size,used,avail / | tail -1)"
echo "--- tune2fs"
tune2fs -l $D | grep -E 'Filesystem state|FS Error count|First error|Last error|Last checked|Mount count|Block count|Free blocks'
echo "--- dmesg ext4/EXT4/I/O-Fehler"
dmesg | grep -iE 'ext4.*(error|corrupt|warn)|I/O error|blk_update_request|buffer i/o' | tail -20
echo "anzahl $(dmesg | grep -ciE 'ext4.*(error|corrupt)|I/O error|buffer i/o')"
echo "--- e2fsck -fn (nur lesend; am eingehaengten System sind Abweichungen bei offenen Inoden moeglich)"
e2fsck -fn $D > /tmp/e2fsck.txt 2>&1; echo "e2fsck Exit $?"; tail -8 /tmp/e2fsck.txt
echo "--- Inhalt /opt/tvsmart"
ls /opt/tvsmart
echo "--- Lesetest aktiver Baeume"
cd /opt/tvsmart && for a in bau bau-aarch64 bau-0.9-aarch64 dl buildroot-2026.02.3; do
  n=$(find $a -xdev -type f | wc -l); s=$(find $a -xdev -type f -print0 | xargs -0 cat 2>/dev/null | wc -c); echo "$a dateien=$n gelesen=$s"
done
echo "--- Fingerabdruck"
cd /opt/tvsmart && for a in bau bau-aarch64 bau-0.9-aarch64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.0-fc7f0fc schluessel ansicht s4-proto vollbau-0.8; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | cut -d' ' -f1
echo "--- Toolchains"
/opt/tvsmart/bau/host/bin/x86_64-buildroot-linux-musl-gcc --version | head -1
/opt/tvsmart/bau-aarch64/host/bin/aarch64-linux-gcc --version | head -1
/opt/tvsmart/bau-0.9-aarch64/host/bin/aarch64-linux-gcc --version | head -1
printf 'int main(void){return 0;}\n' > /tmp/t.c
/opt/tvsmart/bau/host/bin/x86_64-buildroot-linux-musl-gcc /tmp/t.c -o /tmp/t-x86 && file /tmp/t-x86
/opt/tvsmart/bau-0.9-aarch64/host/bin/aarch64-linux-gcc /tmp/t.c -o /tmp/t-arm && file /tmp/t-arm
rm -f /tmp/t.c /tmp/t-x86 /tmp/t-arm /tmp/e2fsck.txt
