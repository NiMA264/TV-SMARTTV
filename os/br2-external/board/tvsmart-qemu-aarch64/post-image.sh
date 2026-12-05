#!/bin/sh
# Vor genimage (ARM64):
#  1. Steuerpartition mit der Bootsteuerung A/B fuer U-Boot (steuerung.roh)
#  2. Stellvertreter des manipulationsgeschuetzten Speichers fuer den Anti-Rollback-Zaehler (sicher.img, 64 MiB,
#     zweite Flash-Bank der Maschine; auf einem Geraet RPMB oder OTP). Gehoert zur Maschine, nicht zum Datentraeger.
#  3. Devicetree fuer Linux aus der Maschine qemu virt, ohne Zufallswerte und ohne Flash-Knoten (Linux soll den
#     Zaehlerspeicher nicht sehen)
#  4. Systempartition A als Slot-Abbild (system.img): Dateisystem, dm-verity-Hash-Baum, signiertes FIT
#  5. Devicetree der Firmware mit dem oeffentlichen Startschluessel (tvs-start-schluessel.dtb, required = "conf")
#  6. Wiederherstellungssystem (ab S3) als verkleinertes Slot-Abbild (wiederherstellung.img, 24 MiB, Rolle
#     "wiederherstellung"): ext4 aus BusyBox, musl, libsodium, tvs-signatur, tvs-update und tvs-wiederherstellung des
#     fertigen Zielsystems, Hash-Baum, signiertes FIT mit demselben Kernel und Devicetree
# Der Kernel steht ab S3 gzip-komprimiert im FIT (gzip -9n, ohne Namen und Zeit, reproduzierbar).
# Ohne Buildroot-Umgebung (Einheitstest update_test.sh) entsteht nur Schritt 1.
set -e
BOARD_DIR=$(cd "$(dirname "$0")" && pwd)
MIB=1048576

# Block im Format der Bootsteuerung (1024 Bytes): Zeilen name=wert, '#'-Auffuellung, Pruefsumme ab 0x380.
block() {  # block TEXTDATEI AUSGABE
	n=$(wc -c < "$1")
	{ cat "$1"; head -c $((895 - n)) /dev/zero | tr '\000' '#'; printf '\n'; } > "$2"
	printf 'pruef=%s\n' "$(sha256sum "$2" | cut -c1-64)" > "$2.pruef"
	m=$(wc -c < "$2.pruef")
	{ cat "$2.pruef"; head -c $((127 - m)) /dev/zero | tr '\000' '#'; printf '\n'; } >> "$2"
	rm -f "$2.pruef"
	[ "$(wc -c < "$2")" = 1024 ]
}

ROH="$BINARIES_DIR/steuerung.roh"
ARBEIT="$BINARIES_DIR/steuerung-arbeit"
rm -rf "$ARBEIT"; mkdir -p "$ARBEIT"
head -c $MIB /dev/zero > "$ROH"
printf 'tvs_env=1\naktiv=A\ngut_A=1\n' > "$ARBEIT/text"
block "$ARBEIT/text" "$ARBEIT/block"
dd if="$ARBEIT/block" of="$ROH" bs=512 seek=0 conv=notrunc 2>/dev/null
dd if="$ARBEIT/block" of="$ROH" bs=512 seek=64 conv=notrunc 2>/dev/null
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$ROH"
[ -n "${BUILD_DIR:-}" ] || { rm -rf "$ARBEIT"; exit 0; }

# ---------- 2. Zaehlerspeicher (Stellvertreter) ----------
# Geloeschter NOR-Flash ist 0xff. Zwei Kopien in den ersten beiden 256-KiB-Sektoren, Zaehler anfangs 0.
SICHER="$BINARIES_DIR/sicher.img"
head -c $((64 * MIB)) /dev/zero | tr '\000' '\377' > "$SICHER"
printf 'tvs_sicher=1\ntvs_minfolge=0\ntvs_minwh=0\n' > "$ARBEIT/sicher"
block "$ARBEIT/sicher" "$ARBEIT/sicher.block"
dd if="$ARBEIT/sicher.block" of="$SICHER" bs=1024 seek=0 conv=notrunc 2>/dev/null
dd if="$ARBEIT/sicher.block" of="$SICHER" bs=1024 seek=256 conv=notrunc 2>/dev/null
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$SICHER"

# ---------- 3. Devicetree fuer Linux ----------
# Gleiche Maschine wie qemu-lauf-aarch64.sh (virt, Cortex-A72, 2 Kerne, 512 MiB; RAM passt U-Boot beim Start an),
# ausdruecklich mit U-Boot als Firmware und der Flash-Bank des Zaehlerspeichers: Ohne Firmware legt QEMU zusaetzlich
# einen GPIO-Baustein (pl061, gpio-keys) an, den die Maschine mit Firmware nicht hat; Linux stuerzte beim Zugriff
# darauf vor der Konsole ab (Befund arm64-h-01).
qemu-system-aarch64 -machine virt,dumpdtb="$ARBEIT/virt.dtb" -accel tcg -cpu cortex-a72 -smp 2 -m 512 \
	-bios "$BINARIES_DIR/u-boot.bin" -drive if=pflash,unit=1,format=raw,readonly=on,file="$SICHER" \
	-display none -serial null -nodefaults >/dev/null 2>&1 || true
[ -s "$ARBEIT/virt.dtb" ] || { echo "qemu-system-aarch64 dumpdtb fehlgeschlagen"; exit 1; }
"$HOST_DIR/bin/dtc" -q -I dtb -O dts "$ARBEIT/virt.dtb" > "$ARBEIT/virt.dts"
# Zufallswerte entfernen (sonst nicht reproduzierbar; U-Boot und Kernel erzeugen eigene), Flash-Knoten entfernen.
sed -e '/rng-seed = /d' -e '/kaslr-seed = /d' -e '/^\tflash@[0-9a-f]* {$/,/^\t};$/d' "$ARBEIT/virt.dts" > "$ARBEIT/linux.dts"
! grep -q 'cfi-flash' "$ARBEIT/linux.dts" || { echo "Flash-Knoten nicht entfernt"; exit 1; }
! grep -q 'arm,pl061' "$ARBEIT/linux.dts" || { echo "Devicetree nicht aus der Maschine mit Firmware (pl061)"; exit 1; }
"$HOST_DIR/bin/dtc" -q -I dts -O dtb -o "$BINARIES_DIR/linux.dtb" "$ARBEIT/linux.dts"

# ---------- 4. Systempartition A ----------
SCHLUESSEL=${TVS_STARTSCHLUESSEL:-/opt/tvsmart/schluessel/start}
MKIMAGE=$(ls "$BUILD_DIR"/uboot-*/tools/mkimage 2>/dev/null | head -n 1)
[ -x "$MKIMAGE" ] || { echo "mkimage aus dem U-Boot-Bau fehlt"; exit 1; }
FOLGE=${TVS_SYSTEM_FOLGE:-800}
# Mindestzaehler nach bestaetigtem Betrieb: Vorgaengerversion bleibt als Rueckfall startbar (N-1).
FOLGE_MIN=${TVS_SYSTEM_FOLGE_MIN:-$((FOLGE - 1))}
gzip -9 -n -c "$BINARIES_DIR/Image" > "$ARBEIT/Image.gz"
MKIMAGE=$MKIMAGE TVS_DTC_ORDNER=$HOST_DIR/bin TVS_ROLLE=system sh "$BOARD_DIR/slot-bauen.sh" "$BINARIES_DIR/rootfs.ext2" "$ARBEIT/Image.gz" \
	"$BINARIES_DIR/linux.dtb" "${TVS_SYSTEM_VERSION:-0.8.0}" "$FOLGE" "$FOLGE_MIN" "$SCHLUESSEL" "$BINARIES_DIR/system.img" \
	> "$BINARIES_DIR/system.werte"
mv -f "$BINARIES_DIR/system.img.itb" "$BINARIES_DIR/tvs.itb"

# ---------- 6. Datenpartition und Wiederherstellungssystem ----------
# Leere Datenpartition (bis 0.9.0-R1 von genimage mit denselben Werten erzeugt). Das Wiederherstellungssystem
# enthaelt sie gzip-komprimiert und schreibt sie bei Werkseinstellungen und Erstinstallation zurueck.
head -c $((16 * MIB)) /dev/zero > "$BINARIES_DIR/daten.ext4"
"$HOST_DIR/sbin/mke2fs" -q -t ext4 -L TVS-DATEN -U 7c0e5b1a-2f6d-4c1e-9a7b-0d5e3f1a2b3c \
	-E hash_seed=3b1f4c2e-8a7d-4e6f-b1c2-9d0e8f7a6b5c,root_owner=0:0 "$BINARIES_DIR/daten.ext4" >/dev/null
"$HOST_DIR/sbin/e2fsck" -fn "$BINARIES_DIR/daten.ext4" >/dev/null
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$BINARIES_DIR/daten.ext4"
# Nur das Noetige aus dem fertigen Zielsystem (gleiche Programme wie im System, kein eigener Quellstand). Bibliotheken
# ueber die NEEDED-Eintraege und den Programminterpreter der ELF-Dateien, rekursiv.
WH=$ARBEIT/wh
READELF=$(ls "$HOST_DIR"/bin/*-readelf 2>/dev/null | head -n 1)
[ -x "$READELF" ] || { echo "readelf der Toolchain fehlt"; exit 1; }
mkdir -p "$WH/bin" "$WH/sbin" "$WH/usr/bin" "$WH/usr/sbin" "$WH/usr/lib" "$WH/usr/libexec" "$WH/lib" "$WH/etc/tvs" \
	"$WH/dev" "$WH/proc" "$WH/sys" "$WH/run" "$WH/tmp" "$WH/daten" "$WH/root"
kopiere() {  # kopiere PFAD_IM_ZIELSYSTEM: Datei oder Verweis samt Ziel (innerhalb des Zielsystems)
	[ -e "$WH/$1" ] || [ -L "$WH/$1" ] && return 0
	[ -e "$TARGET_DIR/$1" ] || { echo "Wiederherstellung: $1 fehlt im Zielsystem"; exit 1; }
	mkdir -p "$WH/$(dirname "$1")"
	cp -a "$TARGET_DIR/$1" "$WH/$1"
	if [ -L "$TARGET_DIR/$1" ]; then
		z=$(readlink "$TARGET_DIR/$1")
		case "$z" in /*) kopiere "${z#/}" ;; *) kopiere "$(dirname "$1")/$z" ;; esac
	fi
}
bibliotheken() {  # bibliotheken PFAD: Interpreter und NEEDED einer ELF-Datei, rekursiv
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
# Werkzeuge, die tvs-wiederherstellung und tvs-update brauchen, muessen als BusyBox-Verweis vorhanden sein.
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
MKIMAGE=$MKIMAGE TVS_DTC_ORDNER=$HOST_DIR/bin TVS_ROLLE=wiederherstellung sh "$BOARD_DIR/slot-bauen.sh" "$ARBEIT/wh.ext4" \
	"$ARBEIT/Image.gz" "$BINARIES_DIR/linux.dtb" "${TVS_SYSTEM_VERSION:-0.8.0}" "$FOLGE" "$FOLGE_MIN" "$SCHLUESSEL" \
	"$BINARIES_DIR/wiederherstellung.img" > "$BINARIES_DIR/wiederherstellung.werte"
mv -f "$BINARIES_DIR/wiederherstellung.img.itb" "$ARBEIT/wiederherstellung.itb"
echo "inhalt_kib=$(du -sk "$WH" | cut -f1)" >> "$BINARIES_DIR/wiederherstellung.werte"

# ---------- 5. Devicetree der Firmware mit Pruefschluessel ----------
printf '/dts-v1/;\n/ {\n};\n' > "$ARBEIT/schluessel.dts"
"$HOST_DIR/bin/dtc" -I dts -O dtb -o "$BINARIES_DIR/tvs-start-schluessel.dtb" "$ARBEIT/schluessel.dts"
# mkimage schreibt den oeffentlichen Schluessel nur beim Signieren in die DTB: dazu eine Kopie neu signieren (die
# Kopie wird verworfen; ein erneut signiertes FIT ist nicht bytegleich, weil die Stringtabelle waechst).
cp "$BINARIES_DIR/tvs.itb" "$ARBEIT/kopie.itb"
PATH=$HOST_DIR/bin:$PATH "$MKIMAGE" -F -k "$SCHLUESSEL" -K "$BINARIES_DIR/tvs-start-schluessel.dtb" -r "$ARBEIT/kopie.itb" > /dev/null
# Das ausgelieferte FIT muss gegen genau diese Schluessel-DTB pruefbar sein (wie U-Boot: required = "conf").
CHECK=$(dirname "$MKIMAGE")/fit_check_sign
for f in "$BINARIES_DIR/tvs.itb" "$ARBEIT/wiederherstellung.itb"; do
	"$CHECK" -f "$f" -k "$BINARIES_DIR/tvs-start-schluessel.dtb" -c tvs > "$ARBEIT/pruefung.txt" 2>&1 \
		|| { cat "$ARBEIT/pruefung.txt"; echo "FIT $f nicht gegen den Startschluessel pruefbar"; exit 1; }
done
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$BINARIES_DIR/tvs-start-schluessel.dtb" "$BINARIES_DIR/tvs.itb" "$BINARIES_DIR/system.img" \
	"$BINARIES_DIR/wiederherstellung.img"
rm -rf "$ARBEIT"
