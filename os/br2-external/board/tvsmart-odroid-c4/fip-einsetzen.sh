#!/bin/sh
# Traegt den signierten Amlogic-Bootloader (u-boot.bin.sd.bin, aus u-boot-tvs.bin mit den Amlogic-Startbausteinen
# erzeugt) in eine KOPIE von disk.img ein. Schreibt nie auf ein Geraet (/dev/...), nie in das Original.
# Nur nach gesonderter Freigabe verwenden (Download der Startbausteine, siehe docs/hardware-pilot/odroid-c4).
#   sh fip-einsetzen.sh disk.img u-boot.bin.sd.bin AUSGABE.img
# Vorgehen wie in der U-Boot-Doku (doc/board/amlogic/pre-generated-fip.rst): Bytes 0-439 (Bootcode des MBR) und ab
# Sektor 1; die Partitionstabelle (Bytes 440-511) bleibt. Prueft vorher und nachher.
set -eu
DISK=$1 FIP=$2 AUS=$3
MIB=1048576
case "$AUS" in /dev/*) echo "Ausgabe darf kein Geraet sein: $AUS"; exit 2 ;; esac
[ -f "$DISK" ] && [ -f "$FIP" ] || { echo "Eingaben fehlen"; exit 2; }
[ ! -e "$AUS" ] || { echo "Ausgabe existiert schon: $AUS"; exit 2; }
groesse=$(wc -c < "$FIP")
[ "$groesse" -le $((3 * MIB)) ] || { echo "Bootloader $groesse Bytes, Platz bis 3 MiB"; exit 1; }
[ "$(dd if="$DISK" bs=1 skip=510 count=2 2>/dev/null | od -An -tx1 | tr -d ' ')" = 55aa ] || { echo "kein MBR"; exit 1; }
leer() { [ "$(dd if="$1" bs=1 skip="$2" count="$3" 2>/dev/null | tr -d '\000' | wc -c)" = 0 ]; }
leer "$DISK" 0 440 && leer "$DISK" 512 $((3 * MIB - 512)) || { echo "Bootloaderbereich in $DISK nicht leer"; exit 1; }
tabelle=$(dd if="$DISK" bs=1 skip=440 count=72 2>/dev/null | sha256sum)
zaehler=$(dd if="$DISK" bs=1024 skip=3072 count=1024 2>/dev/null | sha256sum)
cp "$DISK" "$AUS"
dd if="$FIP" of="$AUS" conv=fsync,notrunc bs=512 skip=1 seek=1 2>/dev/null
dd if="$FIP" of="$AUS" conv=fsync,notrunc bs=1 count=440 2>/dev/null
[ "$(dd if="$AUS" bs=1 skip=440 count=72 2>/dev/null | sha256sum)" = "$tabelle" ] || { echo "Partitionstabelle veraendert"; rm -f "$AUS"; exit 1; }
[ "$(dd if="$AUS" bs=1024 skip=3072 count=1024 2>/dev/null | sha256sum)" = "$zaehler" ] || { echo "Zaehlerbereich veraendert"; rm -f "$AUS"; exit 1; }
cmp -s "$DISK" "$AUS" && { echo "nichts eingetragen"; rm -f "$AUS"; exit 1; }
echo "bootloader_bytes=$groesse sha256_fip=$(sha256sum "$FIP" | cut -c1-64) sha256_abbild=$(sha256sum "$AUS" | cut -c1-64)"
