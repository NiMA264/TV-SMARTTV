#!/bin/sh
# Vergleicht zwei Bauordner vollstaendig:
#  - jede Datei in images/ bytegenau (SHA-256), auch Dateien, die nur auf einer Seite liegen
#  - Zieldateisystem: Inhalt jeder Datei sowie Art, Rechte, Besitzer, Groesse und Linkziel jedes Eintrags
#  - Partitionen von disk.img einzeln und Startdateien (GRUB bzw. U-Boot, Pruefschluessel, Kernel)
#  - Lizenzmanifeste (welche Pakete in welcher Version und Quelle)
# Ergebnis: Exitcode 0 nur, wenn alles gleich ist.
#   sh vergleiche.sh /opt/tvsmart/bau-1 /opt/tvsmart/bau
set -u
export PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin
A=$1 B=$2
T=$(mktemp -d)
abweichung=0

summen() { (cd "$1" && find . -type f -print0 | sort -z | xargs -0 -r sha256sum); }
meta() { (cd "$1" && find . -printf '%y %m %U:%G %s %p -> %l\n' | sort); }

echo "== Abbilder"
summen "$A/images" > "$T/img-a"; summen "$B/images" > "$T/img-b"
if diff "$T/img-a" "$T/img-b" > "$T/img-diff"; then
	echo "GLEICH $(wc -l < "$T/img-a") Dateien"
else
	abweichung=1; cat "$T/img-diff"
fi
cat "$T/img-a"

echo "== Partitionen von disk.img (MBR, ab S3 mit logischen Partitionen) und installation.img, Startdateien"
# Je Partition SHA-256 ueber ihren Bereich; zeigt bei einer Abweichung des ganzen Abbilds, welcher Teil sich unterscheidet.
# Partitionen und Verweisbloecke (EBR) liest mbr.py; vorher (bis 0.9.0-R1) nur die vier Eintraege des MBR.
teile() {  # teile ABBILD PRAEFIX
	python3 -I "$(dirname "$0")/mbr.py" liste "$1" | while read -r p s n t; do
		case "$p" in
			ebr) echo "$2ebr $s $(dd if="$1" bs=512 skip="$s" count=1 2>/dev/null | sha256sum | cut -d' ' -f1)" ;;
			*) s=${s#start=}; n=${n#sektoren=}
				echo "$2$p start=$s sektoren=$n $t $(dd if="$1" bs=512 skip="$s" count="$n" 2>/dev/null | sha256sum | cut -d' ' -f1)" ;;
		esac
	done
}
partitionen() {
	teile "$1" ""
	[ -f "$(dirname "$1")/installation.img" ] && teile "$(dirname "$1")/installation.img" "installation:"
	# Startdateien: Bootlader (GRUB-Stufe 1 bzw. U-Boot), Pruefschluessel der Firmware, Kernel-FIT im System
	for f in boot.img u-boot.bin tvs-start-schluessel.dtb steuerung.ext4 steuerung.roh bzImage Image wiederherstellung.img installation.img; do
		[ -f "$(dirname "$1")/$f" ] && echo "$f $(sha256sum "$(dirname "$1")/$f" | cut -d' ' -f1)"
	done
	[ -f "$2/boot/tvs.itb" ] && echo "rootfs:/boot/tvs.itb $(sha256sum "$2/boot/tvs.itb" | cut -d' ' -f1)"
	[ -f "$2/boot/bzImage" ] && echo "rootfs:/boot/bzImage $(sha256sum "$2/boot/bzImage" | cut -d' ' -f1)"
	true
}
partitionen "$A/images/disk.img" "$A/target" > "$T/part-a"; partitionen "$B/images/disk.img" "$B/target" > "$T/part-b"
if diff "$T/part-a" "$T/part-b"; then echo "GLEICH $(wc -l < "$T/part-a") Eintraege"; else abweichung=1; fi
cat "$T/part-a"

echo "== Zielsystem Inhalt"
summen "$A/target" > "$T/ziel-a"; summen "$B/target" > "$T/ziel-b"
echo "dateien_a $(wc -l < "$T/ziel-a") dateien_b $(wc -l < "$T/ziel-b")"
if diff "$T/ziel-a" "$T/ziel-b" > /dev/null; then echo GLEICH; else
	abweichung=1; diff "$T/ziel-a" "$T/ziel-b" | sed -n 's/^[<>] [0-9a-f]*  //p' | sort -u
fi

echo "== Zielsystem Metadaten (Art, Rechte, Besitzer, Groesse, Linkziel)"
meta "$A/target" > "$T/meta-a"; meta "$B/target" > "$T/meta-b"
echo "eintraege_a $(wc -l < "$T/meta-a") eintraege_b $(wc -l < "$T/meta-b")"
if diff "$T/meta-a" "$T/meta-b"; then echo GLEICH; else abweichung=1; fi

echo "== Lizenzmanifeste"
for m in manifest.csv host-manifest.csv; do
	if [ -f "$A/legal-info/$m" ] && [ -f "$B/legal-info/$m" ]; then
		if cmp -s "$A/legal-info/$m" "$B/legal-info/$m"; then echo "GLEICH $m"; else abweichung=1; echo "VERSCHIEDEN $m"; fi
	else
		# Ein fehlendes Manifest ist kein Nachweis der Gleichheit: als Abweichung werten.
		abweichung=1; echo "FEHLT $m (legal-info nicht in beiden Bauten erzeugt)"
	fi
done

rm -rf "$T"
# R1-S3-1 (2026-11-29): Gleich lange Bauordnerpfade verdecken eine Abhaengigkeit von der Pfadlaenge. Das aendert das
# Ergebnis nicht, wird aber ausgewiesen; R1 verwendet deshalb verschieden lange Ordnernamen.
if [ "${#A}" -ne "${#B}" ]; then echo "== Pfadlaengen ${#A} und ${#B}: verschieden"
else echo "== Pfadlaengen ${#A} und ${#B}: GLEICH, Unabhaengigkeit von der Pfadlaenge damit nicht geprueft"; fi
if [ "$abweichung" -eq 0 ]; then echo "ERGEBNIS: VOLLSTAENDIG GLEICH"; else echo "ERGEBNIS: ABWEICHUNGEN"; fi
exit "$abweichung"
