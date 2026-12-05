#!/bin/sh
# Baut aus einem fertigen x86-Bau ein bootfaehiges USB-Installationsmedium (installer-x86_64.img).
# System A erhaelt start=installer (dritter Boot-Modus) und die Kompatibilitaetstabelle; die Installation bleibt
# gesperrt (kein installer_testziel). x86-System A traegt keine dm-verity, laesst sich also offline anpassen.
# Nur fuer die Emulatorpruefung, kein Nachweis fuer einen echten Fernseher.
#   sh installer-medium-x86.sh BAU_DIR PROJEKT AUSGABE.img KOMPAT.tsv
set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
BAU=$1 PROJEKT=$2 AUS=$3 TSV=$4
IMG=$BAU/images
BOARD=$PROJEKT/os/br2-external/board/tvsmart-qemu
GENIMAGE="$BAU/host/bin/genimage"
export PATH="$BAU/host/bin:$BAU/host/sbin:$PATH"
[ -f "$IMG/rootfs.ext2" ] || { echo "rootfs.ext2 fehlt in $IMG (erst bauen)"; exit 1; }
[ -x "$GENIMAGE" ] || { echo "genimage fehlt: $GENIMAGE"; exit 1; }
[ -f "$TSV" ] || { echo "Kompatibilitaetstabelle fehlt: $TSV"; exit 1; }

T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/root" "$T/tmp"

# Installer-Profil = Basisprofil + start=installer
cp "$BOARD/rootfs-overlay/etc/tvs/profil.conf" "$T/profil.conf"
printf '\n# USB-INSTALLER-V1: dritter Boot-Modus (Installationsmenue auf dem Geraet)\nstart=installer\n' >> "$T/profil.conf"

# System A kopieren und anpassen
cp "$IMG/rootfs.ext2" "$IMG/rootfs-installer.ext2"
cat > "$T/cmds" <<EOF
cd /etc/tvs
rm profil.conf
write $T/profil.conf profil.conf
cd /usr/share/tvs
write $TSV kompatibilitaet.tsv
EOF
debugfs -w -f "$T/cmds" "$IMG/rootfs-installer.ext2"
echo "== Kontrolle: profil.conf im Installer-System"
debugfs -R "cat /etc/tvs/profil.conf" "$IMG/rootfs-installer.ext2" 2>/dev/null | grep -E '^(start|name|empfang)=' || true
debugfs -R "stat /usr/share/tvs/kompatibilitaet.tsv" "$IMG/rootfs-installer.ext2" >/dev/null 2>&1 && echo "kompatibilitaet.tsv vorhanden" || echo "WARN kompatibilitaet.tsv fehlt"

# genimage-Konfiguration: wie Basis-disk.img, aber System A = angepasstes rootfs; Daten/Steuerung als vorhandene
# Eingabedateien (kein Neuerzeugen). Ausgabe installer-x86_64.img.
cat > "$T/installer.genimage.cfg" <<'EOF'
image installer-x86_64.img {
	hdimage {
		disk-signature = 0x54565332
	}
	partition boot {
		in-partition-table = "no"
		image = "boot.img"
		offset = 0
		size = 512
		holes = {"(440; 512)"}
	}
	partition grub {
		in-partition-table = "no"
		image = "grub.img"
		offset = 512
	}
	partition steuerung {
		partition-type = 0x83
		bootable = "true"
		image = "steuerung.ext4"
	}
	partition system-a {
		partition-type = 0x83
		image = "rootfs-installer.ext2"
		size = 96M
	}
	partition system-b {
		partition-type = 0x83
		size = 96M
	}
	partition daten {
		partition-type = 0x83
		image = "daten.ext4"
	}
}
EOF

rm -f "$IMG/installer-x86_64.img"
"$GENIMAGE" --config "$T/installer.genimage.cfg" --inputpath "$IMG" --outputpath "$IMG" --rootpath "$T/root" --tmppath "$T/tmp"
rm -f "$IMG/rootfs-installer.ext2"
cp "$IMG/installer-x86_64.img" "$AUS"
echo "installer-x86_64.img: $(wc -c < "$AUS") Bytes -> $AUS"
sha256sum "$AUS" | sed "s#$AUS#installer-x86_64.img#"
