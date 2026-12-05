# Abnahme TV-SMARTTV 0.7.0 – Legacy OS Prototype & Platform Hardening

Stand 2026-11-24, nach der Stabilisierung. Zweig `entwicklung/0.7.0`. `main` unverändert auf v0.4.0
(e11472d). Kein Tag, kein Merge, nichts gepusht, keine Installation auf echten Fernsehern.
Ergebnis: **Teilabnahme**. Version 0.8.0 wurde nicht begonnen; unten stehen nur ihre Anforderungen.

## Abnahmestatus

| Nr. | Kriterium | Ergebnis | Nachweis |
|---|---|---|---|
| 1 | Regressionen bestehen | **erfüllt**: 306 von 306, 0 übersprungen. 304 bisherige plus 2 neue Werkzeugtests, Namensliste unverändert. Die Zählung 305 vom 2026-11-23 05:28 bleibt **ungeklärt** | `docs/nachweise/0.7.0/testliste-2026-11-24.txt`, `…-24b.txt` |
| 2 | Sicherheitsprüfungen vollständig | **teilweise**: Releaseprobe, Geheimnissuche, Abbildsicherheit bestehen; Projektrechte **NICHT ABGESICHERT**, geprüfter Änderungsplan liegt vor | `docs/RECHTE-VORSCHLAG-0.7.md` |
| 3 | Android TV und webOS bestehen ihre Funktionsprüfungen | **erfüllt mit offenen Abweichungen** | siehe Plattformen |
| 4 | reproduzierbarer Abbildbau | **nicht nachgewiesen**: zweiter Vollbau im selben Pfad nicht ausgeführt | `docs/nachweise/0.7.0/os/zweiter-vollbau-plan.md` |
| 5 | Abbild startet in einer VM | **erfüllt** | `docs/nachweise/0.7.0/os/abnahme-05-repro/` |
| 6 | Bedienung über simulierte Fernbedienung | **erfüllt**: 40/40 | ebenda |
| 7 | HAL mit Emulatorprofil | **erfüllt** | `docs/HAL.md` |
| 8 | webOS-Instabilitäten behoben oder offen ausgewiesen | **offen ausgewiesen** | `docs/nachweise/0.7.0/webos-stabilitaet/AUSWERTUNG.md` |
| 9 | keine reale TV-Hardware verändert | **erfüllt** | – |

## Behobene Fehler

| Fehler | Art | Behebung |
|---|---|---|
| Datenpartition beim Neustart nicht ausgehängt | Produkt (Legacy-System) | `tvs-stopp` als erste Abschaltaktion |
| Ton stumm (ALSA-Mixer) | Produkt (Legacy-System) | Mixer beim Öffnen freigeben |
| Update-Status nur deutsch | Produkt | Texte ergänzt |
| zufällige UUID/Hash-Seed, e2fsck-Zeitstempel | Bau | feste Werte, `E2FSCK_TIME` |
| `istProbe` über Laufwerksgrenzen | Werkzeug | Pfadprüfung |
| Systembeobachter ungenau und teuer | Werkzeug | `GetSystemTimes`, 1 s |
| 0.6.0-Klon ohne webOS CLI | Prüfumgebung | Verweis nachgetragen |
| **webOS-Prüfer beendete jeden Prozess mit Simulatornamen** | Werkzeug, Prozessisolation | nur noch Prozesse mit eigenem Arbeitsordner in Pfad oder Befehlszeile (`werkzeuge/eigene-prozesse.mjs`, getestet); Protokollzeile je Lauf |
| **`netz.jsonl` wurde nie geschrieben** (Mitschnitt nach dem Trennen gelesen) | Werkzeug | Mitschnitte vor jedem Trennen sichern |
| **leere uiautomator-Antwort nicht unterscheidbar** | Werkzeug | Einordnung je Aufruf, `keinErgebnis` zählt nie als bestanden (`werkzeuge/uiautomator-diagnose.mjs`, getestet) |
| **Vergleich zweier Bauten unvollständig** (nur Dateiinhalte im Zielsystem) | Werkzeug | `vergleiche.sh`: alle Abbilder, Inhalt und Metadaten aller Einträge, Lizenzmanifeste, Exitcode |
| **ein Prüfbau hätte `dist/` überschrieben** | Werkzeug | `TVS_PRUEFBAU=1` in `bauen.sh` |
| ACL-Vorschlag: falsche Reihenfolge, pauschales `/reset /T` | Dokument | überarbeitet (Besitzer zuerst, nur zwei Dateien zurücksetzen, `/restore` als genauer Rückweg) |

## Weiterhin offene Probleme

1. **Reproduzierbarkeit**: Der zweite Vollbau im selben Pfad fehlt. Er braucht rund 11,9 GB zusätzlich
   auf ext4. Die vhdx wüchse dann auf etwa 38 GB; das liegt erheblich über dem Rahmen und braucht eine
   Freigabe (Weg A). Die Alternative wäre, `bau-2` zu archivieren und zu entfernen; das braucht eine
   Löschfreigabe (Weg B). Ein inkrementeller Bau oder der wiederholte Abbildschritt zählt nicht.
2. **webOS: verlorene Medienadresse** (1 von 13 Läufen unter Last 16 seit 2026-11-24). Der Mechanismus ist nicht
   identifiziert: In 24 mitgeschnittenen Eingaben unter Last kam der Text immer vollständig an.
   Belegter Mangel der App: Eine leere oder ungültige Eingabe wird bei OK **ohne Meldung** verworfen.
   Ohne bestätigten Mechanismus gibt es keinen Regressionstest.
3. **webOS: Latenz** p95 über 100 ms unter Last und einmal ohne künstliche Last (193 ms, Probe 3).
   Außerdem verspätetes Bild, Fenster noch 1280x720, ein Tonhänger. Die Läufe waren nicht von fremder
   Last isoliert.
4. **Android TV 14 Erststart**: nicht reproduzierbare Abweichung (6 neue Läufe, alle 118/118). Neu
   belegt: uiautomator liefert auf frischem Emulator gelegentlich „kein Wurzelknoten“.
5. **Testzählung 304/305** vom Vortag ungeklärt.
6. **Projektrechte** nicht abgesichert, adb-Kennung nicht getrennt.
7. **Prozessisolation, Restpunkte**:
   - Die eingefrorenen Prüfskripte der Stände 0.5.0 und 0.6.0 (Klone) beenden noch nach Namen. Sie
     verweigern zwar den Start, wenn ein gleichnamiger Simulator läuft, würden aber einen Simulator
     treffen, der erst während des Laufs startet.
   - `os-abnahme.mjs` beendet im Notfall nur das eigene `wsl.exe`; ein darin hängendes QEMU würde
     nicht gezielt erkannt.
8. **Liegengebliebener Arbeitsordner** `.toolchain/webos/abnahme-BfPKA8` (714 MB) aus dem hängenden
   Lauf `0.7.0-sim6.0-last16-c/lauf-05` vom 2026-11-23. Er wird erst nach Freigabe entfernt.
9. **Vorfall**: Einmal habe ich pauschal die in den letzten 30 s gestarteten PowerShell-Prozesse
   beendet; ein fremder Prozess kann betroffen gewesen sein. Seitdem werden nur eigene, eindeutig
   zugeordnete Prozesse beendet.
10. Nicht umgesetzt im eigenen System: TV-SoC-Portierung, Video-Hardwaredekodierung, A/B-Updates mit
    Signaturprüfung.

## Plattformen

| Plattform | Ergebnis | Status |
|---|---|---|
| Android TV 6 (API 23) | 118/118 | bestanden |
| Android TV 14 (API 34) | 118/118 in 6 neuen Läufen auf frischem Emulator; Ausgangsfehler 115/3 aufgehoben | offene, nicht reproduzierbare Abweichung |
| webOS 6.0 | 78/78; unter Last 16 zuletzt 12 von 13 Läufen bestanden | eingeschränkt |
| webOS 26 | 78/78 | bestanden |

## Prüfsummen und QEMU-Nachweis

| Datei | Bau 1 `/opt/tvsmart/bau` | Bau 2 `/opt/tvsmart/bau-2` |
|---|---|---|
| `disk.img` | `0c4d433f8f3545b21ccac1879bdf2cecc6836e133855f757d4589c3c0c34d8cd` | `b16fb6e527b39a66ee4172a7fd0ef8a90d55f0d886b164283de806a2b7d8c7fb` (vor UUID-Festlegung) |
| `rootfs.ext2` | `23e928c6…6c51` | `55d6ce53…b5e6` |
| `bzImage` | `44a63c7d717e96fd9cd5c6ab03f4345b845252218907abe18653110a0737012d` | gleich |
| `daten.ext4` | `2562f752567df9ece87a468b90849de9c3d0cdd46bf2c8b34b9b0ef64733f33d` | gleich |
| `boot.img`, `grub.img`, `grub-eltorito.img` | `6343b7e9…`, `a1840ff8…`, `76f222fc…` | gleich |

Vollständiger Vergleich mit dem neuen `vergleiche.sh`: Metadaten aller 544 Einträge und die
Lizenzmanifeste sind gleich. Abweichend sind `disk.img`, `rootfs.ext2` und die 10 Dateien mit
eingebettetem Baupfad. Ergebnis: ABWEICHUNGEN. Das ist erwartet, weil die Pfade verschieden sind; es
ist kein Reproduzierbarkeitsnachweis.

QEMU: `dist/os/0.7.0/disk.img` (`0c4d433f…`), Abnahme 05 40/40 in 216 s; q35/TCG, GRUB 2.12 →
Linux 6.18.7 → LVGL auf DRM/KMS, bereit nach 6,8–7,4 s Gastzeit.

## Prozessisolation

| Werkzeug | startet | erkennt eigene Prozesse an | beendet |
|---|---|---|---|
| `webos-abnahme.mjs` (0.7.0) | Simulator | Pfad oder Befehlszeile im eigenen `abnahme-XXXXXX`-Ordner | nur diese, per PID; Protokoll „beendet / eigene übrig / fremde unberührt“ |
| `webos-serie.mjs` | Prüfskript, Lastarbeiter | eigene Kindprozesse und Worker-Objekte | Worker per `terminate`, Prüfskript endet selbst |
| `android-erststart.mjs` | Emulator | Seriennummer `emulator-5580/5582`, die vorher nicht laufen darf, und eigener Kindprozess | `adb -s <serial> emu kill`, wartet auf eigenen Kindprozess |
| `os-abnahme.mjs` | QEMU in WSL | QEMU-PID in WSL, deren Befehlszeile genau die eigene Seriell-Datei nennt (`eigeneQemuAusListe`, getestet); eigener `wsl.exe`-Kindprozess | QMP `quit`; Notfall nur diese PID (erneut geprüft) und das eigene Kind; Protokoll „eigener QEMU übrig keiner“ (Probe `os/prozess-probe`: bestanden) |
| `webos-serie.mjs` mit Stand 0.5.0/0.6.0 | eingefrorene Prüfskripte | – (beenden nach Namen, unverändert für Vergleichbarkeit) | startet nur noch mit `--alte-namensbeendigung` |
| `systembeobachtung.mjs` | PowerShell-Beobachter | eigener Kindprozess | nur dieses Kind |

Fremde Prozesse (u. a. `nima-desktop-longrun-acceptance`) wurden weder beendet noch pausiert.

## Speicherbelegung

| Stelle | Wert |
|---|---|
| WSL-vhdx `E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx` | 26,14 GB (Rahmen 15–25 GB, unverändert seit 2026-11-23) |
| ext4 belegt | 25,75 GB; `bau` 12,4 GB, `bau-2` eigener Anteil 11,9 GB, `dl` 0,5 GB |
| Projekt F: | `.toolchain` 23,41 GB, `docs` 0,07 GB, `dist` 0,12 GB, `sicherung` 0,16 GB |
| frei | C: 97,4 GB, E: 329,5 GB, F: 1645,6 GB |

Keine Downloads, kein neuer Bau. Der freie Platz auf F: fiel seit gestern Abend um rund 74 GB, auf C:
stieg er um rund 50 GB. Beides ist diesem Projekt nicht zuzuordnen. Details:
`docs/nachweise/0.7.0/speicher.md`.

## Sicherheitsstatus

- Projektrechte **NICHT ABGESICHERT**. Die vollständige Prüfung von 53 584 Objekten zeigt: Alle
  schädlichen Einträge sind von `F:\` geerbt. Zwei ZIP-Dateien tragen explizite Kopien, `profil-26`
  hat legitime Chromium-Sandbox-Einträge, alle Dateien gehören `Marko`, und die Junctions bleiben im
  Projekt.
- Änderungsplan mit Sicherung, Reihenfolge, Prüfliste und genauem Rückweg:
  `docs/RECHTE-VORSCHLAG-0.7.md`. **Keine Rechte geändert.**
- Befehlsdateien `werkzeuge/rechte-absichern.cmd JA` und `rechte-zurueck.cmd JA` bereitgestellt,
  nicht ausgeführt.
- adb-Kennung: Mit adb 37.0.3 ist belegt, dass keine Umgebungsvariable den Schlüssel aus
  `%USERPROFILE%\.android` umlenkt. **Verbleibendes Risiko:** Jeder Testlauf lädt den persönlichen
  Schlüssel. Begrenzt wird das durch einen eigenen Server ohne USB, ohne mDNS und nur gegen
  `emulator-NNNN`. Ganz trennen lässt es sich nur über ein eigenes Windows-Konto.
- Testschlüssel: von Git und Paket ausgeschlossen; lesbar für die Gruppe „Benutzer“, bis der
  Rechteplan ausgeführt ist. Passwort im Klartext (`test.pass`), DPAPI ist für 0.8.0 geplant.

## Git-Stand

Zweig `entwicklung/0.7.0`, lokal committet (Commit nach 0707015). `main` auf e11472d. Kein Tag,
kein Merge, kein Push. `sicherung/` und `.claude/` sind nicht im Repository.

## Einfrierstand 0.7.0

0.7.0 ist mit den oben genannten Abweichungen als **Teilabnahme eingefroren**. Die bisherigen
Plattformtests werden nicht weiter wiederholt; neue Serien nur mit konkreter neuer Hypothese.

- **Testreferenz:** 306 Regressionstests, Namensliste `docs/nachweise/0.7.0/testliste-2026-11-24b.txt`
  (Stand 666a8bc). Danach kam ein Werkzeugtest für die QEMU-Zuordnung hinzu (307). Die Abweichung
  304/305 vom 2026-11-23 bleibt dokumentiert und ungeklärt.
- **Reproduzierbarkeit:** ausdrücklich **nicht abgeschlossen**. `bau-2` bleibt erhalten.
- **webOS-Eingabefehler:** offener **Produktverdacht** (lautlos verworfene Eingabe), Umsetzung in 0.8.0 B1.
- **Sicherung:** Git-Bündel aller Zweige in `sicherung/0.7.0-abschluss/` mit SHA-256; die Nachweise
  liegen versioniert in `docs/nachweise/0.7.0/`, Abbild und Bauprotokolle zusätzlich in
  `sicherung/os-0.7.0-vor-bau3/`.

## Anforderungen an Version 0.8.0

Ausgearbeitet mit Aufgaben, Abnahmekriterien, Speicherbedarf und Risiken in `docs/PLANUNG-0.8.md`
(als Seite mit Glasdesign-Entwurf: `docs/planung-0.8-glas.html`). Kurzfassung:

1. **Reproduzierbarkeit abschließen**: Vollbau im selben Pfad nach Speicherfreigabe, vollständiger
   Vergleich mit `vergleiche.sh` und Ergebnis „VOLLSTAENDIG GLEICH“. Danach die pfadabhängigen
   Dateien beseitigen (FFmpeg ohne eingebettete configure-Zeile, alsa-lib-RPATH), damit auch
   verschiedene Pfade gleich bauen. Außerdem sparsame vhdx (`--set-sparse`) nur nach Freigabe.
2. **App: keine lautlos verworfene Eingabe**. Bei leerer oder ungültiger Adresse bleibt der Dialog offen
   und zeigt eine Meldung in allen Sprachen; dazu ein deterministischer Test über alle Plattformen.
3. **webOS-Eingabemechanismus** mit dem vorhandenen Mitschnitt weiter beobachten. Regressionstest erst,
   wenn der Mechanismus belegt ist.
4. **Isolierte Prüfumgebung**: webOS- und Emulatorläufe ohne fremde Dauerlast (eigenes Zeitfenster
   oder eigenes Konto/Rechner), damit Latenz- und Zeitabweichungen eindeutig zuordenbar sind.
5. **Prozessisolation vollständig**: zuordnende Beendigung auch für die eingefrorenen Prüfstände
   (eigener Starter statt der alten Skripte) und gezielte Erkennung eines hängenden QEMU in WSL über
   seine eigene Overlay-Datei.
6. **Projektrechte**: Plan nach Freigabe ausführen und mit der Prüfliste bestätigen; eigenes
   Windows-Konto für Testläufe, um die adb-Kennung zu trennen.
7. **Android-Erststart**: Häufigkeit von `kein-wurzelknoten` über eine längere Serie messen, bevor
   über eine Wartestrategie entschieden wird; Grenzen nur mit Messbegründung.
8. **Testzählung**: vollständige Namensliste bei jedem Abnahmelauf mitschreiben, damit Abweichungen
   wie 304/305 sofort erklärbar sind.
9. Ausstehend aus der Spur B: TV-SoC-Zielprofil (nur mit belegbarer Hardware), Hardwaredekodierung,
   A/B-Update mit Signaturprüfung.
