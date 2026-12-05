#!/bin/sh
# Einheitstests des Watchdog-Dienstes tvs-wache auf dem Bauhost, ohne Hardware-Watchdog.
#   sh wache_test.sh QUELLE/wache.c
# Statt /dev/watchdog dient eine gewoehnliche Datei (die ioctl-Aufrufe scheitern dort folgenlos). Helfer und
# Neustart sind durch Skripte ersetzt, die nur Dateien schreiben: Es wird nie ein echter Neustart ausgeloest.
set -u
QUELLE=$1
W=$(mktemp -d)
nr=0; fehler=0
pruefe() { nr=$((nr + 1)); if [ "$1" = 0 ]; then echo "ok $nr - $2"; else echo "not ok $nr - $2"; fehler=$((fehler + 1)); fi; }
ja() { if "$@"; then echo 0; else echo 1; fi; }

gcc -std=gnu11 -Wall -Wextra -Werror -Wno-unused-parameter -o "$W/tvs-wache" "$QUELLE" || { echo "not ok - Uebersetzung"; exit 1; }
printf '#!/bin/sh\necho "$*" >> %s/helfer.log\n' "$W" > "$W/helfer"; chmod +x "$W/helfer"

umgebung() {  # umgebung START_S PULS_MAX_S GESUND_S [GERAET]
	rm -rf "$W/run" "$W/helfer.log" "$W/neustart" "$W/aus"; mkdir -p "$W/run"; : > "$W/wd"
	printf 'wache.geraet=%s\nwache.zeit_s=1\nwache.nachlauf_s=1\nwache.start_s=%s\nwache.puls_max_s=%s\nwache.gesund_s=%s\nwache.gesund_lang_s=3600\nupdate.helfer=%s/helfer\n' \
		"${4:-$W/wd}" "$1" "$2" "$3" "$W" > "$W/profil"
}
starte() { TVS_PROFIL=$W/profil TVS_RUN=$W/run TVS_NEUSTART="touch $W/neustart" "$W/tvs-wache" > "$W/aus" 2>&1 & PID=$!; }
pulse() {  # pulse SEKUNDEN: Puls wie die Hauptschleife der Oberflaeche
	i=0; while [ "$i" -lt $(($1 * 4)) ]; do printf '%010d\n' "$i" > "$W/run/puls"; i=$((i + 1)); sleep 0.25; done
}
warte_auf() { i=0; while [ ! -e "$1" ] && [ "$i" -lt "$2" ]; do sleep 0.5; i=$((i + 1)); done; [ -e "$1" ]; }

echo "# -- ohne Geraet"
umgebung 2 2 60 "$W/gibt-es-nicht"
TVS_PROFIL=$W/profil TVS_RUN=$W/run "$W/tvs-wache" > "$W/aus" 2>&1; r=$?
pruefe $( ([ $r = 1 ] && grep -q '"ereignis":"kein_geraet"' "$W/aus"); echo $?) "fehlendes Geraet wird gemeldet, Dienst endet"

echo "# -- Oberflaeche wird nie bereit"
umgebung 2 2 60; starte
warte_auf "$W/neustart" 20; r=$?
wait $PID 2>/dev/null
pruefe $r "ohne Bereitmeldung: Neustart nach Ablauf (Hardware-Watchdog wirkungslos, also selbst)"
pruefe $( (grep -q '"ereignis":"ausloesung","grund":"kein_bereit"' "$W/aus"); echo $?) "Ausloesung mit Grund kein_bereit gemeldet"
pruefe $( (grep -qx 'wache kein_bereit' "$W/helfer.log"); echo $?) "Zaehler in der Bootsteuerung ueber den Helfer erhoeht"
pruefe $( (grep -q '"ereignis":"wirkungslos"' "$W/aus"); echo $?) "fehlende Hardware-Wirkung wird gemeldet"

echo "# -- Oberflaeche friert nach dem Start ein"
umgebung 30 2 1; starte
: > "$W/run/bereit"; pulse 4
warte_auf "$W/neustart" 20; r=$?
wait $PID 2>/dev/null
pruefe $r "Puls steht: Neustart"
pruefe $( (grep -q '"grund":"eingefroren"' "$W/aus"); echo $?) "Ausloesung mit Grund eingefroren"
pruefe $( (grep -qx 'gesund kurz' "$W/helfer.log"); echo $?) "vorher gesunder Betrieb gemeldet (Startzaehler zuruecksetzen)"
pruefe $( ([ "$(grep -c '^wache ' "$W/helfer.log")" = 1 ]); echo $?) "genau eine Ausloesung je Start"

echo "# -- gesunder Betrieb"
umgebung 30 2 60; starte
: > "$W/run/bereit"; pulse 6
pruefe $( (kill -0 $PID); echo $?) "laeuft weiter, solange der Puls kommt"
pruefe $( ([ ! -e "$W/neustart" ] && ! grep -q ausloesung "$W/aus"); echo $?) "keine Ausloesung bei gesundem Betrieb"
kill $PID 2>/dev/null; wait $PID 2>/dev/null

echo "# -- langsamer Start: Bereitmeldung erst nach mehr als puls_max_s, erster Puls kurz danach"
# Befund abnahme-p4-01 H1: Unter Last wurde die Oberflaeche erst 18 s nach Kernelstart bereit. Zwischen der
# Bereitmarke und dem ersten Puls der Hauptschleife liegt ein Bildaufbau. Die Pulsfrist beginnt mit der
# Bereitschaft, nicht mit dem Start des Dienstes; die Startfrist (start_s) deckt die Zeit davor ab.
umgebung 30 2 60; starte
sleep 4; : > "$W/run/bereit"; sleep 1.5; pulse 3
pruefe $( ([ ! -e "$W/neustart" ] && ! grep -q ausloesung "$W/aus"); echo $?) "langsamer Start mit Puls nach Bereitmeldung: keine Ausloesung"
kill $PID 2>/dev/null; wait $PID 2>/dev/null

echo "# -- Startmessung nach der Bereitmarke laenger als puls_max_s, erster Puls erst danach (Restfenster)"
# Befund Phase 4: Die Darstellungsmessung laeuft nach der Bereitmarke und vor der Hauptschleife. Dauert sie
# laenger als puls_max_s, galt die laufende Oberflaeche bisher als eingefroren. Gestartet gilt sie jetzt erst mit
# Bereitmarke und erstem Puls; bis dahin gilt nur die Startfrist. Zeiten fest vorgegeben, nicht vom Wirt abhaengig.
umgebung 30 2 60; starte
sleep 1; : > "$W/run/bereit"; sleep 4; pulse 3
pruefe $( ([ ! -e "$W/neustart" ] && ! grep -q ausloesung "$W/aus"); echo $?) "Bereitmarke, erster Puls 4 s spaeter (Frist 2 s): keine Ausloesung"
kill $PID 2>/dev/null; wait $PID 2>/dev/null

echo "# -- nach dem ersten Puls gilt die Pulsfrist unveraendert"
umgebung 30 2 60; starte
sleep 1; : > "$W/run/bereit"; sleep 3; pulse 2
warte_auf "$W/neustart" 20; r=$?
wait $PID 2>/dev/null
pruefe $r "Puls steht nach dem Start: Neustart"
pruefe $( (grep -q '"grund":"eingefroren"' "$W/aus"); echo $?) "Ausloesung mit Grund eingefroren"

echo "# -- bereit, aber nie ein Puls: Startfrist"
umgebung 3 2 60; starte
sleep 1; : > "$W/run/bereit"
warte_auf "$W/neustart" 20; r=$?
wait $PID 2>/dev/null
pruefe $r "Bereitmeldung ohne jeden Puls: Neustart nach Ablauf der Startfrist"
pruefe $( (grep -q '"grund":"kein_puls"' "$W/aus"); echo $?) "Ausloesung mit Grund kein_puls"

echo "# -- ganzes System angehalten (Emulator ohne Rechenzeit): keine Ausloesung"
umgebung 30 2 60; starte
: > "$W/run/bereit"; pulse 2
# Dienst und Oberflaeche gemeinsam 6 s anhalten (wie eine angehaltene VM), dann weiter
kill -STOP $PID; sleep 6; kill -CONT $PID
pulse 3
pruefe $( (grep -q '"ereignis":"luecke"' "$W/aus"); echo $?) "Luecke wird erkannt und gemeldet"
pruefe $( ([ ! -e "$W/neustart" ] && ! grep -q ausloesung "$W/aus"); echo $?) "Luecke zaehlt nicht als eingefrorene Oberflaeche"
kill $PID 2>/dev/null; wait $PID 2>/dev/null

echo "1..$nr"
echo "# $nr Pruefungen, $fehler fehlgeschlagen"
rm -rf "$W"
[ "$fehler" = 0 ]
