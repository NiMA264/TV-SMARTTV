#!/bin/sh
# Nachpruefung nach Kompaktierung (nur lesend, ohne make): Dateisystem, Fingerabdruecke, dl, Toolchains.
cd /opt/tvsmart || exit 1
echo "== $(date -u +%FT%TZ)"
df -B1 --output=size,used,avail / | tail -1 | sed 's/^/df_bytes(size used avail) /'
echo "dmesg_ext4_fehler $(dmesg 2>/dev/null | grep -ciE 'ext4.*(error|corrupt)')"
echo "alt $(for a in bau bau-aarch64 bau-0.9-aarch64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.0-fc7f0fc schluessel ansicht s4-proto vollbau-0.8; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | cut -d' ' -f1)"
echo "neu $(for a in quelle-0.9.0-d932f58 quelle-0.9.0-9c8aa56 quelle-0.9.0-fd806d0 vollbau-0.9-s3/s3-x86-a4 vollbau-0.9-s3/s3-x86-b4; do find "$a" -xdev -printf '%p %y %m %s %T@\n'; done | sort | sha256sum | cut -d' ' -f1)"
echo "dl $( (cd dl && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum) | sha256sum | cut -d' ' -f1)"
echo "toolchain_x86 $(bau/host/bin/x86_64-linux-gcc --version | head -1)"
echo "toolchain_arm $(bau-0.9-aarch64/host/bin/aarch64-linux-gcc --version | head -1)"
echo 'int main(void){return 0;}' > /tmp/tvs-t.c
bau/host/bin/x86_64-linux-gcc -o /tmp/tvs-t-x86 /tmp/tvs-t.c && echo "kompiliert_x86 $(file -b /tmp/tvs-t-x86 | cut -c1-40)"
bau-0.9-aarch64/host/bin/aarch64-linux-gcc -o /tmp/tvs-t-arm /tmp/tvs-t.c && echo "kompiliert_arm $(file -b /tmp/tvs-t-arm | cut -c1-40)"
rm -f /tmp/tvs-t.c /tmp/tvs-t-x86 /tmp/tvs-t-arm
ls vollbau-0.9-s3 | tr '\n' ' '; echo
