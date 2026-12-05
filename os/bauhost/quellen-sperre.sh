#!/bin/sh
# Fixiert alle Quellen und Abhaengigkeiten des Baus in os/quellen.lock (SHA-256 und Groesse je Datei).
#   sh quellen-sperre.sh schreibe   Sperrdatei aus dem Download-Zwischenspeicher neu schreiben
#   sh quellen-sperre.sh pruefe     Zwischenspeicher gegen die Sperrdatei pruefen (Exitcode 1 bei Abweichung)
# Buildroot prueft jede heruntergeladene Datei selbst gegen seine .hash-Dateien (BR2_DOWNLOAD_FORCE_CHECK_HASHES);
# diese Sperrdatei haelt zusaetzlich fest, welche Dateien ein Bau tatsaechlich benutzt hat, samt Buildroot selbst,
# der Bauhost-Pakete (versionen.sh) und der lokalen Paketquellen.
set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
PROJEKT=$(cd "$(dirname "$0")/../.." && pwd)
DL=/opt/tvsmart/dl
BR=/opt/tvsmart/buildroot-2026.02.3
SPERRE=$PROJEKT/os/quellen.lock
T=$(mktemp)
{
	echo "# Quellen des TV-SMARTTV-Baus. Erzeugt mit os/bauhost/quellen-sperre.sh. sha256 bytes pfad"
	echo "# Buildroot: $(basename "$BR"), Paketdefinitionen (Hash ueber alle .mk und .hash):"
	echo "buildroot-pakete $(cd "$BR" && find package boot linux toolchain -name '*.mk' -o -name '*.hash' | LC_ALL=C sort | xargs cat | sha256sum | cut -d' ' -f1)"
	echo "# Download-Zwischenspeicher:"
	cd "$DL"
	find . -type f ! -name '.lock' ! -name '*.tmp' | LC_ALL=C sort | while read -r f; do
		echo "$(sha256sum "$f" | cut -d' ' -f1) $(wc -c < "$f") ${f#./}"
	done
	echo "# Bauhost:"
	sh "$PROJEKT/os/bauhost/versionen.sh" | sed 's/^/host /'
} > "$T"
case "${1:-pruefe}" in
	schreibe) mv "$T" "$SPERRE"; echo "geschrieben $SPERRE ($(grep -c ' ' "$SPERRE") Zeilen)" ;;
	pruefe)
		# Jede Datei der Sperre muss mit gleicher Pruefsumme vorhanden sein; neue Dateien werden gemeldet.
		fehler=0
		grep -E '^[0-9a-f]{64} ' "$SPERRE" | while read -r s n p; do
			if [ ! -f "$DL/$p" ]; then echo "FEHLT $p"; elif [ "$(sha256sum "$DL/$p" | cut -d' ' -f1)" != "$s" ]; then echo "ANDERS $p"; fi
		done > "$T.abw"
		grep -E '^[0-9a-f]{64} ' "$T" | cut -d' ' -f3 | while read -r p; do grep -q " $p\$" "$SPERRE" || echo "NEU $p"; done >> "$T.abw"
		grep -q '^buildroot-pakete' "$SPERRE" && [ "$(grep '^buildroot-pakete' "$SPERRE")" != "$(grep '^buildroot-pakete' "$T")" ] && echo "ANDERS Buildroot-Paketdefinitionen" >> "$T.abw"
		[ -s "$T.abw" ] && { cat "$T.abw"; fehler=1; }
		rm -f "$T" "$T.abw"
		[ "$fehler" = 0 ] && echo "quellen.lock: alle Quellen gleich"
		exit "$fehler"
		;;
	*) echo "Aufruf: $0 schreibe|pruefe"; exit 2 ;;
esac
