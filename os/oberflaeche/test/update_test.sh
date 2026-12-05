#!/bin/sh
# Einheitstests des Aktualisierungshelfers tvs-update gegen Dateien statt Partitionen.
#   sh update_test.sh PFAD/ZU/tvs-update PRUEFPROGRAMM
# PRUEFPROGRAMM ist tvs-signatur (libsodium) oder ein Aufruf davon, z. B. ueber den musl-Lader des Zielsystems.
# Ausgabe im TAP-Stil. Prueft Signatur, Rueckschrittschutz, Paketpruefung, Schreiben in die inaktive Partition,
# Bootsteuerung (grubenv mit Sicherung grubenv.b), Abweisen manipulierter und beschaedigter Pakete, Abbruch mitten
# im Schreiben, Bestaetigen, Rueckfall, Watchdog-Zaehler, Gesundmeldung und Reparatur beschaedigter Bootsteuerung.
# Die Schluessel dieses Tests entstehen nur im Testordner (OpenSSL) und werden danach geloescht.
set -u
HELFER=$1
PRUEFER=$2
W=$(mktemp -d)
nr=0; fehler=0
pruefe() { nr=$((nr + 1)); if [ "$1" = 0 ]; then echo "ok $nr - $2"; else echo "not ok $nr - $2"; fehler=$((fehler + 1)); fi; }
ja() { if "$@"; then echo 0; else echo 1; fi; }
MB=1048576

# Testschluessel: zugelassen (gut) und fremd
for k in gut fremd; do openssl genpkey -algorithm ed25519 -out "$W/$k.key" 2>/dev/null; done
pubhex() { openssl pkey -in "$1" -pubout -outform DER | tail -c 32 | od -An -tx1 | tr -d ' \n'; }
kennung() { openssl pkey -in "$1" -pubout -outform DER | tail -c 32 | sha256sum | cut -c1-16; }
printf '# Test\nschluessel=%s\n' "$(pubhex "$W/gut.key")" > "$W/schluessel"

envdatei() {  # envdatei ZIEL ZEILEN...
	z=$1; shift
	{ echo "# GRUB Environment Block"; for l in "$@"; do echo "$l"; done; } > "$W/g"
	n=$(wc -c < "$W/g"); { cat "$W/g"; head -c $((1024 - n)) /dev/zero | tr '\000' '#'; } > "$z"
}
setze_env() { envdatei "$W/u/steuer/boot/grub/grubenv" "$@"; envdatei "$W/u/steuer/boot/grub/grubenv.b" "$@"; }
neu_umgebung() {
	rm -rf "$W/u"; mkdir -p "$W/u/steuer/boot/grub" "$W/u/sys" "$W/u/run" "$W/u/daten"
	setze_env tvs_env=1 aktiv=A gut_A=1
	head -c $((8 * MB)) /dev/zero > "$W/u/sys/system-A"
	head -c $((8 * MB)) /dev/zero > "$W/u/sys/system-B"
	printf 'speicher.daten=%s\nupdate.bereit_s=1\n' "$W/u/daten" > "$W/u/profil"
	printf 'version=0.8.0\nfolge=800\ngeraet=tvsmart-qemu-x86_64\n' > "$W/u/bau"
	printf 'format=2\nsprache=en\n' > "$W/u/daten/einstellungen.conf"
	printf 'console=ttyS0 tvs.modus=normal tvs.slot=A tvs.wache=1 tvs.steuer=haupt\n' > "$W/u/cmdline"
}
# Paket: Manifest (letzte Zeile signatur=) im ersten 4-KiB-Block, Nutzdaten ab 1 MiB.
#   paket DATEI MIB VERSION [FOLGE] [ART] [KOPF-SHA]
# ART: gut, unsigniert, manipuliert, fremd, tarnung, geraet, nachsatz
paket() {
	head -c $(($2 * MB)) /dev/urandom > "$W/nutz"
	folge=${4:-801}; art=${5:-gut}
	s=${6:-$(sha256sum "$W/nutz" | cut -d' ' -f1)}
	signier=$W/gut.key; nenne=$W/gut.key; geraet=tvsmart-qemu-x86_64
	case "$art" in fremd) signier=$W/fremd.key; nenne=$W/fremd.key ;; tarnung) signier=$W/fremd.key ;; geraet) geraet=anderes ;; esac
	if [ "$art" = unsigniert ]; then
		printf 'format=TVS-UPDATE-1\nversion=%s\nziel=system\nbytes=%s\nsha256=%s\n' "$3" $(($2 * MB)) "$s" > "$W/kopf"
	else
		printf 'format=TVS-UPDATE-2\ngeraet=%s\nversion=%s\nfolge=%s\nziel=system\nbytes=%s\nsha256=%s\nschluessel=%s\n' \
			"$geraet" "$3" "$folge" $(($2 * MB)) "$s" "$(kennung "$nenne")" > "$W/manifest"
		openssl pkeyutl -sign -inkey "$signier" -rawin -in "$W/manifest" -out "$W/sig"
		[ "$art" = manipuliert ] && sed -i 's/^version=.*/version=untergeschoben/' "$W/manifest"
		{ cat "$W/manifest"; printf 'signatur=%s\n' "$(od -An -tx1 "$W/sig" | tr -d ' \n')"; } > "$W/kopf"
		[ "$art" = nachsatz ] && printf 'folge=999\n' >> "$W/kopf"
	fi
	head -c $MB /dev/zero > "$1"
	dd if="$W/kopf" of="$1" conv=notrunc 2>/dev/null
	cat "$W/nutz" >> "$1"
}
lauf() {
	TVS_PROFIL=$W/u/profil TVS_STEUERUNG_DIR=$W/u/steuer TVS_SYSTEM_DIR=$W/u/sys TVS_RUN=$W/u/run TVS_DATEN=$W/u/daten \
	TVS_MEDIUM=$W/medium TVS_BAU=$W/u/bau TVS_SLOT=${SLOT:-A} TVS_NEUSTART=${TVS_NEUSTART:-true} \
	TVS_SIGNATUR=$PRUEFER TVS_SCHLUESSEL=${SCHL:-$W/schluessel} TVS_CMDLINE=$W/u/cmdline sh "$HELFER" "$@"
}
lauf_gruppe() {
	TVS_PROFIL=$W/u/profil TVS_STEUERUNG_DIR=$W/u/steuer TVS_SYSTEM_DIR=$W/u/sys TVS_RUN=$W/u/run TVS_DATEN=$W/u/daten \
	TVS_MEDIUM=$W/medium TVS_BAU=$W/u/bau TVS_SLOT=A TVS_NEUSTART=true \
	TVS_SIGNATUR=$PRUEFER TVS_SCHLUESSEL=$W/schluessel TVS_CMDLINE=$W/u/cmdline setsid sh -c 'echo $$ > "$1"; shift; exec sh "$@"' x "$W/gruppe" "$HELFER" "$@"
}
envw() { grep -v '^#' "$W/u/steuer/boot/grub/${2:-grubenv}" | grep "^$1=" | head -n 1 | cut -d= -f2; }
status() { sed -n "s/^$1=//p" "$W/u/run/update-status"; }
groesse_ok() { [ "$(wc -c < "$W/u/steuer/boot/grub/grubenv")" = 1024 ] && head -n 1 "$W/u/steuer/boot/grub/grubenv" | grep -q '^# GRUB Environment Block$'; }
beide_gleich() { cmp -s "$W/u/steuer/boot/grub/grubenv" "$W/u/steuer/boot/grub/grubenv.b"; }
b_leer() { cmp -s "$W/u/sys/system-B" /dev/zero -n $((8 * MB)); }

echo "# -- Pruefprogramm direkt"
paket "$W/medium" 1 x; head -c 4096 "$W/medium" | tr -d '\000' > "$W/m"
"$PRUEFER" pruefe "$W/schluessel" "$W/m" > /dev/null; pruefe $? "tvs-signatur: gueltige Signatur (OpenSSL signiert, libsodium prueft)"
sed 's/^folge=801/folge=802/' "$W/m" > "$W/m2"; "$PRUEFER" pruefe "$W/schluessel" "$W/m2" > /dev/null; r=$?
pruefe $([ $r = 1 ] && echo 0 || echo 1) "tvs-signatur: ein geaendertes Zeichen macht die Signatur ungueltig (Exit $r)"
[ "$("$PRUEFER" kennung "$W/schluessel")" = "$(kennung "$W/gut.key")" ]; pruefe $? "tvs-signatur: Schluesselkennung wie bei OpenSSL"

echo "# -- 1. Gueltiges Paket"
neu_umgebung; paket "$W/medium" 6 0.8.1-test
lauf installiere > "$W/aus" 2>&1; r=$?
pruefe $r "gueltig signiertes Paket wird installiert"
pruefe $( ([ "$(status phase)" = fertig ]); echo $?) "Phase fertig"
cmp -s -n $((6 * MB)) "$W/nutz" "$W/u/sys/system-B"; pruefe $? "Nutzdaten liegen bytegleich in Partition B"
cmp -s "$W/u/sys/system-A" /dev/zero -n $((8 * MB)); pruefe $? "aktive Partition A bleibt unberuehrt"
pruefe $( ([ "$(envw probe)" = B ] && [ "$(envw probe_rest)" = 3 ] && [ "$(envw aktiv)" = A ]); echo $?) "Probestart B mit drei Versuchen, aktiv bleibt A"
pruefe $( ([ "$(envw probe_version)" = 0.8.1-test ] && [ "$(envw probe_folge)" = 801 ] && [ "$(envw vorher_version)" = 0.8.0 ]); echo $?) "Version und Folge in der Bootsteuerung"
pruefe $( ([ -z "$(envw gut_B)" ] && [ "$(envw gut_A)" = 1 ]); echo $?) "B gilt bis zur Bestaetigung nicht als gueltig, A weiter gueltig"
groesse_ok; pruefe $? "grubenv genau 1024 Bytes mit Kopfzeile"
beide_gleich; pruefe $? "Haupt- und Sicherungsdatei der Bootsteuerung gleich"
cmp -s "$W/u/daten/einstellungen.conf" "$W/u/daten/einstellungen.vor-update"; pruefe $? "Einstellungen vor der Umschaltung gesichert"

echo "# -- 2. Zweites Paket, solange der Probestart offen ist"
lauf installiere > "$W/aus" 2>&1; r=$?
pruefe $( ([ $r -ne 0 ] && [ "$(status grund)" = update_probe_offen ]); echo $?) "offener Probestart verhindert weiteres Schreiben"

echo "# -- 3. Bestaetigen nach gelungenem Probestart"
printf 'version=0.8.1-test\nfolge=801\ngeraet=tvsmart-qemu-x86_64\n' > "$W/u/bau"
SLOT=B lauf bestaetige > "$W/aus" 2>&1
pruefe $( ([ "$(envw aktiv)" = B ] && [ -z "$(envw probe)" ] && [ "$(envw rueckfall)" = 0 ]); echo $?) "Bestaetigung macht B aktiv und loescht den Probestart"
pruefe $( ([ "$(envw gut_B)" = 1 ] && [ "$(envw min_folge)" = 801 ] && [ "$(envw zaehler)" = 0 ]); echo $?) "B gueltig, Mindestfolge 801, Startzaehler 0"
groesse_ok; pruefe $? "grubenv nach Bestaetigung weiter 1024 Bytes"
SLOT=B lauf bestaetige > "$W/aus" 2>&1; pruefe $? "zweite Bestaetigung aendert nichts und scheitert nicht"
pruefe $( ([ "$(envw aktiv)" = B ]); echo $?) "aktiv bleibt B"
# Dasselbe Paket noch einmal (gleiche Folge) auf dem bestaetigten System B: Rueckschritt
cp "$W/u/steuer/boot/grub/grubenv" "$W/env-vorher"
SLOT=B lauf installiere > "$W/aus" 2>&1; r=$?
pruefe $( ([ $r -ne 0 ] && [ "$(status grund)" = update_rueckschritt ]); echo $?) "gleiche Folge erneut: als Rueckschritt abgewiesen"
cmp -s "$W/env-vorher" "$W/u/steuer/boot/grub/grubenv"; pruefe $? "Bootsteuerung dabei unveraendert"

echo "# -- 4. Abweisen vor jedem Schreibzugriff"
abgewiesen() {  # abgewiesen GRUND TEXT: Grund stimmt, Partition B leer, Bootsteuerung unveraendert
	cp "$W/u/steuer/boot/grub/grubenv" "$W/env-vorher"
	lauf installiere > "$W/aus" 2>&1; r=$?
	ok=1
	[ $r -ne 0 ] && [ "$(status grund)" = "$1" ] && b_leer && cmp -s "$W/env-vorher" "$W/u/steuer/boot/grub/grubenv" && ok=0
	pruefe $ok "$2 (Grund $(status grund))"
}
neu_umgebung; paket "$W/medium" 4 x 801 unsigniert;  abgewiesen update_unsigniert "Paket ohne Signatur (Format 1) abgewiesen, nichts geschrieben"
neu_umgebung; paket "$W/medium" 4 x 801 manipuliert; abgewiesen update_signatur "Manifest nach dem Signieren geaendert: abgewiesen, nichts geschrieben"
neu_umgebung; paket "$W/medium" 4 x 801 fremd;       abgewiesen update_schluessel "mit nicht zugelassenem Schluessel signiert: abgewiesen"
neu_umgebung; paket "$W/medium" 4 x 801 tarnung;     abgewiesen update_signatur "fremder Schluessel mit falscher Kennung: Signatur ungueltig"
neu_umgebung; paket "$W/medium" 4 x 801 nachsatz;    abgewiesen update_format "Zeile nach der Signatur: abgewiesen"
neu_umgebung; paket "$W/medium" 4 x 801 geraet;      abgewiesen update_geraet "gueltig signiert fuer ein anderes Geraet: abgewiesen"
neu_umgebung; paket "$W/medium" 4 x 700;             abgewiesen update_rueckschritt "kleinere Folge (Versionsrueckschritt): abgewiesen"
neu_umgebung; paket "$W/medium" 4 x 800;             abgewiesen update_rueckschritt "gleiche Folge wie das laufende System: abgewiesen"
neu_umgebung; setze_env tvs_env=1 aktiv=A gut_A=1 min_folge=900; paket "$W/medium" 4 x 850
abgewiesen update_rueckschritt "unter der bestaetigten Mindestfolge: abgewiesen"
neu_umgebung; paket "$W/medium" 4 x; SCHL=$W/fehlt; abgewiesen update_schluessel "ohne Pruefschluessel im System: abgewiesen"; unset SCHL
neu_umgebung; paket "$W/medium" 4 0.8.2-test
printf 'X' | dd of="$W/medium" bs=1 seek=$((MB + 3 * MB + 17)) conv=notrunc 2>/dev/null
abgewiesen update_pruefsumme "Nutzdaten beschaedigt (Pruefsumme im signierten Manifest): abgewiesen"
neu_umgebung; paket "$W/medium" 2 x; printf 'format=ANDERES\n' | dd of="$W/medium" conv=notrunc 2>/dev/null
abgewiesen update_format "unbekanntes Paketformat abgewiesen"
neu_umgebung; paket "$W/medium" 9 zu-gross; abgewiesen update_zu_gross "Paket groesser als die Partition abgewiesen"
neu_umgebung; paket "$W/medium" 2 x 801 gut 0123456789abcdef; abgewiesen update_format "ungueltige Pruefsummenangabe abgewiesen"
rm -f "$W/medium"; lauf installiere > "$W/aus" 2>&1
pruefe $( ([ "$(status grund)" = update_kein_medium ]); echo $?) "fehlendes Medium wird gemeldet"

echo "# -- 5. Abbruch mitten im Schreiben (Prozess wird hart beendet)"
paket "$W/medium" 8 0.8.3-test
abgebrochen=1
for versuch in 1 2 3 4 5; do
	neu_umgebung
	# Ziel B vorher mit Muster fuellen und als gueltig fuehren, damit Ungueltigmachen und Markierung sichtbar werden
	head -c $((8 * MB)) /dev/zero | tr '\000' 'B' > "$W/u/sys/system-B"
	setze_env tvs_env=1 aktiv=A gut_A=1 gut_B=1
	# Eigene Prozessgruppe (setsid), damit der harte Abbruch auch laufende dd- und sha256sum-Kinder trifft,
	# wie ein Stromausfall. Sonst schreiben verwaiste Kinder in den naechsten Versuch hinein.
	(lauf_gruppe installiere > "$W/aus" 2>&1) &
	p=$!
	i=0
	while [ "$(status phase 2>/dev/null)" != schreiben ] && [ "$i" -lt 2000 ] && kill -0 $p 2>/dev/null; do i=$((i + 1)); done
	g=$(cat "$W/gruppe" 2>/dev/null)
	[ -n "$g" ] && /bin/kill -KILL -- "-$g" 2>/dev/null
	kill -9 $p 2>/dev/null; wait $p 2>/dev/null
	sleep 1
	if [ "$(status phase)" = schreiben ]; then abgebrochen=0; break; fi
done
pruefe $abgebrochen "Vorgang waehrend des Schreibens hart beendet"
pruefe $( ([ -z "$(envw probe)" ] && [ "$(envw aktiv)" = A ]); echo $?) "nach Abbruch kein Probestart: das bisherige System startet weiter"
pruefe $( ([ -z "$(envw gut_B)" ] && [ -z "$(envw gut_B grubenv.b)" ]); echo $?) "angefangene Partition B gilt in beiden Dateien nicht mehr als gueltig"
k=$(head -c $MB "$W/u/sys/system-B" | tr -d '\000' | wc -c)
pruefe $( ([ "$k" -lt $MB ]); echo $?) "angefangene Partition ist sichtbar ungueltig (Anfang ueberschrieben)"
lauf installiere > "$W/aus" 2>&1; r=$?
pruefe $r "erneuter Versuch nach Abbruch gelingt ($(status phase) $(status grund))"
cmp -s -n $((8 * MB)) "$W/nutz" "$W/u/sys/system-B"; pruefe $? "danach vollstaendig und bytegleich"

echo "# -- 6. Medium kuerzer als angegeben"
neu_umgebung; paket "$W/medium" 6 kurz
head -c $((1 * MB + 3 * MB)) "$W/medium" > "$W/medium.kurz"; mv "$W/medium.kurz" "$W/medium"
lauf installiere > "$W/aus" 2>&1; r=$?
pruefe $( ([ $r -ne 0 ] && [ -z "$(envw probe)" ]); echo $?) "abgeschnittenes Medium wird abgewiesen, kein Probestart"

echo "# -- 7. Start nach gescheitertem Probestart (GRUB hat rueckfall=1 gesetzt)"
neu_umgebung
printf 'format=2\nsprache=de\n' > "$W/u/daten/einstellungen.vor-update"
printf 'format=2\nsprache=en-neu\n' > "$W/u/daten/einstellungen.conf"
setze_env tvs_env=1 aktiv=A gut_A=1 probe= probe_rest= rueckfall=1 probe_version=kaputt
lauf boot > "$W/aus" 2>&1
grep -q '"ereignis":"rueckfall","art":"probestart"' "$W/aus"; pruefe $? "Rueckfall wird beim Start gemeldet"
pruefe $( ([ "$(envw rueckfall)" = 0 ]); echo $?) "Merker wird geloescht"
grep -q '^rueckfall=1' "$W/u/run/bootsteuerung"; pruefe $? "Anzeige behaelt den Rueckfall bis zum naechsten Start"
cmp -s "$W/u/daten/einstellungen.conf" "$W/u/daten/einstellungen.vor-update"; pruefe $? "Einstellungen vom Stand vor der Aktualisierung"
groesse_ok; pruefe $? "grubenv nach Rueckfall 1024 Bytes"

echo "# -- 8. Rueckfall nach Fehlstarts (GRUB hat rueckfall=2 gesetzt)"
neu_umgebung
printf 'format=2\nsprache=en-neu\n' > "$W/u/daten/einstellungen.conf"
printf 'format=2\nsprache=de\n' > "$W/u/daten/einstellungen.vor-update"
setze_env tvs_env=1 aktiv=A gut_A=1 gut_B=1 rueckfall=2 wechsel=1 zaehler=1
lauf boot > "$W/aus" 2>&1
grep -q '"ereignis":"rueckfall","art":"fehlstarts"' "$W/aus"; pruefe $? "Wechsel nach Fehlstarts wird gemeldet"
grep -q 'en-neu' "$W/u/daten/einstellungen.conf"; pruefe $? "Einstellungen bleiben beim Wechsel nach Fehlstarts unveraendert"

echo "# -- 9. Probestart ohne bereite Oberflaeche"
neu_umgebung
setze_env tvs_env=1 aktiv=A gut_A=1 probe=B probe_rest=2
# Der Neustart wird durch einen Eintrag in eine Datei ersetzt; ausserhalb des Geraets wird nie PID 1 angesprochen.
SLOT=B TVS_NEUSTART="touch $W/neustart-angefordert" lauf boot > "$W/aus" 2>&1
sleep 3
grep -q '"ereignis":"probestart"' "$W/aus"; pruefe $? "Probestart wird erkannt"
grep -q 'fehlstart' "$W/u/daten/protokoll/update.log" 2>/dev/null; pruefe $? "ohne bereite Oberflaeche: Fehlstart protokolliert"
pruefe $( ([ -f "$W/neustart-angefordert" ]); echo $?) "Fehlstart fordert einen Neustart an"
pruefe $( ([ "$(envw aktiv)" = A ]); echo $?) "Fehlstart macht B nicht aktiv"

echo "# -- 10. Watchdog-Zaehler und Gesundmeldung"
neu_umgebung; setze_env tvs_env=1 aktiv=A gut_A=1 zaehler=2
for i in 1 2 3 4; do lauf wache eingefroren > "$W/aus" 2>&1; done
pruefe $( (grep -q '"zaehler":3}' "$W/aus"); echo $?) "Ereignis meldet den gespeicherten Zaehler (3)"
pruefe $( ([ "$(envw wache)" = 3 ] && [ "$(envw wache grubenv.b)" = 3 ]); echo $?) "vier Ausloesungen: Zaehler bleibt bei 3 (Grenze fuer GRUB), in beiden Dateien"
lauf gesund kurz > "$W/aus" 2>&1
pruefe $( ([ "$(envw zaehler)" = 0 ] && [ "$(envw wache)" = 3 ]); echo $?) "gesund kurz: Startzaehler 0, Watchdog-Zaehler bleibt"
lauf gesund lang > "$W/aus" 2>&1
pruefe $( ([ "$(envw wache)" = 0 ] && [ "$(envw wechsel)" = 0 ]); echo $?) "gesund lang: auch Watchdog-Zaehler 0"
setze_env tvs_env=1 aktiv=A gut_A=1 probe=B probe_rest=2 zaehler=1
SLOT=B lauf wache kein_bereit > "$W/aus" 2>&1
pruefe $( ([ -z "$(envw wache)" ] && grep -q '"probestart":1' "$W/aus"); echo $?) "im Probestart zaehlt der Watchdog nicht (GRUB zaehlt die Versuche)"
SLOT=B lauf gesund kurz > "$W/aus" 2>&1
pruefe $( ([ "$(envw zaehler)" = 1 ] && [ "$(envw probe)" = B ]); echo $?) "im Probestart aendert gesund nichts"

echo "# -- 11. Beschaedigte Bootsteuerung"
neu_umgebung; setze_env tvs_env=1 aktiv=B gut_A=1 gut_B=1 min_folge=801 zaehler=1
printf 'GARBAGE' | dd of="$W/u/steuer/boot/grub/grubenv" bs=1 seek=3 conv=notrunc 2>/dev/null
sed -i 's/tvs.slot=A/tvs.slot=B/; s/tvs.steuer=haupt/tvs.steuer=sicherung/' "$W/u/cmdline"
SLOT=B lauf boot > "$W/aus" 2>&1
pruefe $( (grep -q '"ereignis":"steuerung_repariert","quelle":"sicherung"' "$W/aus"); echo $?) "Hauptdatei beschaedigt: aus der Sicherung gelesen und gemeldet"
pruefe $( (groesse_ok && beide_gleich && [ "$(envw aktiv)" = B ] && [ "$(envw min_folge)" = 801 ]); echo $?) "Hauptdatei aus der Sicherung wiederhergestellt, Werte erhalten"
neu_umgebung
printf 'kaputt' > "$W/u/steuer/boot/grub/grubenv"; head -c 1024 /dev/urandom > "$W/u/steuer/boot/grub/grubenv.b"
sed -i 's/tvs.steuer=haupt/tvs.steuer=keine/' "$W/u/cmdline"
lauf boot > "$W/aus" 2>&1
pruefe $( (grep -q '"ereignis":"steuerung_repariert","quelle":"keine"' "$W/aus"); echo $?) "beide Dateien beschaedigt: gemeldet"
pruefe $( (groesse_ok && beide_gleich && [ "$(envw aktiv)" = A ] && [ "$(envw gut_A)" = 1 ]); echo $?) "beide neu geschrieben fuer das laufende System A"
neu_umgebung; setze_env tvs_env=1 aktiv=A gut_A=1
head -c 500 "$W/u/steuer/boot/grub/grubenv" > "$W/k"; mv "$W/k" "$W/u/steuer/boot/grub/grubenv"
lauf env > "$W/aus" 2>&1
pruefe $( (grep -q '^aktiv=A$' "$W/aus" && grep -q '^quelle=sicherung$' "$W/aus"); echo $?) "abgeschnittene Hauptdatei (Stromausfall beim Schreiben): Werte aus der Sicherung"
lauf gesund kurz > "$W/aus" 2>&1
pruefe $( (groesse_ok && beide_gleich); echo $?) "naechstes Schreiben stellt beide Dateien wieder her"

echo "# -- 12. Wiederherstellung (GRUB nach drei Fehlstarts)"
neu_umgebung; setze_env tvs_env=1 aktiv=A gut_A=1 zaehler=voll wache=3
sed -i 's/tvs.modus=normal/tvs.modus=wiederherstellung/; s/tvs.wache=1/tvs.wache=0/' "$W/u/cmdline"
: > "$W/u/run/bereit"
lauf boot > "$W/aus" 2>&1
sleep 2
pruefe $( (grep -q '"ereignis":"wiederherstellung"' "$W/aus"); echo $?) "Wiederherstellung wird gemeldet"
pruefe $( ([ "$(envw zaehler)" = 0 ] && [ "$(envw wache)" = 0 ]); echo $?) "bereite Wiederherstellung setzt die Zaehler zurueck (naechster manueller Start versucht wieder normal)"

echo "# -- 13. Bootsteuerung fuer U-Boot (update=ab-uboot, qemu-aarch64): rohe Partition, Kopien mit SHA-256"
ROH=$W/u/steuer/steuerung.roh
# Kopie so, wie U-Boot sie schreibt (tvsmart.env): env export -t (sortiert, je Zeile \n, Nullbyte durch # ersetzt),
# Rest mit # gefuellt, Byte 0x37f Zeilenende; danach pruef=SHA-256 in 0x380-0x3ff.
ub_block() {  # ub_block DATEI ZEILEN...
	z=$1; shift
	for l in "$@"; do echo "$l"; done | sort > "$W/ub"
	n=$(wc -c < "$W/ub")
	{ cat "$W/ub"; head -c $((895 - n)) /dev/zero | tr '\000' '#'; printf '\n'; } > "$z"
	printf 'pruef=%s\n' "$(sha256sum "$z" | cut -c1-64)" > "$W/ubp"
	m=$(wc -c < "$W/ubp")
	{ cat "$W/ubp"; head -c $((127 - m)) /dev/zero | tr '\000' '#'; printf '\n'; } >> "$z"
}
ub_setze() { ub_block "$W/blk" "$@"; dd if="$W/blk" of="$ROH" bs=512 seek=0 conv=notrunc 2>/dev/null; dd if="$W/blk" of="$ROH" bs=512 seek=64 conv=notrunc 2>/dev/null; }
ub_kopie() { dd if="$ROH" bs=512 skip="$1" count=2 2>/dev/null; }
ubw() { ub_kopie "${2:-0}" | head -c 896 | grep -v '^#' | grep "^$1=" | head -n 1 | cut -d= -f2; }
ub_gueltig() { ub_kopie "$1" > "$W/k"; s=$(tail -c 128 "$W/k" | sed -n 's/^pruef=\([0-9a-f]\{64\}\).*/\1/p'); [ "$s" = "$(head -c 896 "$W/k" | sha256sum | cut -c1-64)" ]; }
ub_umgebung() {
	neu_umgebung
	rm -rf "$W/u/steuer"; mkdir -p "$W/u/steuer"
	head -c $MB /dev/zero > "$ROH"
	ub_setze tvs_env=1 aktiv=A gut_A=1
	printf 'speicher.daten=%s\nupdate.bereit_s=1\nupdate=ab-uboot\n' "$W/u/daten" > "$W/u/profil"
	printf 'version=0.8.0\nfolge=800\ngeraet=tvsmart-qemu-aarch64\n' > "$W/u/bau"
}
ub_umgebung
# Erzeugt ein Paket wie paket(), aber fuer qemu-aarch64
paket_a() {
	head -c $(($2 * MB)) /dev/urandom > "$W/nutz"
	printf 'format=TVS-UPDATE-2\ngeraet=tvsmart-qemu-aarch64\nversion=%s\nfolge=%s\nziel=system\nbytes=%s\nsha256=%s\nschluessel=%s\n' \
		"$3" "${4:-801}" $(($2 * MB)) "$(sha256sum "$W/nutz" | cut -d' ' -f1)" "$(kennung "$W/gut.key")" > "$W/manifest"
	openssl pkeyutl -sign -inkey "$W/gut.key" -rawin -in "$W/manifest" -out "$W/sig"
	{ cat "$W/manifest"; printf 'signatur=%s\n' "$(od -An -tx1 "$W/sig" | tr -d ' \n')"; } > "$W/kopf"
	head -c $MB /dev/zero > "$1"; dd if="$W/kopf" of="$1" conv=notrunc 2>/dev/null; cat "$W/nutz" >> "$1"
}
lauf env > "$W/aus" 2>&1
pruefe $( (grep -q '^aktiv=A$' "$W/aus" && grep -q '^quelle=haupt$' "$W/aus"); echo $?) "von U-Boot geschriebene Kopie (sortiert, mit Pruefsumme) wird gelesen"
paket_a "$W/medium" 2 0.8.0-a1
lauf installiere > "$W/aus" 2>&1
[ "$(status phase)" = fertig ] || sed 's/^/# /' "$W/aus"
pruefe $( ([ "$(status phase)" = fertig ] && cmp -s "$W/nutz" "$W/u/sys/system-B" -n $((2 * MB))); echo $?) "gueltiges Paket fuer qemu-aarch64 in B geschrieben"
pruefe $( (ub_gueltig 0 && ub_gueltig 64 && [ "$(ubw probe)" = B ] && [ "$(ubw probe_rest)" = 3 ] && [ "$(ubw probe 64)" = B ]); echo $?) "Probestart in Haupt- und Sicherungskopie, beide mit gueltiger Pruefsumme"
pruefe $( ([ "$(ub_kopie 0 | sha256sum)" = "$(ub_kopie 64 | sha256sum)" ] && [ "$(ubw gut_B)" = "" ]); echo $?) "beide Kopien gleich, B vor der Bestaetigung nicht gut"
paket "$W/medium" 1 0.8.0-x1
ub_umgebung; lauf installiere > "$W/aus" 2>&1
pruefe $( ([ "$(status grund)" = update_geraet ] && b_leer); echo $?) "Paket fuer qemu-x86_64 auf qemu-aarch64 abgewiesen, nichts geschrieben"
ub_umgebung; ub_setze tvs_env=1 aktiv=A gut_A=1 probe=B probe_rest=2
sed -i 's/tvs.slot=A/tvs.slot=B/' "$W/u/cmdline"
SLOT=B lauf bestaetige > "$W/aus" 2>&1
pruefe $( ([ "$(ubw aktiv)" = B ] && [ "$(ubw gut_B)" = 1 ] && [ "$(ubw min_folge)" = 800 ] && [ "$(ubw probe)" = "" ] && ub_gueltig 0 && ub_gueltig 64); echo $?) "Bestaetigen schreibt aktiv=B, gut_B, Mindestfolge in beide Kopien"
# Beschaedigungen
ub_umgebung; ub_setze tvs_env=1 aktiv=B gut_A=1 gut_B=1 min_folge=801
printf 'X' | dd of="$ROH" bs=1 seek=20 conv=notrunc 2>/dev/null
sed -i 's/tvs.slot=A/tvs.slot=B/; s/tvs.steuer=haupt/tvs.steuer=sicherung/' "$W/u/cmdline"
SLOT=B lauf boot > "$W/aus" 2>&1
pruefe $( (grep -q '"ereignis":"steuerung_repariert","quelle":"sicherung"' "$W/aus"); echo $?) "ein Byte der Hauptkopie veraendert: Pruefsumme falsch, Sicherung gelesen"
pruefe $( (ub_gueltig 0 && [ "$(ubw aktiv)" = B ] && [ "$(ubw min_folge)" = 801 ]); echo $?) "Hauptkopie aus der Sicherung wiederhergestellt"
ub_umgebung; ub_setze tvs_env=1 aktiv=A gut_A=1 zaehler=2
ub_block "$W/neu" tvs_env=1 aktiv=B gut_A=1 gut_B=1 zaehler=0
dd if="$W/neu" of="$ROH" bs=512 count=1 conv=notrunc 2>/dev/null
lauf env > "$W/aus" 2>&1
pruefe $( (grep -q '^quelle=sicherung$' "$W/aus" && grep -q '^aktiv=A$' "$W/aus"); echo $?) "halb geschriebene Hauptkopie (Stromausfall nach dem ersten Sektor): verworfen, Sicherung gilt"
ub_umgebung; head -c 1024 /dev/urandom | dd of="$ROH" bs=512 seek=0 conv=notrunc 2>/dev/null; head -c 1024 /dev/urandom | dd of="$ROH" bs=512 seek=64 conv=notrunc 2>/dev/null
sed -i 's/tvs.steuer=haupt/tvs.steuer=keine/' "$W/u/cmdline"
lauf boot > "$W/aus" 2>&1
pruefe $( (grep -q '"quelle":"keine"' "$W/aus" && ub_gueltig 0 && ub_gueltig 64 && [ "$(ubw aktiv)" = A ] && [ "$(ubw gut_A)" = 1 ]); echo $?) "beide Kopien unbrauchbar: neu fuer das laufende System A"
ub_umgebung; ub_setze tvs_env=0 aktiv=B gut_B=1
lauf env > "$W/aus" 2>&1
pruefe $( (grep -q '^quelle=keine$' "$W/aus"); echo $?) "Pruefsumme stimmt, aber ohne tvs_env=1: nicht gueltig"
if [ -n "${TVS_POSTIMAGE_AARCH64:-}" ]; then
	mkdir -p "$W/bin"
	BINARIES_DIR=$W/bin SOURCE_DATE_EPOCH=1795564800 sh "$TVS_POSTIMAGE_AARCH64" > /dev/null 2>&1
	ub_umgebung; cp "$W/bin/steuerung.roh" "$ROH"
	lauf env > "$W/aus" 2>&1
	pruefe $( (grep -q '^quelle=haupt$' "$W/aus" && grep -q '^gut_A=1$' "$W/aus" && ub_gueltig 64); echo $?) "Steuerpartition aus dem Bau (post-image.sh) ist gueltig, mit Sicherung"
fi

echo "1..$nr"
echo "# $nr Pruefungen, $fehler fehlgeschlagen"
rm -rf "$W"
[ "$fehler" = 0 ]
