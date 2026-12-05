#!/bin/sh
# Entfernen der vier archivierten s3-Ordner (Freigabe des Nutzers 2026-11-29: "Ja, vier löschen", anhand der
# Freigabeliste in docs/nachweise/0.9.0/speicher/archiv-vollbau-0.9-s3/ERGEBNIS.md Abschnitt 7).
# Nur die vier einzeln genannten Pfade. Vorher Archivpruefung; bei jeder Abweichung Abbruch ohne Loeschung.
set -u
Z=/mnt/f/Projekte/TV-SMARTTV-archiv/vollbau-0.9-s3
B=/opt/tvsmart/vollbau-0.9-s3
P=$Z/loeschung-protokoll.txt
AUS=/mnt/e/DevTools/tvsmart-arbeit/archiv-s3
ORDNER="s3-x86-a s3-x86-b s3-arm-a3 s3-arm-b3"
log() { echo "$(date -u +%FT%TZ) $*" | tee -a $P; }
fa() { cd /opt/tvsmart && for a in bau bau-aarch64 bau-0.9-aarch64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.0-fc7f0fc schluessel ansicht s4-proto vollbau-0.8; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | cut -d' ' -f1; }
fn() { cd /opt/tvsmart && for a in quelle-0.9.0-d932f58 quelle-0.9.0-9c8aa56 quelle-0.9.0-fd806d0 vollbau-0.9-s3/s3-x86-a4 vollbau-0.9-s3/s3-x86-b4; do find "$a" -xdev -printf '%p %y %m %s %T@\n'; done | sort | sha256sum | cut -d' ' -f1; }
fdl() { (cd /opt/tvsmart/dl && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum) | sha256sum | cut -d' ' -f1; }
fgeg() { xargs -d '\n' sha256sum < $AUS/gegenstuecke.txt | sha256sum | cut -d' ' -f1; }
log "start Loeschlauf"
log "df vorher: $(df -B1 --output=used,avail / | tail -1)"
# Gegenstuecke ausserhalb der vier (Pfade, die nach dem Entfernen bestehen bleiben)
awk '{z[$1]++; n[$1]=$2} END{for(k in z) if(z[k]<n[k]) print k}' $AUS/hardlinks.txt | sort > $AUS/inoden-aussen.txt
find /opt/tvsmart -xdev -path $B/s3-x86-a -prune -o -path $B/s3-x86-b -prune -o -path $B/s3-arm-a3 -prune -o -path $B/s3-arm-b3 -prune -o \
	-type f -links +1 -printf '%i %p\n' | awk 'NR==FNR{w[$1]=1; next} ($1 in w){sub(/^[0-9]+ /,""); print}' $AUS/inoden-aussen.txt - | LC_ALL=C sort > $AUS/gegenstuecke.txt
log "gegenstuecke_pfade $(wc -l < $AUS/gegenstuecke.txt) inoden $(wc -l < $AUS/inoden-aussen.txt)"
A0=$(fa); N0=$(fn); D0=$(fdl); G0=$(fgeg)
log "vorher alt=$A0 neu=$N0 dl=$D0 gegenstuecke=$G0"
log "== Archivpruefung sha256sum -c"
if (cd $Z && cat s3-x86-a.tar.xz.sha256 s3-x86-b.tar.xz.sha256 s3-arm-a3.tar.xz.sha256 s3-arm-b3.tar.xz.sha256 | sha256sum -c) >> $P 2>&1; then
	log "alle Archive unveraendert"
else
	log "ABBRUCH: Archivpruefung fehlgeschlagen, nichts geloescht"; log "ende FEHLER=1"; exit 1
fi
FEHLER=0
for n in $ORDNER; do
	k=$B/$n
	[ -s $Z/$n.tar.xz ] || { log "UEBERSPRUNGEN $k: kein Archiv"; FEHLER=1; continue; }
	rm -rf --one-file-system "$k"; r=$?
	if [ -e "$k" ]; then log "FEHLER $k noch vorhanden (Exit $r)"; FEHLER=1; else log "entfernt $k (Exit $r)"; fi
done
sync
log "df nach Loeschung: $(df -B1 --output=used,avail / | tail -1)"
log "verbleibend unter $B: $(ls $B | tr '\n' ' ')"
A1=$(fa); N1=$(fn); D1=$(fdl); G1=$(fgeg)
log "nachher alt=$A1 neu=$N1 dl=$D1 gegenstuecke=$G1"
[ "$A0$N0$D0$G0" = "$A1$N1$D1$G1" ] && log "aktive Ordner, dl und Gegenstuecke unveraendert" || { log "VERAENDERT"; FEHLER=1; }
log "== fstrim"
fstrim -v / >> $P 2>&1; log "fstrim Exit $?"
log "df nach fstrim: $(df -B1 --output=used,avail / | tail -1)"
log "ende FEHLER=$FEHLER"
