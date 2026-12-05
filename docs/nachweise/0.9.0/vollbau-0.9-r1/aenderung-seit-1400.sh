#!/bin/sh
# Nur lesend: welche Eintraege in den Fingerabdruck-Ordnern wurden seit 2026-11-29 14:55Z geaendert (mtime) oder neu angelegt (ctime)?
cd /opt/tvsmart || exit 1
for a in bau bau-aarch64 bau-0.9-aarch64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.0-fc7f0fc schluessel ansicht s4-proto vollbau-0.8 quelle-0.9.0-d932f58 quelle-0.9.0-9c8aa56 quelle-0.9.0-fd806d0 vollbau-0.9-s3/s3-x86-a4 vollbau-0.9-s3/s3-x86-b4; do
	find "$a" -xdev \( -newermt '2026-11-29 14:00:00Z' -o -newerct '2026-11-29 14:00:00Z' \) -printf '%TY-%Tm-%TdT%TH:%TM:%TS %y %s %p\n'
done | sort
