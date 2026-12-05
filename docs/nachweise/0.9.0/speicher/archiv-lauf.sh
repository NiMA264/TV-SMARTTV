#!/bin/sh
# Archivierung abgeschlossener Bauordner nach F: (Freigabe 2026-11-27, Schritte 4-7). Originale bleiben unveraendert.
# Ablauf je Ordner: Manifest Original -> tar (POSIX/pax, numerische Besitzer, xattrs, ACLs) -> Manifest aus tar -> Vergleich.
# Danach: Gewinnrechnung, Wiederherstellungsprobe (arm-a) in eigenes ext4-Abbild auf F:, Fingerabdruck aktiver Ordner vorher/nachher.
M=/mnt/e/DevTools/tvsmart-arbeit/archiv/manifest.py
Z=/mnt/f/Projekte/TV-SMARTTV-archiv/bauordner-2026-11-27
W=/mnt/tvs-wiederherstellung
KANDIDATEN="vollbau-0.8/x86-1 vollbau-0.8/x86-a vollbau-0.8/x86-b vollbau-0.8/arm-a vollbau-0.8/arm-b bau-1 bau-2"
AKTIV="bau bau-aarch64 bau-0.9-aarch64 dl buildroot-2026.02.3 quellen quelle-0.8.0-530841e quelle-0.8.0-8f446bd schluessel ansicht"
mkdir -p $Z
P=$Z/protokoll.txt
log() { echo "$(date -u +%FT%TZ) $*" | tee -a $P; }
fingerabdruck() {
	cd /opt/tvsmart && for a in $AKTIV; do find "$a" -xdev -printf '%p %y %m %s %T@ %i\n'; done | sort | sha256sum | cut -d' ' -f1
}
log "start, Ziel $Z"
F0=$(fingerabdruck); log "fingerabdruck_aktiv_vorher $F0"
FEHLER=0
for k in $KANDIDATEN; do
	n=$(echo $k | tr / _)
	log "== $k: belegt $(du -s -B1 /opt/tvsmart/$k | cut -f1) B, scheinbar $(du -sb /opt/tvsmart/$k | cut -f1) B"
	python3 $M baum /opt/tvsmart $k $Z/$n.orig.manifest || { log "FEHLER Manifest $k"; FEHLER=1; continue; }
	log "$k: manifest original $(sed -n 2p $Z/$n.orig.manifest)"
	tar --format=posix --numeric-owner --xattrs --acls -C /opt/tvsmart -cf $Z/$n.tar $k || { log "FEHLER tar $k (Exit $?)"; FEHLER=1; continue; }
	log "$k: tar $(stat -c %s $Z/$n.tar) B"
	python3 $M tar $Z/$n.tar $Z/$n.tar.manifest || { log "FEHLER Tar-Manifest $k"; FEHLER=1; continue; }
	if python3 $M vergleich $Z/$n.orig.manifest $Z/$n.tar.manifest >> $P 2>&1; then
		log "$k: ARCHIV GLEICH ORIGINAL ($(sed -n 2p $Z/$n.tar.manifest))"
	else
		log "$k: ARCHIV WEICHT AB"; FEHLER=1
	fi
done
log "== Gewinnrechnung (Bloecke, die nur in den Kandidaten liegen)"
(cd /opt/tvsmart && python3 $M gewinn /opt/tvsmart $KANDIDATEN) | tee -a $P
log "== Wiederherstellungsprobe vollbau-0.8/arm-a"
G=$(( $(du -sb /opt/tvsmart/vollbau-0.8/arm-a | cut -f1) * 13 / 10 / 1048576 ))
truncate -s ${G}M $Z/wiederherstellung.ext4 && mkfs.ext4 -q -F $Z/wiederherstellung.ext4 && mkdir -p $W && mount -o loop $Z/wiederherstellung.ext4 $W
if mountpoint -q $W; then
	tar --numeric-owner --xattrs --acls -xpf $Z/vollbau-0.8_arm-a.tar -C $W; log "entpackt, Exit $?"
	python3 $M baum $W vollbau-0.8/arm-a $Z/wiederherstellung-arm-a.manifest
	if python3 $M vergleich $Z/vollbau-0.8_arm-a.orig.manifest $Z/wiederherstellung-arm-a.manifest >> $P 2>&1; then
		log "WIEDERHERSTELLUNG GLEICH ORIGINAL (Inhalt, Modus, Besitzer, mtime ns, Symlinks, Hardlinks, xattrs)"
	else log "WIEDERHERSTELLUNG WEICHT AB"; FEHLER=1; fi
	umount $W
else log "FEHLER: Abbild nicht eingehaengt"; FEHLER=1; fi
F1=$(fingerabdruck); log "fingerabdruck_aktiv_nachher $F1"
[ "$F0" = "$F1" ] && log "aktive Ordner unveraendert" || { log "AKTIVE ORDNER VERAENDERT"; FEHLER=1; }
(cd $Z && sha256sum *.tar > tar.sha256 && log "tar.sha256 geschrieben")
log "ende FEHLER=$FEHLER"
