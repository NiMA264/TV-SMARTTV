#!/bin/sh
# Nur lesende Nachpruefung nach dem Entfernen von s3-arm-a, s3-arm-a2, s3-arm-b2 (2026-11-28).
echo "start $(date -u +%FT%TZ)"
df -B1 / | tail -n 1
for p in /opt/tvsmart/vollbau-0.9-s3/s3-arm-a /opt/tvsmart/vollbau-0.9-s3/s3-arm-a2 /opt/tvsmart/vollbau-0.9-s3/s3-arm-b2; do
	[ -e "$p" ] && echo "NOCH DA $p" || echo "entfernt $p"
done
for p in /opt/tvsmart/vollbau-0.9-s3/s3-arm-a3 /opt/tvsmart/vollbau-0.9-s3/s3-arm-b3 /opt/tvsmart/vollbau-0.9-s3/s3-x86-a /opt/tvsmart/vollbau-0.9-s3/s3-x86-b \
	/opt/tvsmart/bau /opt/tvsmart/bau-aarch64 /opt/tvsmart/bau-0.9-aarch64 /opt/tvsmart/dl /opt/tvsmart/buildroot-2026.02.3 \
	/opt/tvsmart/quelle-0.9.0-fd806d0 /opt/tvsmart/schluessel; do
	[ -d "$p" ] && echo "vorhanden $p eintraege=$(ls -A "$p" | wc -l)" || echo "FEHLT $p"
done
for d in s3-arm-a3 s3-arm-b3 s3-x86-a s3-x86-b; do
	(cd /opt/tvsmart/vollbau-0.9-s3/$d/images && sha256sum -c --quiet ../../../quelle-0.9.0-fd806d0/docs/nachweise/0.9.0/os/bau*/$d-*.sha256 2>/dev/null) ; echo "$d bild_pruefung_exit $?"
done
find /opt/tvsmart/dl -type f -links 1 | wc -l | sed 's/^/dl_dateien_mit_einem_link /'
find /opt/tvsmart/dl -type f | wc -l | sed 's/^/dl_dateien /'
/opt/tvsmart/bau/host/bin/x86_64-linux-gcc --version | head -n 1
/opt/tvsmart/bau-0.9-aarch64/host/bin/aarch64-linux-gcc --version | head -n 1
/opt/tvsmart/bau-0.9-aarch64/host/sbin/mke2fs -V 2>&1 | head -n 1
dmesg | grep -ciE 'ext4.*error|i/o error' | sed 's/^/kernel_fehler /'
echo "ende $(date -u +%FT%TZ)"
