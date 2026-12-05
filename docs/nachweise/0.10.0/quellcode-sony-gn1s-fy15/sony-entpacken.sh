#!/bin/sh
# Entpackt die Sony-Quellpakete (nur Daten) in einen eigenen Arbeitsordner der Bau-Distribution. Nichts wird ausgefuehrt.
set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Z=/mnt/e/DevTools/tvsmart-arbeit/quellcode/sony-gn1s-fy15
A=/opt/tvsmart/quellcode-sony-gn1s-fy15
[ -e "$A" ] && { echo "existiert schon: $A"; exit 1; }
mkdir -p "$A/linux" "$A/uboot"
for t in linux:"$Z/linux-3.0/linux-3.0-archive.tar.gz" uboot:"$Z/u-boot-2011.12/u-boot-2011.12-archive.tar.gz"; do
	n=${t%%:*}; f=${t#*:}
	echo "== README $n"; tar -xzOf "$f" ./README.md; echo
	tar -xzOf "$f" "$(tar -tzf "$f" | grep -v README | grep -v '/$')" > "$A/$n.innen"
	echo "innen: $(file -b "$A/$n.innen")"
	case "$(file -b "$A/$n.innen")" in
		gzip*) tar -xzf "$A/$n.innen" -C "$A/$n" --no-same-owner --no-same-permissions ;;
		*) tar -xf "$A/$n.innen" -C "$A/$n" --no-same-owner --no-same-permissions ;;
	esac
	rm -f "$A/$n.innen"   # eigene Zwischendatei dieses Laufs
	echo "$n: $(find "$A/$n" -type f | wc -l) Dateien, $(du -sm "$A/$n" | cut -f1) MB"
	ls "$A/$n" | head
done
