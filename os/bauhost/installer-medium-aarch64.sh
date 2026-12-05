#!/bin/sh
# Baut aus einem fertigen aarch64-Bau ein bootfaehiges Installationsmedium (installer-aarch64.img) fuer das
# Emulatorprofil qemu-aarch64 (U-Boot als Firmware). System A erhaelt start=installer (dritter Boot-Modus) und die
# Kompatibilitaetstabelle; die Installation bleibt gesperrt (kein installer_testziel).
#
# Anders als x86 traegt das aarch64-System dm-verity im signierten FIT. Das rootfs.ext2 selbst ist aber ein
# gewoehnliches ext2 (der Hash-Baum und das FIT entstehen erst in slot-bauen.sh). Deshalb: das gewoehnliche rootfs
# anpassen und das Slot-Abbild mit dem PROJEKTEIGENEN Testschluessel NEU signieren (wie der normale Bau, kein
# Umgehen eines Schutzes). Nur fuer die Emulatorpruefung, kein Nachweis fuer einen echten Fernseher.
#   sh installer-medium-aarch64.sh BAU_DIR PROJEKT AUSGABE.img KOMPAT.tsv
set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
BAU=$1 PROJEKT=$2 AUS=$3 TSV=$4
IMG=$BAU/images
BOARD=$PROJEKT/os/br2-external/board/tvsmart-qemu-aarch64
GENIMAGE="$BAU/host/bin/genimage"
export PATH="$BAU/host/bin:$BAU/host/sbin:$PATH"
VERSION=${TVS_SYSTEM_VERSION:-0.10.0}
FOLGE=${TVS_SYSTEM_FOLGE:-800}
FOLGE_MIN=${TVS_SYSTEM_FOLGE_MIN:-$((FOLGE - 1))}
SCHLUESSEL=${TVS_STARTSCHLUESSEL:-/opt/tvsmart/schluessel/start}

for f in rootfs.ext2 Image linux.dtb steuerung.roh daten.ext4 wiederherstellung.img; do
	[ -f "$IMG/$f" ] || { echo "$f fehlt in $IMG (erst vollstaendig bauen)"; exit 1; }
done
[ -x "$GENIMAGE" ] || { echo "genimage fehlt: $GENIMAGE"; exit 1; }
[ -f "$TSV" ] || { echo "Kompatibilitaetstabelle fehlt: $TSV"; exit 1; }
[ -f "$SCHLUESSEL/tvs-start.key" ] && [ -f "$SCHLUESSEL/tvs-start.crt" ] || { echo "Startschluessel fehlt in $SCHLUESSEL"; exit 1; }
MKIMAGE=$(ls "$BAU"/build/uboot-*/tools/mkimage 2>/dev/null | head -n 1)
[ -x "$MKIMAGE" ] || { echo "mkimage aus dem U-Boot-Bau fehlt"; exit 1; }

T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/root" "$T/tmp"

# 1. Installer-Profil = Basisprofil + start=installer
cp "$BOARD/rootfs-overlay/etc/tvs/profil.conf" "$T/profil.conf"
printf '\n# USB-INSTALLER-V1: dritter Boot-Modus (Installationsmenue auf dem Geraet)\nstart=installer\n' >> "$T/profil.conf"

# 2. rootfs (gewoehnliches ext2) kopieren und anpassen
cp "$IMG/rootfs.ext2" "$T/rootfs-installer.ext2"
cat > "$T/cmds" <<EOF
cd /etc/tvs
rm profil.conf
write $T/profil.conf profil.conf
cd /usr/share/tvs
rm kompatibilitaet.tsv
write $TSV kompatibilitaet.tsv
EOF
debugfs -w -f "$T/cmds" "$T/rootfs-installer.ext2"
echo "== Kontrolle: profil.conf im Installer-System"
debugfs -R "cat /etc/tvs/profil.conf" "$T/rootfs-installer.ext2" 2>/dev/null | grep -E '^(start|name|empfang)=' || true
debugfs -R "stat /usr/share/tvs/kompatibilitaet.tsv" "$T/rootfs-installer.ext2" >/dev/null 2>&1 \
	&& echo "kompatibilitaet.tsv vorhanden" || { echo "FEHLER kompatibilitaet.tsv fehlt"; exit 1; }
# rootfs muss weiterhin genau 80 MiB mit 4096-Byte-Bloecken sein (slot-bauen.sh prueft das)
touch -d "@${SOURCE_DATE_EPOCH:-0}" "$T/rootfs-installer.ext2" 2>/dev/null || true

# 3. Slot-Abbild NEU signieren (Hash-Baum + signiertes FIT) mit dem projekteigenen Testschluessel
gzip -9 -n -c "$IMG/Image" > "$T/Image.gz"
MKIMAGE=$MKIMAGE TVS_DTC_ORDNER=$BAU/host/bin TVS_ROLLE=system sh "$BOARD/slot-bauen.sh" \
	"$T/rootfs-installer.ext2" "$T/Image.gz" "$IMG/linux.dtb" "$VERSION" "$FOLGE" "$FOLGE_MIN" \
	"$SCHLUESSEL" "$T/system-installer.img" > "$T/system-installer.werte"
echo "== Slot-Werte (Installer-System A)"; cat "$T/system-installer.werte"

# 4. Installer-Datentraeger zusammensetzen (wie genimage.cfg, System A = Installer-Slot, System B leer)
cp "$IMG/steuerung.roh" "$IMG/daten.ext4" "$IMG/wiederherstellung.img" "$T/"
cp "$T/system-installer.img" "$T/system-installer.img.in"
cat > "$T/installer.genimage.cfg" <<'EOF'
image installer-aarch64.img {
	hdimage {
		disk-signature = 0x54565332
		align = 1M
		extended-partition = 4
	}
	partition steuerung {
		partition-type = 0xda
		image = "steuerung.roh"
		size = 1M
	}
	partition system-a {
		partition-type = 0x83
		image = "system-installer.img"
		size = 96M
	}
	partition system-b {
		partition-type = 0x83
		size = 96M
	}
	partition daten {
		partition-type = 0x83
		image = "daten.ext4"
		size = 16M
	}
	partition wiederherstellung {
		partition-type = 0x83
		image = "wiederherstellung.img"
		size = 24M
	}
}
EOF

rm -f "$T/installer-aarch64.img"
"$GENIMAGE" --config "$T/installer.genimage.cfg" --inputpath "$T" --outputpath "$T" --rootpath "$T/root" --tmppath "$T/tmp"
cp "$T/installer-aarch64.img" "$AUS"
echo "installer-aarch64.img: $(wc -c < "$AUS") Bytes -> $AUS"
sha256sum "$AUS" | sed "s#$AUS#installer-aarch64.img#"
