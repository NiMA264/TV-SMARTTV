#!/bin/sh
# Vor fix-rpath (TARGET_FINALIZE_HOOKS): RPATH/RUNPATH jeder ELF-Datei im Zielsystem erfassen.
#   AUSGABE.relativ  nur $ORIGIN-relative oder Standardeintraege (/lib, /usr/lib): Laenge unabhaengig vom Bauordner
#   AUSGABE.absolut  alles andere (z. B. ein Pfad in den Bauordner)
#   AUSGABE.vorher   X-Folgen, die schon VOR fix-rpath in der Datei stehen. Meson (glib, GStreamer) entfernt seine
#                    Bau-RPATHs ($ORIGIN/...) beim Installieren selbst und ueberschreibt sie mit 'X' (Befund RockPro64
#                    Lauf 7/8: gleiche Laengen bei verschieden langen Bauordnern).
# Je Zeile: Pfad im Zielsystem, ein Leerzeichen, der Eintrag (bzw. die X-Folge). fix-rpath ueberschreibt entfernte
# Eintraege mit 'X' in gleicher Laenge; der Waechter in post-build.sh duldet eine X-Folge nur, wenn ihre Laenge zu
# einem relativen Eintrag oder einer schon vorher vorhandenen X-Folge derselben Datei passt. Ob das Abbild trotzdem
# vom Bauort abhaengt, zeigt endgueltig nur der Byte-Vergleich zweier Bauten in verschieden langen Ordnern.
#   sh rpath-erfassen.sh TARGET_DIR READELF AUSGABE
set -e
T=$1
RE=$2
A=$3
: > "$A.relativ"
: > "$A.absolut"
: > "$A.vorher"
find "$T" -type f \( -perm -u+x -o -name '*.so*' \) | LC_ALL=C sort | while IFS= read -r f; do
	"$RE" -d "$f" 2>/dev/null | grep -E '\((RPATH|RUNPATH)\)' | sed 's/.*: \[\(.*\)\]$/\1/' | while IFS= read -r r; do
		ok=1
		for e in $(printf '%s' "$r" | tr ':' ' '); do
			case "$e" in
			'$ORIGIN' | '$ORIGIN/'* | /lib | /usr/lib) ;;
			*) ok=0 ;;
			esac
		done
		if [ $ok = 1 ]; then printf '%s %s\n' "${f#$T/}" "$r" >> "$A.relativ"
		else printf '%s %s\n' "${f#$T/}" "$r" >> "$A.absolut"; fi
	done
	grep -aoE 'X{32,}' "$f" 2>/dev/null | LC_ALL=C sort -u | while IFS= read -r x; do
		printf '%s %s\n' "${f#$T/}" "$x" >> "$A.vorher"
	done
done
echo "rpath_relativ=$(wc -l < "$A.relativ") rpath_absolut=$(wc -l < "$A.absolut") x_vorher=$(wc -l < "$A.vorher")"
