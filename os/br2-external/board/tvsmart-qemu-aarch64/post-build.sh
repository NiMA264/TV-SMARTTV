#!/bin/sh
# Nach dem Bau des Dateisystems (ARM64): Bauangaben festhalten und Rechte der gemeinsamen Skripte setzen.
# Kernel, Devicetree und signierte Angaben kommen ab 0.9.0 nicht mehr in das Dateisystem (/boot/tvs.itb), sondern
# als FIT roh hinter Dateisystem und dm-verity-Hash-Baum in die Systempartition (post-image.sh, slot-bauen.sh).
set -e
mkdir -p "$TARGET_DIR/etc/tvs"
{
	echo "version=${TVS_SYSTEM_VERSION:-0.8.0}"
	echo "folge=${TVS_SYSTEM_FOLGE:-800}"
	echo "geraet=tvsmart-qemu-aarch64"
	echo "buildroot=$(sed -n 's/^export BR2_VERSION := //p' "$BR2_CONFIG" 2>/dev/null || true)"
	echo "source_date_epoch=${SOURCE_DATE_EPOCH:-}"
} > "$TARGET_DIR/etc/tvs/bau.conf"
mkdir -p "$TARGET_DIR/daten"
chmod 0755 "$TARGET_DIR/etc/init.d/"S* "$TARGET_DIR/usr/libexec/"tvs-*
# DVB-Testdaten der simulierten Empfangsanlage nur, wenn das Profil sie nutzt (empfang=simuliert)
grep -qx 'empfang=simuliert' "$TARGET_DIR/etc/tvs/profil.conf" || rm -rf "$TARGET_DIR/usr/share/tvs/empfang"
# Frueheres Kernelabbild im Dateisystem entfernen (inkrementelle Bauten aus 0.8.0)
rm -f "$TARGET_DIR/boot/tvs.itb"
# Reproduzierbarkeit (R1, Befund 0.8.0): das gdb-Hilfsskript der externen Toolchain enthaelt den Bauordner und
# gehoert nicht ins Zielsystem.
rm -f "$TARGET_DIR"/usr/lib/*-gdb.py
# Bau aus dem Arbeitsordner auf drvfs meldet jede Datei als ausfuehrbar; Overlay-Dateien ohne Ausfuehrung fest setzen,
# damit der Modus nicht vom Quellort abhaengt (Befund 0.8.0: Git-Export 644, Arbeitsordner 755).
for f in etc/inittab etc/tvs/profil.conf etc/tvs/update-schluessel; do
	[ -f "$TARGET_DIR/$f" ] && chmod 0644 "$TARGET_DIR/$f"
done
# Reproduzierbarkeit (R1-S3-1, 2026-11-29): aserver aus alsa-lib traegt einen RPATH auf den Bauordner, den
# fix-rpath (patchelf 0.13) mit 'X' in Pfadlaenge ueberschreibt; damit haengt das Abbild von der Laenge des
# Bauordnerpfads ab. aserver (ALSA-Server fuer das shm-Plugin) wird nicht genutzt. libatopology ist im defconfig
# abgeschaltet (BR2_PACKAGE_ALSA_LIB_TOPOLOGY).
rm -f "$TARGET_DIR/usr/bin/aserver"
# Gleicher Befund (RockPro64 Lauf 7/8, 2026-12-01) bei pcre2 (Abhaengigkeit von glib): pcre2grep, pcre2test und
# libpcre2-posix tragen einen libtool-RPATH auf build/pcre2-*/.libs (Probe: lt_cv-Variable hilft hier nicht).
# Werkzeuge und POSIX-Huelle werden nicht genutzt; glib braucht nur libpcre2-8 (ohne RPATH).
rm -f "$TARGET_DIR/usr/bin/pcre2grep" "$TARGET_DIR/usr/bin/pcre2test" "$TARGET_DIR"/usr/lib/libpcre2-posix.so*
# Waechter dazu: keine solche X-Folge im Zielsystem (laeuft nach fix-rpath target). Geduldet ist eine X-Folge nur,
# wenn ihre Laenge genau zu einem vor fix-rpath erfassten $ORIGIN-relativen RPATH derselben Datei passt oder die
# X-Folge schon vor fix-rpath in derselben Datei stand (rpath-erfassen.sh; Meson-Pakete wie glib und GStreamer
# ueberschreiben ihre $ORIGIN-Bau-RPATHs beim Installieren selbst, ab RockPro64 Lauf 6/7). Von fix-rpath erzeugte
# Folgen (Pfad in den Bauordner) bleiben verboten. Endgueltig prueft der Byte-Vergleich zweier Bauten.
REL="${BUILD_DIR:-/nicht-vorhanden}/tvs-rpath.relativ"
VOR="${BUILD_DIR:-/nicht-vorhanden}/tvs-rpath.vorher"
if p=$(grep -rlaE 'X{32,}' "$TARGET_DIR" 2>/dev/null) && [ -n "$p" ]; then
	rest=""
	geduldet=0
	for f in $p; do
		r=${f#"$TARGET_DIR"/}
		erlaubt=""
		[ -f "$REL" ] && [ -f "$VOR" ] && erlaubt=$(awk -v p="$r" '$1 == p { print length($2) }' "$REL" "$VOR" | sort -u | tr '\n' ' ')
		ok=1
		for l in $(grep -aoE 'X{32,}' "$f" | awk '{ print length($0) }' | sort -u); do
			case " $erlaubt" in *" $l "*) ;; *) ok=0 ;; esac
		done
		if [ $ok = 1 ] && [ -n "$erlaubt" ]; then geduldet=$((geduldet + 1)); else rest="$rest $f"; fi
	done
	if [ -n "$rest" ]; then
		echo "Ueberschriebener Pfadrest (X-Folge, Laenge haengt vom Bauordner ab) im Zielsystem:"; printf '%s\n' $rest; exit 1
	fi
	echo "X-Folgen nur aus entfernten \$ORIGIN-RPATHs bzw. schon vor fix-rpath vorhanden: $geduldet Dateien"
fi
if [ -s "${BUILD_DIR:-/nicht-vorhanden}/tvs-rpath.absolut" ]; then
	echo "Hinweis: absolute RPATHs vor fix-rpath (aserver und pcre2-Werkzeuge werden oben entfernt):"; cat "$BUILD_DIR/tvs-rpath.absolut"
fi
# Waechter: kein absoluter Pfad des Bauordners im Zielsystem (sonst haengt das Abbild vom Bauort ab)
if [ -n "${BASE_DIR:-}" ] && p=$(grep -rl "$BASE_DIR" "$TARGET_DIR" 2>/dev/null) && [ -n "$p" ]; then
	echo "Bauordner $BASE_DIR im Zielsystem:"; echo "$p"; exit 1
fi
