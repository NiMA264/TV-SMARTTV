#!/bin/sh
# Einheitstests des eigenen TV-Systems auf dem Bauhost (WSL-Distribution TVSMART-Bau).
#   sh einheit.sh            Ausgabe im TAP-Stil, Exitcode 0 nur ohne Fehler
# 1. Einstellungsdatei (C, mit dem Compiler des Bauhosts); Empfangsschicht (empfang_test.sh)
# 2. Aktualisierungshelfer tvs-update gegen Dateien statt Partitionen
# 3. Syntaxpruefung aller Shell-Skripte des Abbilds
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
HIER=$(cd "$(dirname "$0")" && pwd)
OS=$(cd "$HIER/../.." && pwd)
OVERLAY=$OS/br2-external/board/tvsmart-qemu/rootfs-overlay
T=$(mktemp -d)
gesamt=0

echo "# == Einstellungen (C)"
if gcc -std=gnu11 -Wall -Wextra -Werror -Wno-unused-parameter -Wno-format-truncation -I "$HIER/stub" -I "$OS/oberflaeche" \
	-o "$T/einstellungen_test" "$HIER/einstellungen_test.c" "$OS/oberflaeche/app/einstellungen.c" "$OS/oberflaeche/app/texte.c"; then
	"$T/einstellungen_test" || gesamt=1
else
	echo "not ok - Uebersetzung der Einstellungstests"; gesamt=1
fi

echo "# == Installer-Abgleichlogik (C, ohne LVGL: Tabelle lesen, Geraet finden, Installationssperre)"
if gcc -std=gnu11 -Wall -Wextra -Werror -Wno-unused-parameter -I "$OS/oberflaeche" \
	-o "$T/installer_test" "$HIER/installer_test.c" "$OS/oberflaeche/app/installer_logik.c"; then
	"$T/installer_test" || gesamt=1
else
	echo "not ok - Uebersetzung der Installer-Tests"; gesamt=1
fi

echo "# == Empfangsschicht DVB-S/S2, DVB-C, DVB-T/T2 (C, simulierte Anlage mit reproduzierbaren Testdaten)"
sh "$HIER/empfang_test.sh" || gesamt=1

echo "# == Aktualisierung (Shell, Signaturpruefung mit tvs-signatur aus dem Zielsystem)"
# tvs-signatur ist gegen musl und libsodium des Zielsystems gebaut; es laeuft hier ueber dessen Lader.
ZIEL=${TVS_ZIEL:-/opt/tvsmart/bau/target}
if [ -x "$ZIEL/usr/bin/tvs-signatur" ] && [ -x "$ZIEL/lib/ld-musl-x86_64.so.1" ]; then
	printf '#!/bin/sh\nexec %s --library-path %s %s "$@"\n' "$ZIEL/lib/ld-musl-x86_64.so.1" "$ZIEL/usr/lib:$ZIEL/lib" "$ZIEL/usr/bin/tvs-signatur" > "$T/tvs-signatur"
	chmod +x "$T/tvs-signatur"
	TVS_POSTIMAGE_AARCH64=$OS/br2-external/board/tvsmart-qemu-aarch64/post-image.sh \
		sh "$HIER/update_test.sh" "$OVERLAY/usr/libexec/tvs-update" "$T/tvs-signatur" || gesamt=1
else
	echo "not ok - tvs-signatur des Zielsystems fehlt ($ZIEL), erst bauen"; gesamt=1
fi

echo "# == Watchdog-Dienst (C, mit dem Compiler des Bauhosts)"
sh "$HIER/wache_test.sh" "$OS/oberflaeche/dienste/wache.c" || gesamt=1

echo "# == Syntax der Skripte im Abbild"
n=0
for s in "$OVERLAY"/usr/libexec/tvs-* "$OVERLAY"/etc/init.d/S* "$OS/br2-external/board/tvsmart-qemu/"*.sh \
	"$OS/br2-external/board/tvsmart-qemu-aarch64/"*.sh "$OS/oberflaeche/medien/erzeuge-av.sh" \
	"$OS/bauhost/"*.sh "$HIER/"*.sh; do
	n=$((n + 1))
	if sh -n "$s"; then echo "ok $n - sh -n $(basename "$s")"; else echo "not ok $n - sh -n $(basename "$s")"; gesamt=1; fi
done
rm -rf "$T"
[ "$gesamt" = 0 ] && echo "# ERGEBNIS: alle Einheitstests bestanden" || echo "# ERGEBNIS: FEHLER"
exit "$gesamt"
