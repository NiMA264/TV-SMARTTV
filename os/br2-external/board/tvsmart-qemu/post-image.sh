#!/bin/sh
# Vor genimage: Steuerpartition mit GRUB-Konfiguration und Bootsteuerung (grubenv) erzeugen.
# Feste UUID, fester Hash-Seed und feste Zeit, damit gleiche Quellen ein gleiches Abbild ergeben.
set -e
BOARD_DIR=$(dirname "$0")
INHALT="$BINARIES_DIR/steuerung-inhalt"
rm -rf "$INHALT"
mkdir -p "$INHALT/boot/grub"
install -m 0644 "$BOARD_DIR/grub.cfg" "$INHALT/boot/grub/grub.cfg"
# grubenv und Sicherung grubenv.b: genau 1024 Bytes, Kopfzeile, Werte, mit # aufgefuellt.
for d in grubenv grubenv.b; do
	printf '# GRUB Environment Block\ntvs_env=1\naktiv=A\ngut_A=1\n' > "$INHALT/boot/grub/$d"
	n=$(wc -c < "$INHALT/boot/grub/$d")
	head -c $((1024 - n)) /dev/zero | tr '\000' '#' >> "$INHALT/boot/grub/$d"
done
find "$INHALT" -exec touch -h -d "@${SOURCE_DATE_EPOCH:-0}" {} +
rm -f "$BINARIES_DIR/steuerung.ext4"
"$HOST_DIR/sbin/mke2fs" -q -t ext4 -L TVS-STEUERUNG -O ^64bit,^metadata_csum -b 1024 \
	-U 5e1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b -E hash_seed=1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d \
	-d "$INHALT" "$BINARIES_DIR/steuerung.ext4" 8M
rm -rf "$INHALT"
