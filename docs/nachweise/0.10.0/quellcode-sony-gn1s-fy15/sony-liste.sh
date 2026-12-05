#!/bin/sh
# Nur auflisten: Aufbau der beiden Sony-Quellpakete (keine Ausfuehrung, kein Entpacken)
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Z=/mnt/e/DevTools/tvsmart-arbeit/quellcode/sony-gn1s-fy15
for a in "$Z/linux-3.0/linux-3.0-archive.tar.gz" "$Z/u-boot-2011.12/u-boot-2011.12-archive.tar.gz"; do
	echo "== $a"
	tar -tzvf "$a" | head -n 15
	echo "Eintraege: $(tar -tzf "$a" | wc -l)"
	echo "Verschachtelte Archive:"; tar -tzf "$a" | grep -E '\.(tar|tgz|tar\.gz|tar\.bz2|zip|7z|xz)$' | head -n 20
done
