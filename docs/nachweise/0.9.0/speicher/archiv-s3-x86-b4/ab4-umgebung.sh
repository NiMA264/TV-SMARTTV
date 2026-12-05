#!/bin/sh
# Fingerabdruck der Umgebung vor/nach dem Archivieren von s3-x86-b4 (2026-11-29). Nur lesend, ohne make.
set -u
AUS=/mnt/e/DevTools/tvsmart-arbeit/archiv-b4
echo "== $1 $(date -u +%FT%TZ)"
cd /opt/tvsmart || exit 1
[ -s $AUS/hl-aussen.txt ] && echo "summe_hl_aussen $(xargs -d '\n' sha256sum < $AUS/hl-aussen.txt | awk '{print $1}' | LC_ALL=C sort | sha256sum | cut -d' ' -f1)"
echo "summe_dl $( (cd dl && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum) | sha256sum | cut -d' ' -f1)"
echo "fingerabdruck_alt $(for a in bau bau-aarch64 bau-0.9-aarch64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.0-fc7f0fc schluessel ansicht s4-proto vollbau-0.8; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | cut -d' ' -f1)"
echo "fingerabdruck_neu_ohne_b4 $(for a in quelle-0.9.0-d932f58 quelle-0.9.0-9c8aa56 quelle-0.9.0-fd806d0 quelle-0.9.0-459ef7c vollbau-0.9-s3/s3-x86-a4; do find "$a" -xdev -printf '%p %y %m %s %T@\n'; done | sort | sha256sum | cut -d' ' -f1)"
