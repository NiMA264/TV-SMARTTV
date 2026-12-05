#!/bin/sh
# Datenpartition und Wiederherstellungssystem fuer echte ARM64-Boards (ODROID-C4, RockPro64). Gleiche Schritte und
# Programmliste wie board/tvsmart-qemu-aarch64/post-image.sh (Abschnitt 6; test/c4-bsp.test.js vergleicht die Listen).
#   sh wiederherstellung-bauen.sh ARBEITSORDNER KERNEL.gz LINUX.dtb FIT-VORLAGE
# Umgebung (Buildroot): BINARIES_DIR TARGET_DIR HOST_DIR; dazu MKIMAGE, SCHLUESSEL, FOLGE, FOLGE_MIN, TVS_SYSTEM_VERSION.
# Ausgabe: daten.ext4, wiederherstellung.img, wiederherstellung.werte in BINARIES_DIR; ARBEITSORDNER/wiederherstellung.itb
set -e
ARBEIT=$1 KGZ=$2 DTB=$3 ITS=$4
HIER=$(cd "$(dirname "$0")" && pwd)
Q=$HIER/../tvsmart-qemu-aarch64
MIB=1048576
head -c $((16 * MIB)) /dev/zero > "$BINARIES_DIR/daten.ext4"
"$HOST_DIR/sbin/mke2fs" -q -t ext4 -L TVS-DATEN -U 7c0e5b1a-2f6d-4c1e-9a7b-0d5e3f1a2b3c \
	-E hash_seed=3b1f4c2e-8a7d-4e6f-b1c2-9d0e8f7a6b5c,root_owner=0:0 "$BINARIES_DIR/daten.ext4" >/dev/null
"$HOST_DIR/sbin/e2fsck" -fn "$BINARIES_DIR/daten.ext4" >/dev/null
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$BINARIES_DIR/daten.ext4"
WH=$ARBEIT/wh
READELF=$(ls "$HOST_DIR"/bin/*-readelf 2>/dev/null | head -n 1)
[ -x "$READELF" ] || { echo "readelf der Toolchain fehlt"; exit 1; }
mkdir -p "$WH/bin" "$WH/sbin" "$WH/usr/bin" "$WH/usr/sbin" "$WH/usr/lib" "$WH/usr/libexec" "$WH/lib" "$WH/etc/tvs" \
	"$WH/dev" "$WH/proc" "$WH/sys" "$WH/run" "$WH/tmp" "$WH/daten" "$WH/root"
kopiere() {
	[ -e "$WH/$1" ] || [ -L "$WH/$1" ] && return 0
	[ -e "$TARGET_DIR/$1" ] || { echo "Wiederherstellung: $1 fehlt im Zielsystem"; exit 1; }
	mkdir -p "$WH/$(dirname "$1")"
	cp -a "$TARGET_DIR/$1" "$WH/$1"
	if [ -L "$TARGET_DIR/$1" ]; then
		z=$(readlink "$TARGET_DIR/$1")
		case "$z" in /*) kopiere "${z#/}" ;; *) kopiere "$(dirname "$1")/$z" ;; esac
	fi
}
bibliotheken() {
	"$READELF" -h "$TARGET_DIR/$1" >/dev/null 2>&1 || return 0
	i=$("$READELF" -l "$TARGET_DIR/$1" 2>/dev/null | sed -n 's/.*Requesting program interpreter: \/\([^]]*\)].*/\1/p')
	[ -z "$i" ] || kopiere "$i"
	for n in $("$READELF" -d "$TARGET_DIR/$1" | sed -n 's/.*(NEEDED).*\[\(.*\)\]/\1/p'); do
		[ -e "$WH/lib/$n" ] || [ -e "$WH/usr/lib/$n" ] && continue
		if [ -e "$TARGET_DIR/lib/$n" ]; then kopiere "lib/$n"; bibliotheken "lib/$n"
		elif [ -e "$TARGET_DIR/usr/lib/$n" ]; then kopiere "usr/lib/$n"; bibliotheken "usr/lib/$n"
		else echo "Wiederherstellung: Bibliothek $n fehlt"; exit 1; fi
	done
}
kopiere bin/busybox
for d in bin sbin usr/bin usr/sbin; do
	for l in "$TARGET_DIR/$d"/*; do
		[ -L "$l" ] || continue
		case "$(readlink "$l")" in *busybox) cp -a "$l" "$WH/$d/" ;; esac
	done
done
for p in usr/bin/tvs-signatur usr/libexec/tvs-update usr/libexec/tvs-wiederherstellung \
	etc/tvs/profil.conf etc/tvs/update-schluessel etc/tvs/bau.conf; do
	kopiere "$p"
done
bibliotheken bin/busybox
bibliotheken usr/bin/tvs-signatur
mkdir -p "$WH/usr/share/tvs"
gzip -9 -n -c "$BINARIES_DIR/daten.ext4" > "$WH/usr/share/tvs/daten.ext4.gz"
for w in sh mount umount sleep cat sed grep tr head tail cut wc dd od sha256sum mke2fs partprobe sync reboot mkdir rm \
	mv cp ls printf basename dirname awk cmp zcat; do
	[ -e "$WH/bin/$w" ] || [ -e "$WH/sbin/$w" ] || [ -e "$WH/usr/bin/$w" ] || [ -e "$WH/usr/sbin/$w" ] \
		|| { echo "Wiederherstellung: Werkzeug $w fehlt (BusyBox)"; exit 1; }
done
find "$WH" -exec touch -h -d "@${SOURCE_DATE_EPOCH:-0}" {} +
head -c $((8 * MIB)) /dev/zero > "$ARBEIT/wh.ext4"
"$HOST_DIR/sbin/mke2fs" -q -t ext4 -b 4096 -O ^64bit,^has_journal -m 0 -L TVS-WH \
	-U 5e3a1c7b-9d2f-4b6e-8a1c-3f5d7e9b0a2c -E hash_seed=0c4e8a2f-6b1d-4f3a-9e7c-2d5b8f1a4c6e,root_owner=0:0 \
	-d "$WH" "$ARBEIT/wh.ext4" >/dev/null
"$HOST_DIR/sbin/e2fsck" -fn "$ARBEIT/wh.ext4" >/dev/null
MKIMAGE=$MKIMAGE TVS_DTC_ORDNER=$HOST_DIR/bin TVS_ROLLE=wiederherstellung TVS_ITS=$ITS sh "$Q/slot-bauen.sh" \
	"$ARBEIT/wh.ext4" "$KGZ" "$DTB" "${TVS_SYSTEM_VERSION:-0.8.0}" "$FOLGE" "$FOLGE_MIN" \
	"$SCHLUESSEL" "$BINARIES_DIR/wiederherstellung.img" > "$BINARIES_DIR/wiederherstellung.werte"
mv -f "$BINARIES_DIR/wiederherstellung.img.itb" "$ARBEIT/wiederherstellung.itb"
echo "inhalt_kib=$(du -sk "$WH" | cut -f1)" >> "$BINARIES_DIR/wiederherstellung.werte"
