#!/bin/sh
# Nach genimage (ARM64, ab S3): Installationsmedium installation.img aus disk.img (Tabellenvorlage), system.img und
# wiederherstellung.img, siehe os/bauhost/installation-medium.sh. Signiert mit dem Test-Aktualisierungsschluessel
# (/opt/tvsmart/schluessel, testschluessel.sh), wie die Pakete der Abnahme; kein produktiver Schluessel.
set -e
BOARD_DIR=$(cd "$(dirname "$0")" && pwd)
U=$(ls -d "$BUILD_DIR"/uboot-*/tools 2>/dev/null | head -n 1)
TVS_UBOOT_WERKZEUGE=$U TVS_DTC_ORDNER=$HOST_DIR/bin sh "$BOARD_DIR/../../../bauhost/installation-medium.sh" "$BINARIES_DIR" \
	"$BINARIES_DIR/installation.img" "${TVS_SYSTEM_VERSION:-0.8.0}" "${TVS_SYSTEM_FOLGE:-800}" gut > "$BINARIES_DIR/installation.werte"
python3 -I "$BOARD_DIR/../../../bauhost/mbr.py" liste "$BINARIES_DIR/disk.img" >> "$BINARIES_DIR/installation.werte"
cat "$BINARIES_DIR/installation.werte"
