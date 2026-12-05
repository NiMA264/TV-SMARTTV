#!/bin/bash
# Nur lesend: Zustand von TVSMART-Bau vor/nach der VHDX-Kompaktierung.
#   bash kompakt-zustand.sh vorher|nachher
AKTIV="bau bau-aarch64 bau-0.9-aarch64 bau-0.9.1-c4 bau-0.9.1-rp64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.1-d59aef4 quelle-0.9.1-25da618 schluessel ansicht s4-proto"
echo "== $1 $(date -u +%FT%TZ)"
echo "== Prozesse (ohne Kernel-Threads)"
ps -eo pid,ppid,etimes,comm,args --no-headers | awk '$4 !~ /^\[/' | grep -v -e 'ps -eo' -e 'kompakt-zustand' -e awk -e 'grep -v'
echo "== Bau-/Emulatorprozesse: $(pgrep -c -f 'make|qemu|gcc|cc1|ld |tar |xz ' || true)"
echo "== df"; df -B1 / | tail -1
echo "== Dateisystem"; D=$(findmnt -no SOURCE /); echo "geraet $D"
tune2fs -l $D 2>/dev/null | grep -E 'Filesystem state|Errors behavior|Last checked|Mount count|Filesystem features'
echo "ext4-Fehler im Kernelprotokoll: $(dmesg 2>/dev/null | grep -ciE 'EXT4-fs (error|warning)|I/O error' )"
echo "== Fingerabdruck aktive Ordner"
cd /opt/tvsmart && for a in $AKTIV; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | cut -d' ' -f1
echo "== Inhalt /opt/tvsmart"; ls -1A /opt/tvsmart | tr '\n' ' '; echo
echo "== Toolchains"
for g in /opt/tvsmart/bau-0.9.1-rp64/host/bin/aarch64-linux-gcc /opt/tvsmart/bau-0.9.1-c4/host/bin/aarch64-linux-gcc /opt/tvsmart/bau/host/bin/x86_64-buildroot-linux-musl-gcc; do
  if [ -x "$g" ]; then
    echo "$g: $($g --version | head -1)"
    printf 'int main(void){return 0;}\n' > /tmp/tvs-tc.c
    $g -O2 -static -o /tmp/tvs-tc.bin /tmp/tvs-tc.c && echo "  kompiliert: $(file -b /tmp/tvs-tc.bin | cut -d, -f1-2)" || echo "  KOMPILIEREN FEHLGESCHLAGEN"
    rm -f /tmp/tvs-tc.bin
  else echo "$g: FEHLT"; fi
done
ls -1 /opt/tvsmart/*/host/bin/*-buildroot-linux-musl-gcc 2>/dev/null | sed 's/^/vorhanden: /'
