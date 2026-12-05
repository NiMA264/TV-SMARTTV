# Android TV 14: Erststartabweichung

Stand 2026-11-24. Werkzeug: `werkzeuge/android-erststart.mjs`. Je Lauf wird ein eigener Emulator
(emulator-5580) frisch gestartet, nach `sys.boot_completed` optional gewartet und dann die vollständige
Abnahme ausgeführt. Beendet wurde nur dieser Emulator über `adb -s emulator-5580 emu kill`.
Systemlast im selben Ordner (`system.jsonl`). Die fremde Dauerlast lief während aller Läufe weiter
und wurde nicht angetastet.

## Ausgangsfehler (aufbewahrt)

`docs/nachweise/0.7.0/android-api34-lauf1-fehlgeschlagen`, 2026-11-23: 115 PASS / 3 FAIL. Nach dem
ersten App-Start lieferte uiautomator 40 s lang keinen Baum; die drei Startbildschirm-Prüfungen
schlugen fehl. Der zweite Lauf auf demselben Emulator: 118/118.

## Serie

| Serie | Lauf | Boot bis boot_completed | Wartezeit | Fokus nach erstem Start | Systemlaufzeit | CPU-Mittel (ganzer PC) | Ergebnis |
|---|---|---|---|---|---|---|---|
| 34-warten0 | 1 | 116 s | 0 s | 6,7 s | 196 s | 53,8 % | 118/0 |
| 34-warten0 | 2 | 39 s | 0 s | 6,4 s | 85 s | 44,1 % | 118/0 |
| 34-warten0 | 3 | 263 s | 0 s | 21,3 s | 443 s | 32,8 % | 118/0 |
| 34-warten180 | 1 | 41 s | 180 s | 5,4 s | 257 s | 42,1 % | 118/0 |
| 34-warten180 | 2 | 38 s | 180 s | 6,1 s | 252 s | 40,5 % | 118/0 |

`am start` meldet in allen Läufen „Activity not started … brought to the front“. Das ist erwartet: die
App läuft nach der Installation bereits im Vordergrund (Prüfung „App läuft nach der Installation im
Vordergrund“).

## Bewertung

- Die Abweichung trat in 5 von 5 neuen Läufen **nicht** auf, auch nicht ohne Wartezeit nach dem Boot.
- Lauf 3 zeigt, dass der frische Emulator gelegentlich deutlich langsamer ist (Boot 263 s, Fokus erst
  nach 21 s). Die Zeit bis zum Fokus schwankt also um den Faktor 3–4. Ein noch langsamerer Fall kann
  die Wartegrenze der Abnahme überschreiten; das passt zum Ausgangsfehler, ist aber **nicht bewiesen**,
  weil damals das Diagnoseprotokoll (uiautomator-Aufrufe, Fensterfokus, loadavg) noch fehlte.
- Die Wartegrenze wurde nicht verändert. Das Diagnoseprotokoll bleibt in der Abnahme und wird beim
  nächsten Auftreten automatisch geschrieben.
- Einstufung: offene Abweichung, wahrscheinlich Zeitverhalten des Emulators beim ersten
  uiautomator-Zugriff, Ursache unbewiesen.

## Verbesserte uiautomator-Diagnose (2026-11-24)

`werkzeuge/emulator-abnahme.mjs` mit `werkzeuge/uiautomator-diagnose.mjs`:

- Jeder `uiautomator dump` wird mit Zeit, Dauer, Exitcode und Meldung eingeordnet: `baum`,
  `kein-wurzelknoten` („null root node“), `nie-ruhig` („could not get idle state“), `abbruch`,
  `keine-datei`, `unbekannt`. Am Laufende steht eine Statistik.
- Liefert eine Abfrage auch nach allen Wiederholungen keinen Baum, wird das Ergebnis ausdrücklich als
  `keinErgebnis` markiert. `erwarte` wertet eine Prüfung dann **immer als nicht bestanden** und
  schreibt „KEIN ERGEBNIS von uiautomator (nicht bestanden)“ mit allen Versuchen ins Protokoll. Das
  gilt auch für eine Bedingung, die auf leeren Daten zufällig wahr wäre. Fehlende Ergebnisse können so
  nicht als bestanden durchgehen.
- Die Erststartzeile nennt zusätzlich die Zahl der Abfragen ohne Baum.
- Wartegrenzen und Wiederholungszahlen sind unverändert.

Probelauf `34-diagnose-probe` (frischer Emulator, ohne Wartezeit): 118/118, Fokus nach 10,7 s,
73 uiautomator-Aufrufe, davon **1 ohne Baum, Art `kein-wurzelknoten`**. Eine wiederholte Abfrage
lieferte danach den Baum. Das zeigt, dass uiautomator auf dem frischen Emulator gelegentlich keinen
Wurzelknoten liefert. Das passt zum Ausgangsfehler (40 s ohne Baum). Ob damals dieselbe Art vorlag, ist
nicht belegt, weil die Meldungen damals nicht aufgezeichnet wurden. Die Abweichung bleibt offen und
nicht reproduziert.

Prozesse: Gestartet und beendet wurde nur der eigene Emulator `emulator-5580`. Die Serie verweigert den
Start, wenn diese Seriennummer schon läuft, beendet über `adb -s emulator-5580 emu kill` und wartet auf
das Ende des eigenen Kindprozesses. Nach dem Lauf war kein Emulatorprozess mehr aktiv.