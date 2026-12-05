#!/bin/sh
# Bau ODROID-C4 (0.9.1 M1) aus einem Git-Export, ohne Netz (Proxy ins Leere), Ausgabe /opt/tvsmart/bau-0.9.1-c4.
#   sh bau-c4.sh COMMIT
set -eu
C=$1
P=/mnt/f/Projekte/TV-SMARTTV
Q=/opt/tvsmart/quelle-0.9.1-$C
AUS=/opt/tvsmart/bau-0.9.1-c4
BR=/opt/tvsmart/buildroot-2026.02.3
L=/mnt/e/DevTools/tvsmart-arbeit/bau-c4
mkdir -p "$L"
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
unset PERL_MM_OPT CDPATH
# Kein Netz: jeder Download scheitert sofort und wird sichtbar
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 ftp_proxy=http://127.0.0.1:9 \
	HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 no_proxy= GIT_ALLOW_PROTOCOL=file
export TVS_SYSTEM_VERSION=0.9.1 TVS_SYSTEM_FOLGE=810
export SOURCE_DATE_EPOCH=1795564800 E2FSPROGS_FAKE_TIME=1795564800 E2FSCK_TIME=1795564800
export TVS_MEDIEN_QUELLE=/opt/tvsmart/bau/target/usr/share/tvs/medien
echo "beginn $(date -u +%FT%TZ) commit=$C" > "$L/zeiten.txt"
df -B1 / | tail -1 >> "$L/zeiten.txt"
if [ ! -d "$Q" ]; then
	mkdir -p "$Q"
	git -C "$P" archive "$C" | tar -x -C "$Q"
fi
make -C "$BR" O="$AUS" BR2_EXTERNAL="$Q/os/br2-external" tvsmart_odroid_c4_defconfig > "$L/defconfig.log" 2>&1
# Folgebau: U-Boot und Oberflaeche mit dem neuen Quellstand neu bauen (Fragment/Umgebung, lokale Quelle)
if [ -d "$AUS/build" ]; then
	make -C "$AUS" uboot-dirclean tvs-oberflaeche-dirclean >> "$L/defconfig.log" 2>&1
	# Geaenderte Kernelfragmente erkennt Buildroot nicht: dann Kernel neu entpacken und bauen
	[ "${TVS_LINUX_NEU:-0}" = 1 ] && make -C "$AUS" linux-dirclean >> "$L/defconfig.log" 2>&1
fi
make -C "$AUS" source > "$L/source.log" 2>&1 || { echo "QUELLEN FEHLEN (Download noetig)"; tail -20 "$L/source.log"; exit 3; }
echo "quellen_vollstaendig $(date -u +%FT%TZ)" >> "$L/zeiten.txt"
make -C "$AUS" > "$L/bau.log" 2>&1 || { echo "BAU FEHLGESCHLAGEN"; tail -40 "$L/bau.log"; exit 1; }
echo "ende $(date -u +%FT%TZ)" >> "$L/zeiten.txt"
df -B1 / | tail -1 >> "$L/zeiten.txt"
du -sb "$AUS" >> "$L/zeiten.txt"
ls -l "$AUS/images" > "$L/images.txt"
echo FERTIG
