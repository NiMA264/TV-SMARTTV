# Auswertung 0.8.0 Phase 4: ARM64-Startkette, Stillstand, Watchdog (2026-11-26)

Alle Läufe im Emulator (QEMU, TCG, ohne KVM) auf dem Prüfrechner. **Kein echtes Gerät, kein Flashen.** Fehlgeschlagene und abgebrochene Läufe sind mit ihren Protokollen erhalten.

## Läufe dieser Phase

| Lauf | Abbild | Ergebnis | Bewertung |
|---|---|---|---|
| `rauch-aarch64-p4-01` | ARM64 erster U-Boot-Stand | OK | Signatur `sha256,rsa3072:tvs-start+ OK`, Watchdog aktiv |
| `arm64-abnahme-p4-01` | ARM64 | abgebrochen | eigener Fehler: `mkimage` fand `dtc` nicht (PATH in `update-paket.sh`); Konsole als `konsole-abgebrochen.txt` erhalten |
| `arm64-abnahme-p4-02` | ARM64 `bc0a7893…` | 82 PASS, 6 FAIL | alle 6 FAIL sind fehlerhafte **Prüfbedingungen** (siehe unten), nicht Fehler des Systems; U-Boot lehnte in allen vier V-Fällen korrekt ab |
| `rauch-x86-p4-01` | x86 | OK | |
| `haenger-p4-01` | x86 | H1 nicht gestartet | eigener Fehler: Komma in kombinierten Testeingriffen trennt den fw_cfg-Parameter von QEMU; behoben (`,` → `,,`) |
| `haenger-p4-02` | x86 | 7 PASS, 1 FAIL | H1 = Hypothese nicht bestätigt (siehe Stillstand) |
| `abnahme-p4-01` | x86 `f5a1f06d…` | **142 PASS, 1 FAIL**, 3885 s | FAIL H1: Watchdog löste fälschlich „eingefroren“ aus und setzte das System zurück. **Echter Fehler in `tvs-wache`**, gefunden und behoben (siehe unten) |
| `abnahme-p4-02` | x86 `19c15b19…` (mit Korrektur) | 20 PASS, 1 FAIL, 1287 s | nur Teile `wache` und `haenger` wiederholt; W1–W4 bestanden; FAIL H1 = Hypothese erneut nicht bestätigt |
| `arm64-abnahme-p4-03` | ARM64 `e9e67b16…` (mit Korrektur) | **88 PASS, 0 FAIL**, 2394 s | abschließender ARM64-Lauf mit korrigierten Prüfbedingungen |
| `abnahme-p4-03` | x86 `19c15b19…` (letztes Abbild, vollständig, mit Speicherwächter) | **142 PASS, 1 FAIL**, Hypothese H1 1 bestätigt, 3783 s | FAIL W4 = Wettlauf in der Prüfbedingung, kein Produktfehler (siehe unten). Das serielle Protokoll ist identisch mit dem bestandenen W4 in `abnahme-p4-02`. |
| `abnahme-p4-04` | x86 `19c15b19…`, nur Teil `wache`, W4-Bedingung korrigiert | **13 PASS, 0 FAIL**, 1096 s | |
| `arm64-abnahme-p4-04` | ARM64 `e9e67b16…`, nur Teil `wache`, gleiche Korrektur | **13 PASS, 0 FAIL**, 1100 s | belegt, dass die geänderte Bedingung auch für U-Boot gilt |

Die übrigen Teile von `abnahme-p4-01` (Start, Einstellungen, Medien, Update, Fehler, Sicherheit, Last, 10 min Dauer) liefen auf `f5a1f06d…`. Zwischen `f5a1f06d…` und `19c15b19…` unterscheidet sich nur `tvs-wache` (eine Zeile Logik); Kernel (`bzImage` `0dea71c3…`) und Oberfläche sind gleich. Deshalb wurden nur die Teile wiederholt, die den Watchdog betreffen.

## Befund Watchdog: falsche Auslösung bei langsamem Start (behoben)

`abnahme-p4-01`, Teil H1 (synchrones Öffnen unter zwei Lastfäden):

- Die Oberfläche wurde erst 18,5 s nach Kernelstart bereit (sonst etwa 6 s). Vorher meldete der Kernel eine Pause des Wirts von 11 s („Long readout interval“).
- `tvs-wache` brach im selben Augenblick ab, in dem es die Bereitmarke sah: Der erste Befund steht direkt nach `TVS:bereit`. Danach folgten „ausloesung eingefroren seit 12,9 s“ und 20 s später das Rücksetzen durch die Hardware, mitten im vierten Öffnen. Das Prüfwerkzeug wartete vergeblich auf `medien_oeffnen`.
- Der Stillstandswächter der Oberfläche sah in dieser Zeit höchstens 1164 ms Stillstand. Die Oberfläche lief also.

Ursache: Die Pulsfrist (`puls_max_s` = 10 s) wurde ab dem Start des Dienstes gerechnet, nicht ab der Bereitschaft. Bis zum ersten Puls der Hauptschleife steht der Puls naturgemäß. Dauerte der Start länger als 10 s, löste die erste Prüfung nach der Bereitmarke sofort aus. Bisher fiel das nicht auf, weil der Start im Emulator sonst nach etwa 6 s fertig war.

Korrektur (`os/oberflaeche/dienste/wache.c`): Mit der ersten Bereitmarke beginnt die Pulsfrist neu. Vorher gilt unverändert die Startfrist `start_s` = 60 s. **Keine Grenze wurde verändert**; eine Oberfläche, die nach der Bereitschaft keinen Puls liefert, löst weiterhin nach 10 s aus.

Einheitstests (`wache_test.sh`), zwei neue Fälle:

- „langsamer Start, erster Puls kurz nach der Bereitmarke: keine Auslösung“. Vor der Korrektur **fehlgeschlagen** (Fehler reproduziert), danach bestanden.
- „Bereitmarke ohne jeden Puls: Auslösung eingefroren“. Bestanden vor und nach der Korrektur, belegt also, dass die Erkennung erhalten bleibt.

Im Emulator bestanden danach W1–W4 (`abnahme-p4-02`). Der langsame Start selbst lässt sich dort nicht gezielt erzeugen, weil er von Pausen des Wirts abhängt. Im laufenden System ist die Korrektur deshalb nur mittelbar belegt, im Einheitstest direkt.

## Stillstand während der Medienwiedergabe

Ausgangslage: In `abnahme-03` (Phase 3) stand die Oberfläche einmal 10,1 s während eines Films unter hoher Rechnerlast. Der Stillstand begann mit OK auf einem Film, also beim damals synchronen Öffnen.

Neu in dieser Phase:

- Stillstandswächter `tvs-waechter` (5 Proben je Sekunde, Meldung ab 1000 ms): Ort in der Hauptschleife, Tätigkeit, Zustand, Wartestelle und Systemaufruf des Hauptfadens, CPU-Zeit je Faden, CPU-Zeit des Systems (Nutzer, System, Leerlauf, E/A-Warten, Steal), blockierte Prozesse, Last, Druckwerte (PSI), Zustand der Wiedergabe (Pakete, Tonvorrat, Uhr, Versatz Ton/Bild). `waechter_luecke_ms` zeigt, wenn der Gast selbst keine Rechenzeit bekam.
- Öffnen eines Mediums in einem eigenen Faden (`tvs-oeffnen`) mit Zeiten je Schritt (Datei, Stromdaten, Dekoder).
- Glasstufenwechsel während der Wiedergabe ohne Neuaufbau der Ansicht.

Gezielte Versuche (Teil `haenger`, je ein frischer Start):

| Versuch | Hypothese | Ergebnis (`haenger-p4-02`, `abnahme-p4-02`) |
|---|---|---|
| H1 synchrones Öffnen (alter Weg) unter zwei Lastfäden | Das synchrone Öffnen blockiert die Hauptschleife ≥ 1 s | **nicht bestätigt.** Öffnen 398/134/113/91 ms bzw. 337/121/111/92 ms. Einzelne Stillstände von 1,2–1,3 s lagen in `ort=eingabe`, nicht im Öffnen; Hauptfaden dabei rechenbereit (R), Gast-CPU voll belegt (`leerlauf` 0, PSI CPU ≈ 49 %), Kernel meldet Pausen des Wirts von 1–4 s |
| H2 Öffnen im eigenen Faden, gleiche Last | kein Stillstand beim Öffnen | bestätigt: 0 ms Stillstand, Film startet |
| H3 Schreiblast mit fsync (16 MiB je Durchgang) | E/A blockiert die Hauptschleife | nicht bestätigt: kein Stillstand ≥ 1 s |
| H4 Glasstufe während der Wiedergabe | Film läuft weiter, kein Neuaufbau | bestätigt: Stufe 3→2 bzw. 2→1, ein Start-Ereignis, Position läuft weiter |

H1 bleibt als FAIL stehen. Die Prüfung verlangt den Nachweis der Hypothese, und der gelang nicht. Umgedeutet wird das nicht.

Einordnung:

- Die gemessenen Stillstände von gut einer Sekunde entstehen, wenn der Gast insgesamt keine Rechenzeit bekommt. Der Hauptfaden ist dabei rechenbereit, wartet also nicht auf eine Sperre oder E/A.
- Eine Blockierstelle in der Oberfläche oder im Spieler ist nicht nachgewiesen.
- Das synchrone Öffnen dauerte unter Last bis 0,5 s, unter TCG mit Wirtspausen auch mehr. Es ist durch den Faden ersetzt, weil es die Hauptschleife grundsätzlich anhält.

**Verbleibende Unsicherheit:** Die Ursache der 10,1 s aus `abnahme-03` ist **nicht bewiesen**. Am wahrscheinlichsten ist eine lange Pause des Wirts während des synchronen Öffnens. Belegt ist das nicht, weil der damalige Lauf ohne Stillstandswächter lief. Tritt so ein Stillstand wieder auf, hält der Wächter Ort, Wartestelle und Systemzustand fest.

Empfehlung für Hardware: Die Oberfläche auf eine feste, höhere Priorität setzen und die Lastfäden der Wiedergabe niedriger. Auf TCG ist das nicht aussagekräftig und wurde deshalb nicht umgesetzt.

**Zeitgrenzen:** keine pauschal verändert. Die Meldeschwelle des Wächters (1000 ms) ist neu und keine Lockerung.

## Nachtrag Phase 4 Abschluss: Einordnung von H1

| Lauf | Was geschah | Einordnung |
|---|---|---|
| `haenger-p4-02` H1 | Öffnen 398/134/113/91 ms, kein Stillstand im Öffnen | **fehlgeschlagene Hypothesenbestätigung**. Der Erklärungsversuch ist widerlegt; kein Produktfehler. |
| `abnahme-p4-01` H1 | Watchdog setzte das System zurück, Werkzeug wartete vergeblich | **tatsächlicher Produktausfall**, ausgelöst durch den Pulsfehler in `tvs-wache` bei langsamem Start. Behoben. |
| `abnahme-p4-02` H1 | wie `haenger-p4-02` | fehlgeschlagene Hypothesenbestätigung |
| alle | Pausen des Wirts von 1–11 s (Kernel „Long readout interval“) | **Umgebungseinfluss**. Er macht den langsamen Start erst möglich und begünstigt kurze Stillstände um 1,2 s. |

**Werkzeug geändert** (`werkzeuge/os-abnahme-08.mjs`, `werkzeuge/os-abnahme.mjs`): H1 bewertet jetzt getrennt.

- `pruefe`: Produktverhalten auf dem Vergleichsweg. Jeder Film startet, keine Watchdog-Auslösung, kein Neustart, kein Absturz.
- `hypothese`: das Ergebnis des Erklärungsversuchs. Es zählt weder als PASS noch als FAIL und steht getrennt im Protokoll (`hypothesen`).

Keine Grenze wurde verändert. Bis `abnahme-p4-02` war die Hypothese selbst als FAIL gezählt; diese Läufe bleiben unverändert stehen.

### H1 in der endgültigen Abnahme `abnahme-p4-03`

- **Produktprüfung PASS:** Alle Filme starteten. Keine Watchdog-Auslösung, kein Neustart, kein Absturz.
- **Hypothese erstmals bestätigt:** Beim ersten, kalten Öffnen dauerte `medien_oeffnen` 860 ms, davon 580 ms CPU, 315 ms Datei und 279 ms Formatprobe. Die Hauptschleife stand dabei 1771 ms mit `taetigkeit` = `medien_oeffnen:synchron`.
  - Hauptfaden rechenbereit, 1020 ms CPU im Stillstand.
  - Gast ohne Leerlauf; Lücke des Wächters 555 ms; PSI CPU 48 %.
  - Die drei warmen Öffnungen danach dauerten 111–136 ms.

Bilanz über drei Läufe: Unter künstlicher Last und Rechenzeitmangel blockiert das synchrone Öffnen die Hauptschleife **gelegentlich** 1–2 s, nicht 10 s. Der Produktweg (H2, eigener Faden) zeigte in allen Läufen 0 ms Stillstand beim Öffnen. Für die 10 s aus `abnahme-03` erklärt H1 die Dauer nicht. Dort gilt die Hypothese der Watchdog-Fehlauslösung (unten).

### W4 in `abnahme-p4-03`: Wettlauf im Prüfverfahren

- GRUB schreibt nach `kein_system` noch die Zusammenfassungszeile desselben Durchgangs (`grub.cfg`, Zeile 86).
- Die Prüfung zählte solche Zeilen, sobald `kein_system` sichtbar war. In `abnahme-p4-02` stand die Zeile schon da (1 vor, 1 nach → PASS). In `abnahme-p4-03` kam sie Millisekunden später (0 vor, 1 nach → FAIL).
- Es gab keinen neuen Start und keinen höheren Zähler; die Protokolle beider Läufe sind gleich.
- **Einordnung: Abweichung durch das Prüfverfahren.** Gezählt werden jetzt die `kernel_fehlt`-Meldungen je Durchgang. Sie stehen vor `kein_system`, also ohne Wettlauf. Zusätzlich wird geprüft, dass Linux nicht startet; GRUB erlaubt dabei höchstens einen Versuch, U-Boot drei.
- Nachweis: `abnahme-p4-04` und `arm64-abnahme-p4-04`, je 13/0. Keine Zeitgrenze geändert.

## Nachtrag: Auswertung der vorhandenen Stillstandsdaten

Ausgewertet wurden alle seriellen Protokolle der Phase-4-Läufe (`E:\DevTools\tvsmart-arbeit\p4b-stillstand.mjs`, Ausgabe `p4b-stillstand.txt`). Neue Läufe dafür gab es nicht.

Stand der Auswertung: bevor `abnahme-p4-03` fertig war. Dessen drei Stillstände in H1 (1215, 1521 und 1771 ms, alle Hauptfaden R, kein E/A-Warten) sind im Abschnitt oben beschrieben und ändern das Bild nicht.

| Größe | Wert |
|---|---|
| Stillstände der Hauptschleife ≥ 1 s | 9 in 10 Läufen; keiner ≥ 5 s |
| Dauer | 1157–1673 ms, Median 1281 ms |
| Ort | 5× `eingabe` (Warten auf Tasten, `poll`), 4× `takt` |
| Tätigkeit | 8× keine, 1× Ansichtsaufbau „Medien“ |
| Hauptfaden | 7× rechenbereit (R, keine Wartestelle), 2× schlafend in `do_sys_poll` |
| CPU des Hauptfadens im Stillstand | 1270 von 12141 ms (10,5 %) |
| Gast-CPU im Stillstand (2 vCPU) | 7,7 % gerechnet; E/A-Warten 40 ms gesamt; blockierte Prozesse 0 |
| Lücken des Wächters selbst | 5077 ms von 12141 ms. Der Wächterfaden bekam dann ebenfalls keine Rechenzeit. |
| PSI CPU (avg10) | Median 15 %, max. 49 % (nur unter künstlicher Last H1) |
| PSI E/A | Median 0,5 %, max. 3,8 % |
| Wiedergabe im Stillstand | 4×; Sperre frei, Tonvorrat ≥ 1056 ms, Abstand Ton/Bild ≤ 249 ms, 0–40 Bildpakete in der Warteschlange |
| Kernel „Long readout interval“ | 53 Meldungen, max. 11,1 s |

Auswertung:

- Kein einziger Stillstand zeigt eine Sperre, E/A-Warten oder eine volle Warteschlange.
- Rechenbereite Fäden ohne Rechenzeit bei leerem System bedeuten, dass der Gast insgesamt vom Wirt angehalten wurde.
- Die Wiedergabe hatte in jedem Fall genug Ton- und Bildvorrat, um weiterzulaufen. Ton und Bild blieben im Takt.

### Neue, prüfbare Hypothese zum 10-s-Ereignis aus `abnahme-03`

Neu gelesen in den Protokollen von `abnahme-03` (Phase 3, damals ohne Befund vor der Auslösung):

1. Es gab **zwei** unerwartete Auslösungen „eingefroren“, nicht eine:
   - `g-medien`, `seit_s` 10,1
   - `h-update`, `seit_s` 11,1
2. In beiden Fällen lief die Oberfläche **ohne Lücke weiter**. Tasten wurden verarbeitet, Fokus und Latenz gemeldet, Messungen geschrieben, bis nach der Auslösung.
3. In beiden Fällen war es der erste Start eines frischen Abbilds. Die Oberfläche misst dann die Glasstufen: `miss_stufe`, 8 Bilder je Stufe, sofort gezeichnet. Diese Messung läuft nach dem ersten Bild (Bereitmarke) und vor dem ersten Durchlauf der Hauptschleife, also vor dem ersten Puls. Die Bereitmeldung kam spät (14,5 s bzw. 25,2 s nach Kernelstart).
4. `seit_s` misst in der damaligen Fassung die Zeit seit dem Start des Watchdog-Dienstes, solange noch kein Puls kam. 10,1 und 11,1 s liegen knapp über der Grenze von 10 s. Das passt dazu, dass die Auslösung bei der ersten Prüfung fiel, bei der Bereitmarke vorhanden und noch kein Puls geschrieben war.
5. Dasselbe Muster ist in `abnahme-p4-01` H1 direkt belegt. Dort stand der Befund der Fäden unmittelbar hinter der Bereitmeldung.

**Hypothese:** Das 10-s-Ereignis aus `abnahme-03` war kein Stillstand der Oberfläche. Es war eine Fehlauslösung des Watchdogs im Startfenster zwischen Bereitmarke und erstem Puls. Die frühere Deutung „Stillstand beginnend mit OK auf einen Film“ beruhte darauf, dass die Meldung des Helfers erst Sekunden nach der Auslösung im Protokoll stand.

**Status: weiterhin ungeklärt, nicht bewiesen.** Damals fehlten Zeitstempel der Auslösung und der Befund der Fäden.

**Prüfung (eine gezielte, kleine Probe, kein Wiederholungsprogramm):** Testeingriff `start-verzoegern`, der die Startmessung um 12 s verlängert.

- Erwartung mit der alten `tvs-wache`: Auslösung „eingefroren“ mit `seit_s` knapp über 10, Oberfläche läuft weiter.
- Erwartung mit der neuen: keine Auslösung, solange die Verzögerung nach der Bereitmarke unter 10 s bleibt.
- Braucht einen Neubau; deshalb erst nach der Speicherentscheidung.

**Restfenster in der heutigen Korrektur:** Die Pulsfrist beginnt jetzt mit der Bereitmarke. Dauert die Startmessung *nach* der Bereitmarke länger als 10 s, etwa bei langen Pausen des Wirts, die der Dienst nicht selbst als Lücke bemerkt, löst er weiterhin fälschlich aus. Saubere Lösung für den nächsten Bau, ohne Änderung einer Grenze:

- Als „gestartet“ gilt erst Bereitmarke **und** erster Puls.
- Bis dahin gilt die Startfrist von 60 s.
- Alternativ pulst die Startmessung selbst.

Das ist als offener Fehler geführt.

**Nebenbefund:** Der Helfer mit Zeitlimit (`helfer()` in `wache.c`) zählt 100 Schleifen zu je 100 ms. Unter Rechenzeitmangel dauert das länger als 10 s. Das ist unkritisch für die Sicherheit, aber ungenau.

## Eigene Fehler im Vorgehen

1. **Prüfbedingungen V1–V4 (ARM64-Startkette):** Ich habe den Erfolg von „ziel=B“ abhängig gemacht. U-Boot schreibt diese Zeile aber vor `bootm`, also auch dann, wenn die Signaturprüfung danach scheitert. Die Konsole zeigt, dass U-Boot in allen vier Fällen korrekt ablehnte. Behoben: Geprüft werden jetzt die Ablehnungsmeldung und ob Linux auf B startet.
2. **Prüfbedingung T (beschädigte Bootsteuerung) für U-Boot:** Ich habe das Verhalten von GRUB vorausgesetzt. U-Boot schreibt vor jedem Start beide Kopien neu und repariert sie damit selbst. Die Bedingung ist jetzt nach Bootlader getrennt.
3. **Komma in Testeingriffen:** QEMU trennt Parameter von `-fw_cfg` am Komma. H1 in `haenger-p4-01` lief deshalb ohne Last. Behoben in beiden Startskripten.
4. **`mkimage` ohne `dtc`:** Das brach `arm64-abnahme-p4-01` ab.
5. **Fehler im Testhelfer (schon vor Phase 4):** `pruefe $(ja A && B)` wertete nur A aus. Umgestellt in `update_test.sh` (43 Stellen) und `wache_test.sh` (11 Stellen); alle alten Prüfungen bestehen weiterhin streng.
6. **`tvs-update`:** `block_gueltig` überschrieb die Variablen `soll`/`ist` der Installationsprüfung. Gefunden durch Einheitstest 70 vor jeder Abnahme, behoben.
