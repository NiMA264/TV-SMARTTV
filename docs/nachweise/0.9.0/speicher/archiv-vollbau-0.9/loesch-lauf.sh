#!/bin/sh
# Entfernen der vier archivierten R1-Bauordner von 0.9.0 (Freigabe des Nutzers 2026-11-28: "Ja, entfernen").
# Nur die vier einzeln genannten Pfade und danach der leere Ordner vollbau-0.9. Vorher Archivpruefung;
# bei jeder Abweichung Abbruch ohne Loeschung.
Z=/mnt/f/Projekte/TV-SMARTTV-archiv/vollbau-0.9
P=$Z/loeschung-protokoll.txt
AKTIV="bau bau-aarch64 bau-0.9-aarch64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.0-fc7f0fc schluessel ansicht s4-proto vollbau-0.8"
log() { echo "$(date -u +%FT%TZ) $*" | tee -a $P; }
fingerabdruck() {
	cd /opt/tvsmart && for a in $AKTIV; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | cut -d' ' -f1
}
log "start Loeschlauf"
log "df vorher: $(df -B1 --output=used,avail / | tail -1)"
F0=$(fingerabdruck); log "fingerabdruck_aktiv_vorher $F0"
log "== Archivpruefung sha256sum -c"
if (cd $Z && cat arm-a.tar.xz.sha256 arm-b.tar.xz.sha256 x86-a.tar.xz.sha256 x86-b.tar.xz.sha256 | sha256sum -c) >> $P 2>&1; then
	log "alle Archive unveraendert"
else
	log "ABBRUCH: Archivpruefung fehlgeschlagen, nichts geloescht"; log "ende FEHLER=1"; exit 1
fi
FEHLER=0
for n in arm-a arm-b x86-a x86-b; do
	k=/opt/tvsmart/vollbau-0.9/$n
	[ -f $Z/$n.tar.xz ] || { log "UEBERSPRUNGEN $k: kein Archiv $n.tar.xz"; FEHLER=1; continue; }
	rm -rf --one-file-system "$k"; r=$?
	if [ -e "$k" ]; then log "FEHLER $k noch vorhanden (Exit $r)"; FEHLER=1; else log "entfernt $k (Exit $r)"; fi
done
if [ "$FEHLER" = 0 ]; then
	rmdir /opt/tvsmart/vollbau-0.9 && log "entfernt /opt/tvsmart/vollbau-0.9 (leer)" || { log "vollbau-0.9 nicht leer: $(ls -A /opt/tvsmart/vollbau-0.9 | tr '\n' ' ')"; FEHLER=1; }
fi
sync
log "df nach Loeschung: $(df -B1 --output=used,avail / | tail -1)"
F1=$(fingerabdruck); log "fingerabdruck_aktiv_nachher $F1"
[ "$F0" = "$F1" ] && log "aktive Ordner unveraendert" || { log "AKTIVE ORDNER VERAENDERT"; FEHLER=1; }
log "== fstrim"
fstrim -v / >> $P 2>&1; log "fstrim Exit $?"
log "df nach fstrim: $(df -B1 --output=used,avail / | tail -1)"
log "ende FEHLER=$FEHLER"
