#!/bin/sh
# Erzeugt ein signiertes Aktualisierungsmedium (Format TVS-UPDATE-2) aus einem Systemabbild, fuer Pruefungen im Emulator.
#   sh update-paket.sh ROOTFS.ext2 AUSGABE.img VERSION [ART] [FOLGE]
# ART:
#   gut                 unveraendertes System mit neuer Versionsangabe, signiert mit dem Testschluessel
#   pruefsumme          wie gut, danach ein Byte der Nutzdaten gekippt (Manifest nennt die alte Pruefsumme)
#   ohne-oberflaeche    System startet, aber die Oberflaeche fehlt (wird nie bereit)
#   ohne-init           Kernel findet kein init und haelt an (Kernel-Panik, Neustart nach panic=5)
#   unsigniert          altes Format TVS-UPDATE-1 ohne Signatur
#   manipuliert         gueltig signiert, danach die Pruefsumme im Manifest durch die eines anderen Systems ersetzt
#   fremd               mit einem nicht zugelassenen Schluessel signiert (Manifest nennt dessen Kennung)
#   fremd-tarnung       mit dem fremden Schluessel signiert, Manifest nennt aber die Kennung des Testschluessels
#   rueckschritt        gueltig signiert, aber mit kleinerer Folgenummer (Vorgabe 700)
#   anderes-geraet      gueltig signiert, aber fuer ein anderes Geraet
#   kernel-fremd        (qemu-aarch64) Paket gueltig, Kernel-FIT aber mit nicht zugelassenem Startschluessel signiert
#   kernel-manipuliert  (qemu-aarch64) Paket gueltig, Kernel-FIT nach dem Signieren veraendert
#   kernel-unsigniert   (qemu-aarch64) Paket gueltig, Kernel-FIT ohne Signatur
# Nur fuer Slot-Abbilder (qemu-aarch64 ab 0.9.0; QUELLE ist dann system.img, Nutzdaten sind der ganze Slot):
#   dtb-manipuliert     Devicetree im signierten FIT nach dem Signieren veraendert
#   angabe-manipuliert  signierte Angabe tvs,folge im FIT nachtraeglich veraendert (ohne neue Signatur)
#   system-manipuliert  Dateisystem nach Berechnung des dm-verity-Hash-Baums veraendert
#   veraltet            gueltig signiert mit FOLGE als Folge im FIT (aelteres System, fuer Anti-Rollback)
#   nur-slot            kein Paket: nur das Slot-Abbild nach AUSGABE (zum direkten Einspielen in Pruefungen);
#                       ebenso jede andere Art mit TVS_NUR_SLOT=1
# TVS_FOLGE_MIN: tvs,folge-min im FIT (Vorgabe FOLGE-1)
# FOLGE: Folgenummer gegen Versionsrueckschritt (Vorgabe 801; das Abbild 0.8.0 hat 800).
# Kopf: Manifest im ersten 4-KiB-Block (letzte Zeile signatur=), Nutzdaten ab 1 MiB. Das Ausgangsabbild bleibt unveraendert.
# Schluessel: /opt/tvsmart/schluessel (testschluessel.sh). Signiert wird mit OpenSSL (Ed25519, pkeyutl -rawin).
set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
QUELLE=$1 AUS=$2 VERSION=$3 ART=${4:-gut}
FOLGE=${5:-801}
[ "$ART" = rueckschritt ] && [ -z "${5:-}" ] && FOLGE=700
ORT=/opt/tvsmart/schluessel
T=$(mktemp -d)
MIB=1048576
# Slot-Abbild (qemu-aarch64 ab 0.9.0): 96 MiB, FIT ab 82 MiB (Magic d00dfeed). Dann werden Dateisystem und FIT
# getrennt, das Dateisystem wie bisher veraendert und der Slot mit neuem Hash-Baum und neu signiertem FIT gebaut.
SLOT=0
if [ "$(wc -c < "$QUELLE")" -eq $((96 * MIB)) ] && [ "$(dd if="$QUELLE" bs=$MIB skip=82 count=1 2>/dev/null | head -c 4 | od -An -tx1 | tr -d ' ')" = d00dfeed ]; then
	SLOT=1
	dd if="$QUELLE" of="$T/system.ext4" bs=$MIB count=80 2>/dev/null
	dd if="$QUELLE" of="$T/alt.itb" bs=$MIB skip=82 count=14 2>/dev/null
else
	cp "$QUELLE" "$T/system.ext4"
fi
# Geraet aus dem Ausgangssystem (qemu-x86_64 oder qemu-aarch64)
SYSTEM_GERAET=$(debugfs -R "cat /etc/tvs/bau.conf" "$T/system.ext4" 2>/dev/null | sed -n 's/^geraet=//p')
[ -n "$SYSTEM_GERAET" ] || { echo "geraet fehlt in /etc/tvs/bau.conf des Ausgangssystems"; exit 1; }
GERAET=$SYSTEM_GERAET
[ "$ART" = anderes-geraet ] && GERAET=tvsmart-anderes-geraet
printf 'version=%s\nfolge=%s\ngeraet=%s\nbuildroot=update-paket\nsource_date_epoch=\n' "$VERSION" "$FOLGE" "$SYSTEM_GERAET" > "$T/bau.conf"
debugfs -w -R "rm /etc/tvs/bau.conf" "$T/system.ext4" >/dev/null 2>&1
debugfs -w -R "write $T/bau.conf /etc/tvs/bau.conf" "$T/system.ext4" >/dev/null 2>&1
case "$ART" in
	gut|pruefsumme|unsigniert|manipuliert|fremd|fremd-tarnung|rueckschritt|anderes-geraet) ;;
	ohne-oberflaeche) debugfs -w -R "rm /usr/bin/tvs-oberflaeche" "$T/system.ext4" >/dev/null 2>&1 ;;
	ohne-init) debugfs -w -R "rm /sbin/init" "$T/system.ext4" >/dev/null 2>&1 ;;
	kernel-fremd|kernel-manipuliert|kernel-unsigniert|dtb-manipuliert|angabe-manipuliert|system-manipuliert|veraltet|nur-slot)
		[ "$SLOT" = 1 ] || [ "${ART#kernel-}" != "$ART" ] || { echo "Art $ART nur fuer Slot-Abbilder (qemu-aarch64)"; exit 2; }
		;;
	*) echo "unbekannte Art $ART"; exit 2 ;;
esac
if [ "$SLOT" = 0 ]; then case "$ART" in
	kernel-fremd|kernel-manipuliert|kernel-unsigniert)
		# Nur qemu-aarch64 bis 0.8.0: Paket selbst gueltig signiert, aber der Kernel (/boot/tvs.itb) ist nicht vertrauenswuerdig.
		# Prueft die zweite Stufe: U-Boot startet ihn nicht, der Probestart scheitert, das bisherige System bleibt.
		U=$(ls -d /opt/tvsmart/bau-aarch64/build/uboot-* 2>/dev/null | head -n 1)
		[ -x "$U/tools/mkimage" ] && [ -x "$U/tools/dumpimage" ] || { echo "mkimage/dumpimage aus dem U-Boot-Bau fehlen"; exit 1; }
		# mkimage ruft dtc auf; den aus demselben Bau nehmen
		PATH=/opt/tvsmart/bau-aarch64/host/bin:$PATH
		B=$(dirname "$0")/../br2-external/board/tvsmart-qemu-aarch64
		debugfs -R "dump /boot/tvs.itb $T/alt.itb" "$T/system.ext4" >/dev/null 2>&1
		[ -s "$T/alt.itb" ] || { echo "kein /boot/tvs.itb im Ausgangssystem"; exit 1; }
		"$U/tools/dumpimage" -T flat_dt -p 0 -o "$T/Image" "$T/alt.itb" >/dev/null
		sed "s|@IMAGE@|$T/Image|" "$B/tvs.its" > "$T/tvs.its"
		case "$ART" in
			kernel-fremd) "$U/tools/mkimage" -f "$T/tvs.its" -k "$ORT/start-fremd" "$T/neu.itb" >/dev/null ;;
			kernel-unsigniert)
				sed -i '/signature-1 {/,/};/d' "$T/tvs.its"
				"$U/tools/mkimage" -f "$T/tvs.its" "$T/neu.itb" >/dev/null ;;
			kernel-manipuliert)
				# Gueltig signiertes Abbild, danach ein Byte mitten im Kernel veraendert
				cp "$T/alt.itb" "$T/neu.itb"
				printf 'X' | dd of="$T/neu.itb" bs=1 seek=$(( $(wc -c < "$T/neu.itb") / 2 )) conv=notrunc 2>/dev/null ;;
		esac
		debugfs -w -R "rm /boot/tvs.itb" "$T/system.ext4" >/dev/null 2>&1
		debugfs -w -R "write $T/neu.itb /boot/tvs.itb" "$T/system.ext4" >/dev/null 2>&1
		debugfs -R "dump /boot/tvs.itb $T/pruef.itb" "$T/system.ext4" >/dev/null 2>&1
		cmp -s "$T/neu.itb" "$T/pruef.itb" || { echo "tvs.itb nicht ersetzt"; exit 1; }
		! cmp -s "$T/alt.itb" "$T/pruef.itb" || { echo "tvs.itb unveraendert"; exit 1; }
		;;
esac; fi
e2fsck -fn "$T/system.ext4" >/dev/null 2>&1 || { echo "Dateisystem nach Aenderung fehlerhaft"; exit 1; }
# Kontrolle: Aenderungen sind wirklich im Abbild
debugfs -R "cat /etc/tvs/bau.conf" "$T/system.ext4" 2>/dev/null | grep -q "^version=$VERSION$"
NUTZ=$T/system.ext4
if [ "$SLOT" = 1 ]; then
	# ---------- Slot-Abbild neu bauen (qemu-aarch64) ----------
	U=$(ls -d /opt/tvsmart/bau-aarch64/build/uboot-* 2>/dev/null | head -n 1)
	for w in mkimage dumpimage fit_info; do [ -x "$U/tools/$w" ] || { echo "$w aus dem U-Boot-Bau fehlt"; exit 1; }; done
	export MKIMAGE=$U/tools/mkimage TVS_DTC_ORDNER=/opt/tvsmart/bau-aarch64/host/bin
	export SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH:-1795564800}
	B=$(cd "$(dirname "$0")/../br2-external/board/tvsmart-qemu-aarch64" && pwd)
	"$U/tools/dumpimage" -T flat_dt -p 0 -o "$T/Image" "$T/alt.itb" >/dev/null
	"$U/tools/dumpimage" -T flat_dt -p 1 -o "$T/linux.dtb" "$T/alt.itb" >/dev/null
	# Folge im FIT gleich der Folge des Pakets; Mindestzaehler nach Bestaetigung: Vorgaenger bleibt startbar (N-1),
	# ausser TVS_FOLGE_MIN setzt ihn (Sperre aelterer Versionen nach einer Sicherheitskorrektur).
	FMIN=${TVS_FOLGE_MIN:-$((FOLGE - 1))}
	SCHL=$ORT/start
	[ "$ART" = kernel-fremd ] && SCHL=$ORT/start-fremd
	UNSIG=0; [ "$ART" = kernel-unsigniert ] && UNSIG=1
	TVS_FIT_UNSIGNIERT=$UNSIG sh "$B/slot-bauen.sh" "$T/system.ext4" "$T/Image" "$T/linux.dtb" "$VERSION" "$FOLGE" "$FMIN" "$SCHL" "$T/slot.img" > "$T/slot.werte"
	fit_ort() {  # fit_ort KNOTEN EIGENSCHAFT: Versatz der Daten im FIT
		"$U/tools/fit_info" -f "$T/slot.img.itb" -n "$1" -p "$2" | sed -n 's/^OFF: //p'
	}
	kippe() { printf 'X' | dd of="$T/slot.img" bs=1 seek="$1" conv=notrunc 2>/dev/null; }
	case "$ART" in
		kernel-manipuliert) kippe $((82 * MIB + $(fit_ort /images/kernel data) + 4096)) ;;
		dtb-manipuliert) kippe $((82 * MIB + $(fit_ort /images/fdt data) + 64)) ;;
		angabe-manipuliert)
			# Signierte Folge im FIT nachtraeglich erhoehen (gleiche Laenge, ohne neue Signatur)
			o=$(fit_ort /configurations/tvs tvs,folge)
			printf '9' | dd of="$T/slot.img" bs=1 seek=$((82 * MIB + o)) conv=notrunc 2>/dev/null ;;
		system-manipuliert)
			# Ein Byte im Superblock des Dateisystems nach dem Hash-Baum veraendert (dm-verity muss es erkennen)
			kippe $((1024 + 120)) ;;
	esac
	NUTZ=$T/slot.img
	if [ "$ART" = nur-slot ] || [ "${TVS_NUR_SLOT:-0}" = 1 ]; then
		mkdir -p "$(dirname "$AUS")"; cp "$NUTZ" "$AUS"
		echo "slot $AUS art=$ART version=$VERSION folge=$FOLGE folge_min=$FMIN $(tr '\n' ' ' < "$T/slot.werte")"
		rm -rf "$T"; exit 0
	fi
fi
bytes=$(wc -c < "$NUTZ")
[ $((bytes % 1048576)) -eq 0 ] || { echo "Abbildgroesse kein Vielfaches von 1 MiB"; exit 1; }
summe=$(sha256sum "$NUTZ" | cut -d' ' -f1)

kennung() { openssl pkey -in "$1" -pubout -outform DER | tail -c 32 | sha256sum | cut -c1-16; }
SIGNIER=$ORT/test-update.key
NENNE=$SIGNIER
case "$ART" in
	fremd) SIGNIER=$ORT/fremd.key; NENNE=$ORT/fremd.key ;;
	fremd-tarnung) SIGNIER=$ORT/fremd.key ;;
esac
[ -r "$SIGNIER" ] || { echo "Schluessel fehlt: $SIGNIER (zuerst testschluessel.sh)"; exit 1; }

if [ "$ART" = unsigniert ]; then
	printf 'format=TVS-UPDATE-1\nversion=%s\nziel=system\nbytes=%s\nsha256=%s\nart=%s\n' "$VERSION" "$bytes" "$summe" "$ART" > "$T/kopf"
else
	printf 'format=TVS-UPDATE-2\ngeraet=%s\nversion=%s\nfolge=%s\nziel=system\nbytes=%s\nsha256=%s\nart=%s\nschluessel=%s\n' \
		"$GERAET" "$VERSION" "$FOLGE" "$bytes" "$summe" "$ART" "$(kennung "$NENNE")" > "$T/manifest"
	openssl pkeyutl -sign -inkey "$SIGNIER" -rawin -in "$T/manifest" -out "$T/sig"
	[ "$(wc -c < "$T/sig")" = 64 ] || { echo "Signatur nicht 64 Bytes"; exit 1; }
	if [ "$ART" = manipuliert ]; then
		# Nach dem Signieren: andere Pruefsumme eintragen (als ob jemand ein anderes System unterschieben wollte).
		sed -i "s/^sha256=.*/sha256=$(printf 'fremdes-system' | sha256sum | cut -d' ' -f1)/" "$T/manifest"
	fi
	{ cat "$T/manifest"; printf 'signatur=%s\n' "$(od -An -tx1 "$T/sig" | tr -d ' \n')"; } > "$T/kopf"
fi
[ "$(wc -c < "$T/kopf")" -le 4096 ] || { echo "Manifest groesser als 4 KiB"; exit 1; }
mkdir -p "$(dirname "$AUS")"
head -c 1048576 /dev/zero > "$AUS"
dd if="$T/kopf" of="$AUS" conv=notrunc 2>/dev/null
cat "$NUTZ" >> "$AUS"
if [ "$ART" = pruefsumme ]; then
	printf 'X' | dd of="$AUS" bs=1 seek=$((1048576 + bytes / 2 + 4097)) conv=notrunc 2>/dev/null
fi
rm -rf "$T"
echo "medium $AUS art=$ART version=$VERSION folge=$FOLGE geraet=$GERAET bytes=$bytes sha256=$summe"
