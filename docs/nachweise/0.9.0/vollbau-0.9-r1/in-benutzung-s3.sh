#!/bin/sh
# Prueft (nur lesend), ob ein Prozess in TVSMART-Bau einen der vier freigegebenen Ordner als cwd, root, exe oder offene Datei nutzt.
echo "== $(date -u +%FT%TZ) Benutzung der vier Ordner"
n=0
for p in /proc/[0-9]*; do
	for l in "$p/cwd" "$p/root" "$p/exe" "$p"/fd/*; do
		z=$(readlink "$l" 2>/dev/null) || continue
		case "$z" in /opt/tvsmart/vollbau-0.9-s3/s3-x86-a|/opt/tvsmart/vollbau-0.9-s3/s3-x86-a/*|/opt/tvsmart/vollbau-0.9-s3/s3-x86-b|/opt/tvsmart/vollbau-0.9-s3/s3-x86-b/*|/opt/tvsmart/vollbau-0.9-s3/s3-arm-a3|/opt/tvsmart/vollbau-0.9-s3/s3-arm-a3/*|/opt/tvsmart/vollbau-0.9-s3/s3-arm-b3|/opt/tvsmart/vollbau-0.9-s3/s3-arm-b3/*)
			echo "IN BENUTZUNG pid=${p#/proc/} $(tr '\0' ' ' < $p/cmdline | cut -c1-120) -> $z"; n=$((n+1));;
		esac
	done
done
echo "treffer=$n"
echo "make/bau-Prozesse: $(ps -eo pid,args | grep -E '[m]ake|[b]au\.mjs' | wc -l)"
grep -E ' /opt/tvsmart/vollbau-0.9-s3/' /proc/mounts | sed 's/^/mount: /'
echo "mounts_darunter=$(grep -c ' /opt/tvsmart/vollbau-0.9-s3/' /proc/mounts)"
