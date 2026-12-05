#!/bin/sh
# Entfernen von /opt/tvsmart/vollbau-0.9-s3/s3-x86-b4 (Freigabe des Nutzers 2026-11-29: "Ja, löschen und kompaktieren",
# Freigabeliste docs/nachweise/0.9.0/speicher/archiv-s3-x86-b4/ERGEBNIS.md Abschnitt 4). Nur dieser eine Pfad.
# Vorher Archivpruefung und Benutzungspruefung; bei jeder Abweichung Abbruch ohne Loeschung.
set -u
Z=/mnt/f/Projekte/TV-SMARTTV-archiv/vollbau-0.9-s3
K=/opt/tvsmart/vollbau-0.9-s3/s3-x86-b4
P=$Z/loeschung-b4-protokoll.txt
AUS=/mnt/e/DevTools/tvsmart-arbeit/archiv-b4
log() { echo "$(date -u +%FT%TZ) $*" | tee -a $P; }
fa() { cd /opt/tvsmart && for a in bau bau-aarch64 bau-0.9-aarch64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd quelle-0.9.0-fc7f0fc schluessel ansicht s4-proto vollbau-0.8; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | cut -d' ' -f1; }
fn() { cd /opt/tvsmart && for a in quelle-0.9.0-d932f58 quelle-0.9.0-9c8aa56 quelle-0.9.0-fd806d0 quelle-0.9.0-459ef7c vollbau-0.9-s3/s3-x86-a4; do find "$a" -xdev -printf '%p %y %m %s %T@\n'; done | sort | sha256sum | cut -d' ' -f1; }
fdl() { (cd /opt/tvsmart/dl && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum) | sha256sum | cut -d' ' -f1; }
fgeg() { xargs -d '\n' sha256sum < $AUS/gegenstuecke.txt | sha256sum | cut -d' ' -f1; }
log "start Loeschlauf $K"
[ "$(readlink -f $K)" = "$K" ] || { log "ABBRUCH: Pfad weicht ab"; exit 1; }
n=0; for p in /proc/[0-9]*; do for l in "$p/cwd" "$p/root" "$p/exe" "$p"/fd/*; do z=$(readlink "$l" 2>/dev/null) || continue; case "$z" in "$K"|"$K"/*) log "IN BENUTZUNG ${p#/proc/} -> $z"; n=$((n+1));; esac; done; done
[ "$n" = 0 ] || { log "ABBRUCH: in Benutzung, nichts geloescht"; exit 1; }
[ "$(grep -c " $K" /proc/mounts)" = 0 ] || { log "ABBRUCH: Mount darunter"; exit 1; }
log "benutzung 0, mounts 0"
log "df vorher: $(df -B1 --output=used,avail / | tail -1)"
awk '{z[$1]++; n[$1]=$2} END{for(k in z) if(z[k]<n[k]) print k}' $AUS/hardlinks.txt | sort > $AUS/inoden-aussen.txt
find /opt/tvsmart -xdev -path $K -prune -o -type f -links +1 -printf '%i %p\n' | awk 'NR==FNR{w[$1]=1; next} ($1 in w){sub(/^[0-9]+ /,""); print}' $AUS/inoden-aussen.txt - | LC_ALL=C sort > $AUS/gegenstuecke.txt
log "gegenstuecke_pfade $(wc -l < $AUS/gegenstuecke.txt) inoden $(wc -l < $AUS/inoden-aussen.txt)"
A0=$(fa); N0=$(fn); D0=$(fdl); G0=$(fgeg)
log "vorher alt=$A0 neu=$N0 dl=$D0 gegenstuecke=$G0"
if (cd $Z && sha256sum -c s3-x86-b4.tar.xz.sha256) >> $P 2>&1; then log "Archiv unveraendert"; else log "ABBRUCH: Archivpruefung fehlgeschlagen, nichts geloescht"; exit 1; fi
rm -rf --one-file-system "$K"; r=$?
FEHLER=0
if [ -e "$K" ]; then log "FEHLER $K noch vorhanden (Exit $r)"; FEHLER=1; else log "entfernt $K (Exit $r)"; fi
sync
log "df nach Loeschung: $(df -B1 --output=used,avail / | tail -1)"
log "verbleibend unter vollbau-0.9-s3: $(ls /opt/tvsmart/vollbau-0.9-s3 | tr '\n' ' ')"
A1=$(fa); N1=$(fn); D1=$(fdl); G1=$(fgeg)
log "nachher alt=$A1 neu=$N1 dl=$D1 gegenstuecke=$G1"
[ "$A0$N0$D0$G0" = "$A1$N1$D1$G1" ] && log "aktive Ordner, dl und Gegenstuecke unveraendert" || { log "VERAENDERT"; FEHLER=1; }
fstrim -v / >> $P 2>&1; log "fstrim Exit $?"
log "df nach fstrim: $(df -B1 --output=used,avail / | tail -1)"
log "ende FEHLER=$FEHLER"
