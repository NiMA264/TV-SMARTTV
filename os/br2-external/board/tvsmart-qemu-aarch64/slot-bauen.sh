#!/bin/sh
# Baut das Abbild einer Systempartition (Slot A oder B) fuer qemu-aarch64:
#   0 MiB ........ Wurzeldateisystem (ext4, genau 80 MiB, nur lesbar eingehaengt ueber dm-verity)
#   80 MiB ....... dm-verity-Hash-Baum (Format 1, SHA-256, Salz fest aus Version und Folge)
#   82 MiB ....... FIT-Abbild (gzip-Kernel, Devicetree, signierte Angaben), hoechstens 14 MiB
#   96 MiB ....... Ende
# Mit TVS_ROLLE=wiederherstellung dasselbe Format verkleinert fuer die Wiederherstellungspartition (ab S3):
#   0 MiB Dateisystem 8 MiB, 8 MiB Hash-Baum, 10 MiB FIT (hoechstens 14 MiB), 24 MiB Ende.
# Das FIT liegt roh hinter dem Dateisystem, weil der Root-Hash im signierten FIT steht und das FIT deshalb nicht
# selbst im geschuetzten Dateisystem liegen kann.
#   sh slot-bauen.sh ROOTFS.ext4 KERNEL.gz LINUX.dtb VERSION FOLGE FOLGE_MIN SCHLUESSELORDNER AUSGABE.img
# KERNEL.gz: Kernel (Image) mit gzip komprimiert (gzip -9n, reproduzierbar); das FIT nennt compression = "gzip".
# Umgebung: MKIMAGE (mkimage aus dem U-Boot-Bau), TVS_DTC_ORDNER (dtc fuer mkimage), optional SOURCE_DATE_EPOCH,
#   TVS_ROLLE (system, Vorgabe, oder wiederherstellung), TVS_FIT_NUR=1 (nur AUSGABE.itb, ohne Slot),
#   TVS_FIT_UNSIGNIERT=1 (ohne Signaturknoten, fuer Negativtests), TVS_ITS (FIT-Vorlage eines anderen Boards,
#   Vorgabe tvs.its neben diesem Skript; ODROID-C4 ab 0.9.1).
# Ausgabe: AUSGABE.img, AUSGABE.itb und Zeilen key=value (datenbloecke, hash_start, wurzel, salz, fit_bytes, rolle).
set -eu
ROOTFS=$1 KERNEL=$2 DTB=$3 VERSION=$4 FOLGE=$5 FOLGE_MIN=$6 SCHLUESSEL=$7 AUS=$8
B=$(cd "$(dirname "$0")" && pwd)
MIB=1048576
ROLLE=${TVS_ROLLE:-system}
case "$ROLLE" in
	system) DATEN_MIB=80 FIT_MIB=82 FIT_MAX_MIB=14 SLOT_MIB=96 ;;
	wiederherstellung) DATEN_MIB=8 FIT_MIB=10 FIT_MAX_MIB=14 SLOT_MIB=24 ;;
	*) echo "Rolle $ROLLE: nur system oder wiederherstellung"; exit 1 ;;
esac
[ -x "${MKIMAGE:-}" ] || { echo "MKIMAGE fehlt"; exit 1; }
[ -n "${TVS_DTC_ORDNER:-}" ] && PATH=$TVS_DTC_ORDNER:$PATH
for z in "$FOLGE" "$FOLGE_MIN"; do
	case "$z" in ''|0*|*[!0-9]*) [ "$z" = 0 ] || { echo "Folge $z: nur Dezimalzahl ohne fuehrende Null"; exit 1; } ;; esac
done
# Kernel muss gzip sein (Magic 1f 8b), sonst passt er nicht zur Angabe compression = "gzip" im FIT.
[ "$(head -c 2 "$KERNEL" | od -An -tx1 | tr -d ' ')" = 1f8b ] || { echo "Kernel $KERNEL ist nicht gzip-komprimiert"; exit 1; }
[ "$(wc -c < "$ROOTFS")" -eq $((DATEN_MIB * MIB)) ] || { echo "Wurzeldateisystem muss genau $DATEN_MIB MiB gross sein"; exit 1; }
# dm-verity setzt die logische Blockgroesse des Geraets auf die Datenblockgroesse (4096); ein ext4 mit kleineren
# Bloecken liesse sich darauf nicht einhaengen. s_log_block_size (Superblock ab 1024, Feld 24) muss 2 sein.
lbs=$(od -An -tu4 -j 1048 -N 4 "$ROOTFS" | tr -d ' ')
[ "$lbs" = 2 ] || { echo "Wurzeldateisystem braucht 4096-Byte-Bloecke (s_log_block_size=$lbs)"; exit 1; }
A=$(mktemp -d)
trap 'rm -rf "$A"' EXIT
# Salz: fest, damit der Bau reproduzierbar bleibt; je Version und Folge verschieden (Wiederherstellung zusaetzlich je Rolle).
if [ "$ROLLE" = system ]; then
	SALZ=$(printf 'tvsmart-verity:%s:%s' "$VERSION" "$FOLGE" | sha256sum | cut -c1-64)
else
	SALZ=$(printf 'tvsmart-verity:%s:%s:%s' "$ROLLE" "$VERSION" "$FOLGE" | sha256sum | cut -c1-64)
fi
python3 -I "$B/verity.py" "$ROOTFS" "$A/roh.img" "$SALZ" > "$A/werte"
datenbloecke=$(sed -n 's/^datenbloecke=//p' "$A/werte")
hash_start=$(sed -n 's/^hash_start=//p' "$A/werte")
wurzel=$(sed -n 's/^wurzel=//p' "$A/werte")
python3 -I "$B/verity.py" --pruefe "$A/roh.img" "$datenbloecke" "$hash_start" "$wurzel" "$SALZ" > /dev/null
[ "$(wc -c < "$A/roh.img")" -le $((FIT_MIB * MIB)) ] || { echo "Dateisystem und Hash-Baum groesser als $FIT_MIB MiB"; exit 1; }
sed -e "s|@IMAGE@|$KERNEL|" -e "s|@DTB@|$DTB|" -e "s|@FOLGE@|$FOLGE|" -e "s|@FOLGE_MIN@|$FOLGE_MIN|" \
	-e "s|@VSEKTOREN@|$((datenbloecke * 8))|" -e "s|@VBLOECKE@|$datenbloecke|" -e "s|@VHASH@|$hash_start|" \
	-e "s|@VWURZEL@|$wurzel|" -e "s|@VSALZ@|$SALZ|" -e "s|@ROLLE@|$ROLLE|" "${TVS_ITS:-$B/tvs.its}" > "$A/tvs.its"
! grep -q '@[A-Z_]*@' "$A/tvs.its" || { echo "Platzhalter im FIT nicht ersetzt"; exit 1; }
if [ "${TVS_FIT_UNSIGNIERT:-0}" = 1 ]; then
	sed -i '/signature-1 {/,/};/d' "$A/tvs.its"
	"$MKIMAGE" -f "$A/tvs.its" "$AUS.itb" > "$A/mkimage.log"
else
	[ -f "$SCHLUESSEL/tvs-start.key" ] && [ -f "$SCHLUESSEL/tvs-start.crt" ] || { echo "Startschluessel fehlt in $SCHLUESSEL"; exit 1; }
	"$MKIMAGE" -f "$A/tvs.its" -k "$SCHLUESSEL" "$AUS.itb" > "$A/mkimage.log"
fi
fit_bytes=$(wc -c < "$AUS.itb")
[ "$fit_bytes" -le $((FIT_MAX_MIB * MIB)) ] || { echo "FIT groesser als $FIT_MAX_MIB MiB"; exit 1; }
[ $((FIT_MIB + FIT_MAX_MIB)) -le "$SLOT_MIB" ] || { echo "FIT-Bereich reicht ueber das Slot-Ende"; exit 1; }
if [ "${TVS_FIT_NUR:-0}" != 1 ]; then
	head -c $((SLOT_MIB * MIB)) /dev/zero > "$AUS"
	dd if="$A/roh.img" of="$AUS" bs=$MIB conv=notrunc 2>/dev/null
	dd if="$AUS.itb" of="$AUS" bs=$MIB seek=$FIT_MIB conv=notrunc 2>/dev/null
	[ "$(wc -c < "$AUS")" -eq $((SLOT_MIB * MIB)) ] || { echo "Slot-Abbild nicht $SLOT_MIB MiB"; exit 1; }
fi
cat "$A/werte"
echo "fit_bytes=$fit_bytes"
echo "rolle=$ROLLE"
