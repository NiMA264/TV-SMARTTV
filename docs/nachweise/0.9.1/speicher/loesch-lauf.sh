#!/bin/bash
# Loeschung der 77 archivierten Pfade aus LOESCHLISTE.txt (Freigabe des Nutzers 2026-12-01: "Ja, Liste löschen").
# Nur genau die gelisteten Pfade. Vorher: Liste pruefen (Anzahl, Praefix, keine Duplikate, existiert, Archiv vorhanden),
# Archivpruefsummen, keine Prozesse darin. Bei jeder Abweichung Abbruch ohne Loeschung.
# Der Ordner /opt/tvsmart/laeufe selbst bleibt bestehen.
L=/mnt/f/Projekte/TV-SMARTTV/docs/nachweise/0.9.1/speicher/LOESCHLISTE.txt
Z=/mnt/f/Projekte/TV-SMARTTV-archiv/speicher-2026-12-01
P=/mnt/e/DevTools/tvsmart-arbeit/speicher-2026-12-01/loeschung-protokoll.txt
AKTIV="bau bau-aarch64 bau-0.9-aarch64 bau-0.9.1-c4 bau-0.9.1-rp64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.1-d59aef4 quelle-0.9.1-25da618 schluessel ansicht s4-proto"
: > $P
log() { echo "$(date -u +%FT%TZ) $*" | tee -a $P; }
abbruch() { log "ABBRUCH: $*; nichts geloescht"; log "ende FEHLER=1"; exit 1; }
fingerabdruck() { cd /opt/tvsmart && for a in $AKTIV; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | cut -d' ' -f1; }
archiv_fuer() { case "$1" in
	/opt/tvsmart/laeufe/*) echo laeufe ;;
	/opt/tvsmart/quelle-0.9.[01]-*) basename "$1" ;;
	/opt/tvsmart/vollbau-0.9-s3/s3-x86-a4|/opt/tvsmart/vollbau-0.9-r1/r1-*) basename "$1" ;;
	*) echo "" ;; esac; }
log "start Loeschlauf"
grep -v '^#' $L | grep -v '^$' > /tmp/tvs-liste
N=$(wc -l < /tmp/tvs-liste); log "eintraege $N"
[ "$N" = 77 ] || abbruch "erwartet 77 Eintraege"
[ "$(sort -u /tmp/tvs-liste | wc -l)" = 77 ] || abbruch "Duplikate in der Liste"
while read -r k; do
	case "$k" in *..*|*' '*|*'*'*) abbruch "unzulaessiger Pfad $k";; esac
	a=$(archiv_fuer "$k"); [ -n "$a" ] || abbruch "Pfad ausserhalb der Freigabemuster: $k"
	[ "$k" = /opt/tvsmart/laeufe ] && abbruch "laeufe selbst darf nicht geloescht werden"
	[ -d "$k" ] && [ ! -L "$k" ] || abbruch "kein Ordner: $k"
	[ -s "$Z/$a.tar.xz" ] && [ -s "$Z/$a.tar.xz.sha256" ] || abbruch "kein Archiv fuer $k"
done < /tmp/tvs-liste
log "liste geprueft: 77 Ordner, alle mit Archiv"
for p in /proc/[0-9]*; do l=$(readlink $p/cwd 2>/dev/null); case "$l" in /opt/tvsmart/quelle-0.9.0-*|/opt/tvsmart/vollbau-0.9-r1*|/opt/tvsmart/vollbau-0.9-s3*|/opt/tvsmart/laeufe/*) abbruch "Prozess $p arbeitet in $l";; esac; done
log "keine Prozesse in den Kandidaten"
log "== Archivpruefung sha256sum -c"
(cd $Z && cat *.tar.xz.sha256 | sha256sum -c) >> $P 2>&1 || abbruch "Archivpruefung fehlgeschlagen"
log "alle 19 Archive unveraendert"
log "df vorher: $(df -B1 --output=used,avail / | tail -1)"
F0=$(fingerabdruck); log "fingerabdruck_aktiv_vorher $F0"
FEHLER=0
while read -r k; do
	rm -rf --one-file-system "$k"; r=$?
	if [ -e "$k" ]; then log "FEHLER $k noch vorhanden (Exit $r)"; FEHLER=1; else log "entfernt $k (Exit $r)"; fi
done < /tmp/tvs-liste
sync
log "rest vollbau-0.9-r1: $(ls -A /opt/tvsmart/vollbau-0.9-r1 2>/dev/null | tr '\n' ' ')"
log "rest vollbau-0.9-s3: $(ls -A /opt/tvsmart/vollbau-0.9-s3 2>/dev/null | tr '\n' ' ')"
log "rest laeufe: $(ls -A /opt/tvsmart/laeufe 2>/dev/null | wc -l) Eintraege; laeufe vorhanden: $([ -d /opt/tvsmart/laeufe ] && echo ja || echo nein)"
log "df nach Loeschung: $(df -B1 --output=used,avail / | tail -1)"
F1=$(fingerabdruck); log "fingerabdruck_aktiv_nachher $F1"
[ "$F0" = "$F1" ] && log "aktive Ordner unveraendert" || { log "AKTIVE ORDNER VERAENDERT"; FEHLER=1; }
log "== fstrim"
fstrim -v / >> $P 2>&1; log "fstrim Exit $?"
log "df nach fstrim: $(df -B1 --output=used,avail / | tail -1)"
log "ende FEHLER=$FEHLER"
exit $FEHLER
