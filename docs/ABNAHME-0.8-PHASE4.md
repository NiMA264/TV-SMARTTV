# Technische Abnahme 0.8.0 Phase 4: ARM64-Systemreife und Release-Vorbereitung (aktualisiert 2026-11-26)

**Status: bedingte technische Entwicklungsabnahme.** Keine Releasefreigabe. Kein Merge nach `main`, kein Push, kein Tag. Kein produktiver Schlüssel, kein Flashen, keine echte Hardware verändert. Keine fremden Prozesse beendet. Keine Bau- oder Testdaten gelöscht, verschoben oder komprimiert. Der Speicherrahmen von 55 GB ist eingehalten.

Einzelnachweise:

| Thema | Dokument |
|---|---|
| Läufe, H1-Einordnung, Watchdog-Befund, Stillstandsauswertung, eigene Fehler | `docs/nachweise/0.8.0/os/AUSWERTUNG-P4.md` |
| Speichermessung, Option A und B | `docs/nachweise/0.8.0/vollbau-0.8/SPEICHERSTRATEGIE-P4.md` |
| Ablauf des Vollbaus | `docs/nachweise/0.8.0/vollbau-0.8/PLAN.md` |
| Sicherheitsgrenzen ARM64, Härtungsplan | `docs/ARM64-VERTRAUENSMODELL-0.8.md` |
| Hardwareziel Amlogic S905X/X2/X3 | `docs/HARDWARE-ZIEL-0.8.md` |
| nächste Stufe | `docs/PLANUNG-0.9.md` |

## Abnahmekriterien

| Nr. | Kriterium | Stand | Nachweis |
|---|---|---|---|
| 1 | x86-Abnahmen bestehen | **erfüllt im Emulator.** Vollständige Abnahme auf dem letzten Abbild `19c15b19…`: 142 PASS, 1 FAIL. Der FAIL W4 ist ein Wettlauf im Prüfverfahren; nach der Korrektur ergab der Teil `wache` 13/0. | `abnahme-p4-03`, `abnahme-p4-04` |
| 2 | ARM64 startet mit belegter Start- und Wiederherstellungskette | erfüllt im Emulator | `arm64-abnahme-p4-03` 88/0, `arm64-abnahme-p4-04` 13/0 |
| 3 | manipulierte oder nicht autorisierte Updates auf ARM64 vor dem Schreiben abgewiesen | erfüllt im Emulator; Partition B danach bytegleich | S, V1–V4 |
| 4 | beschädigtes ARM64-System fällt auf die gültige Partition zurück | erfüllt im Emulator | W5, V2–V4, N, O |
| 5 | Watchdog und Wiederherstellung ohne Endlosschleife | erfüllt im Emulator. **Offen:** Ein Restfenster der Watchdog-Korrektur kann im Start noch fälschlich auslösen (siehe unten). | W1–W4 beider Architekturen |
| 6 | Oberfläche, Netzwerk und Medien bleiben erhalten | erfüllt im Emulator | ARM64 A–E, x86 alle Teile |
| 7 | Hänger untersucht, Restunsicherheit dokumentiert | **10-s-Ereignis weiterhin ungeklärt**; neue prüfbare Hypothese: Fehlauslösung des Watchdogs im Startfenster | AUSWERTUNG-P4 |
| 8 | Reproduzierbarkeit durch Vollbau oder konkreten Ressourcenblocker | **offen, Ressourcenblocker belegt.** Bedarf 45,4 GB in der Spitze, Reserve 1,27 GB. | SPEICHERSTRATEGIE-P4 |
| 9 | keine Sicherungen, fremden Prozesse oder echten Fernseher verändert | eingehalten. Neu ist nur eine zusätzliche Kopie der Abbilder auf F:. | |

## Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `npm test` (Windows) | 372/372 (4 neue: Speicherrahmen, Hypothesen, H1-Trennung, Watchdog-Pulsfrist) |
| Einheitstests Bauhost (`einheit-p4-1.txt`) | 25 + 80 + 16 + 26 Syntax, alle bestanden |
| x86_64 `abnahme-p4-03`, Abbild `19c15b19…`, vollständig | 142 PASS, 1 FAIL (W4, Prüfverfahren); Hypothese H1 bestätigt |
| x86_64 `abnahme-p4-04`, nur `wache` | 13 PASS, 0 FAIL |
| ARM64 `arm64-abnahme-p4-03`, Abbild `e9e67b16…`, vollständig | 88 PASS, 0 FAIL |
| ARM64 `arm64-abnahme-p4-04`, nur `wache` | 13 PASS, 0 FAIL |
| webOS 6.0 Regression (`webos-6.0-os08p4-regression`) | 85 PASS, 0 FAIL |
| Android TV 14 Regression (`android-erststart/34-os08p4-regression`) | 118 PASS, 0 FAIL |
| Quellensperre `os/quellen.lock` | „alle Quellen gleich“ |

Frühere Läufe dieser Phase mit FAIL bleiben unverändert erhalten, siehe AUSWERTUNG-P4:

- `abnahme-p4-01`: echter Watchdog-Fehler, behoben
- `abnahme-p4-02`: H1 als widerlegte Hypothese
- `arm64-abnahme-p4-02`: falsche Prüfbedingungen

### Einordnung der Fehlschläge

| Fall | Art |
|---|---|
| `abnahme-p4-01` H1, Rücksetzen durch Watchdog | tatsächlicher Produktausfall; behoben in `tvs-wache` |
| `haenger-p4-02` / `abnahme-p4-02` H1 | fehlgeschlagene Hypothesenbestätigung, kein Produktfehler |
| `abnahme-p4-03` W4 | Abweichung durch das Prüfverfahren (Wettlauf beim Lesen der Konsole) |
| Pausen des Wirts 1–11 s | Umgebung (TCG auf dem Prüfrechner); Auslöser für die beiden oberen Fälle |

Das Werkzeug trennt jetzt Produktprüfung (`PASS`/`FAIL`) und Diagnosehypothese (`HYPO`, zählt nicht). Das Ergebnis eines widerlegten Erklärungsversuchs wird damit nicht mehr als Produktfehler gezählt.

## Abgenommene Abbilder

Gesichert unter `dist/sicherung/0.8.0-p4-cb2425b/`:

| | x86_64 | aarch64 |
|---|---|---|
| disk.img | `19c15b19…` | `e9e67b16…` |
| Kernel | bzImage `0dea71c3…` | Image `e30fc129…` (im signierten FIT) |
| rootfs | `7ace6a3f…` | `1725c9eb…` |
| Firmware | GRUB im Abbild | u-boot.bin `94c84a8c…`, Prüfschlüssel-DTB `b9a8980b…` |
| Bootsteuerung | `steuerung.ext4` `24687f34…` | `steuerung.roh` `2d3ec1f2…` |

## Offene Kriterien und Fehler

1. **Reproduzierbarer Vollbau** (Kriterium 8): nicht durchgeführt; wartet auf die Speicherentscheidung.
2. **Restfenster im Watchdog** (Kriterium 5):
   - Problem: Die Pulsfrist beginnt jetzt mit der Bereitmarke. Die Glasstufen-Messung läuft aber nach der Bereitmarke und vor dem ersten Puls. Dauert sie über 10 s, etwa bei Pausen des Wirts, löst der Watchdog weiterhin fälschlich aus.
   - Lösung ohne Grenzänderung: Gestartet gilt erst mit Bereitmarke und erstem Puls. Das braucht einen kleinen Neubau.
3. **10-s-Ereignis aus `abnahme-03`** (Kriterium 7):
   - weiterhin ungeklärt
   - Hypothese einer Fehlauslösung im Startfenster, mit gezielter Probe `start-verzoegern` (nach dem Neubau)
4. **Synchrones Öffnen** blockiert unter Last gelegentlich 1–2 s (H1 bestätigt in 1 von 3 Läufen). Es ist nicht mehr der Produktweg; das Öffnen im Faden (H2) ist in allen Läufen ohne Stillstand.
5. **Sicherheitsgrenzen ARM64** (`docs/ARM64-VERTRAUENSMODELL-0.8.md`):
   - U-Boot prüft nur den Kernel im FIT. Befehlszeile und Devicetree sind nicht signiert.
   - Der Emulator bildet keine hardwareverankerte Kette ab.
   - Rollback-Schutz nur im laufenden System über die Folgenummer, nicht in U-Boot und nicht in Hardware.
   - Bootsteuerung nur gegen Fehler gesichert.
   - Kein dm-verity; das laufende Wurzeldateisystem wird nicht geprüft.
   - Nur Testschlüssel.
   - Plan für dm-verity, gesicherte Metadaten und Anti-Rollback liegt vor; **nichts davon ist umgesetzt oder auf Hardware nachgewiesen.**
6. Unverändert aus Phase 3:
   - Stufe „räumlich“ liegt unter TCG über der Latenzgrenze.
   - Kein WLAN und kein IPv6.
   - Nur Software-Dekodierung.
   - Testmedien für ARM64 stammen aus dem x86-Bau.
   - Emulation ist kein Nachweis für Fernsehgeräte.

## Ergebnisse nach Plattform

| Plattform | Ergebnis | Grenzen |
|---|---|---|
| x86_64 (Emulator) | Abnahme bestanden; Watchdog-Fehler behoben, ein Restfenster offen | Vollbau offen |
| ARM64 (Emulator) | Abnahme 88/0 und 13/0 | Sicherheitsgrenzen oben; kein Hardwarenachweis |
| Android TV | 118/0 auf dem Emulator API 34; App-Code seit `be1ced7` unverändert | Projektschlüssel noch nicht auf DPAPI umgestellt; keine echten Geräte |
| webOS | 85/0 im Simulator 6.0; unverändert | keine echten Geräte |

## Speicherplan (Kurzfassung)

- **Gemessen:**
  - vhdx 53,73 GB von 55 GB (nach allen Läufen), Reserve 1,27 GB
  - darin freigebbar: `bau-1`/`bau-2` 23,93 GB und die Schreibschichten 11,89 GB, beide ohne Bindung durch Hardlinks
  - E: 316,8 GB frei, F: 1605,6 GB frei
  - Ein Vollbau-Nachweis braucht 45,4 GB in der Spitze.
- **Option A:** archivieren nach F:, zurücklesen und prüfen, entfernen, dann `fstrim` und die vhdx verkleinern. Das braucht Administratorrechte oder `--set-sparse` und drei Freigaben; der Rahmen bleibt 55 GB.
- **Option B:** Rahmen auf 115 GB (Spitze plus 15 GB Reserve), nichts löschen, eine Freigabe; E: behält mindestens 255 GB frei. **Empfohlen.**
- Gelöschte Dateien verkleinern die vhdx nicht von selbst. Das ist in Option A eingeplant.
- Neu: Ein Speicherwächter im Abnahmewerkzeug bricht einen Lauf vor jeder neuen Schreibschicht ab, wenn die Reserve unter 0,3 GB fiele.

## Git-Stand

- Branch `entwicklung/0.7.0`. Letzter Commit vor diesem Bericht: `cb2425b`. Dieser Abschluss wird lokal als eigener Commit darauf festgehalten.
- Kein Push, kein Merge, kein Tag. `main` ist unverändert.
- Nicht in Git: `dist/` (Abbilder, mit SHA-256 gesichert auf F:), Ton der Dauerläufe (`z-dauer-ton.wav`), `.claude/`.

## Freigabeanforderungen

| Nr. | Entscheidung | Folge |
|---|---|---|
| F1 | **Speicher: Option A oder B** | Erst danach Vollbau (Kriterium 8) und weitere Neubauten |
| F2 | kleiner inkrementeller Neubau für das Watchdog-Restfenster und die Probe `start-verzoegern` (< 1 GB, passt auch heute in den Rahmen) | schließt Kriterium 5 und klärt Kriterium 7 |
| F3 | Beginn der Härtung S1 (dm-verity) und S2 (Anti-Rollback) im Emulator | nach F1 |
| F4 | produktive Schlüssel: Erzeugung, Ablage, Verantwortliche | Voraussetzung für jede Freigabe außerhalb des Emulators |
| F5 | Hardware: Kauf einer Referenzplatine und rechtliche Prüfung von FIP und Dekoder-Firmware | Voraussetzung für P1 in `PLANUNG-0.9.md` |
| F6 | Push, Merge und Tag | erst nach deiner Prüfung |
