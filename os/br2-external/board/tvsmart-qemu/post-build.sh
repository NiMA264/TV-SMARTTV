#!/bin/sh
# Nach dem Bau des Dateisystems: erste GRUB-Stufe bereitstellen, Bauangaben festhalten.
# Die GRUB-Konfiguration liegt auf der Steuerpartition (post-image.sh), nicht im System A/B.
set -e
BOARD_DIR=$(dirname "$0")

rm -rf "$TARGET_DIR/boot/grub"
# Erste GRUB-Stufe (MBR-Code) aus dem Bauordner; GRUB-Werkzeuge kommen nicht ins Zielsystem.
cp -f "$BUILD_DIR"/grub2-*/build-i386-pc/grub-core/boot.img "$BINARIES_DIR/boot.img"

# Bauangaben ohne Uhrzeit, damit gleiche Quellen ein gleiches Abbild ergeben.
mkdir -p "$TARGET_DIR/etc/tvs"
{
	echo "version=${TVS_SYSTEM_VERSION:-0.8.0}"
	# Folgenummer gegen Versionsrueckschritt: nur Aktualisierungen mit hoeherer Folge werden installiert.
	echo "folge=${TVS_SYSTEM_FOLGE:-800}"
	echo "geraet=tvsmart-qemu-x86_64"
	echo "buildroot=$(sed -n 's/^export BR2_VERSION := //p' "$BR2_CONFIG" 2>/dev/null || true)"
	echo "source_date_epoch=${SOURCE_DATE_EPOCH:-}"
} > "$TARGET_DIR/etc/tvs/bau.conf"

# Altlast aus 0.7.0, die ein inkrementeller Bau im Zielordner zuruecklaesst (Rohvideo, nicht mehr erzeugt).
rm -f "$TARGET_DIR/usr/share/tvs/medien/testvideo.y4m"

mkdir -p "$TARGET_DIR/daten"
chmod 0755 "$TARGET_DIR/etc/init.d/"S* "$TARGET_DIR/usr/libexec/"tvs-*

# DVB-Testdaten der simulierten Empfangsanlage nur, wenn das Profil sie nutzt (empfang=simuliert)
grep -qx 'empfang=simuliert' "$TARGET_DIR/etc/tvs/profil.conf" || rm -rf "$TARGET_DIR/usr/share/tvs/empfang"

# Reproduzierbarkeit (R1-S3-1, 2026-11-29): aserver aus alsa-lib traegt einen RPATH auf den Bauordner, den
# fix-rpath (patchelf 0.13) mit 'X' in Pfadlaenge ueberschreibt; damit haengt das Abbild von der Laenge des
# Bauordnerpfads ab. aserver (ALSA-Server fuer das shm-Plugin) wird nicht genutzt. libatopology ist im defconfig
# abgeschaltet (BR2_PACKAGE_ALSA_LIB_TOPOLOGY).
rm -f "$TARGET_DIR/usr/bin/aserver"
# libatopology ist im defconfig abgeschaltet; ein inkrementeller Bau aus einem aelteren Stand laesst sie im Zielordner
# zurueck (Befund Bau 0.10.0 im Ordner von 0.8.0). Sie wird nicht genutzt.
rm -f "$TARGET_DIR"/usr/lib/libatopology.so*
# Waechter dazu: keine solche X-Folge im Zielsystem (laeuft nach fix-rpath target)
if p=$(grep -rlaE 'X{32,}' "$TARGET_DIR" 2>/dev/null) && [ -n "$p" ]; then
	echo "Ueberschriebener Pfadrest (X-Folge, Laenge haengt vom Bauordner ab) im Zielsystem:"; echo "$p"; exit 1
fi
