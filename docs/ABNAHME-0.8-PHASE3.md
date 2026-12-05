# Zwischenabnahme 0.8.0 Phase 3: Sicherheit, ARM64 und Systemreife (2026-11-26)

Branch `entwicklung/0.7.0`, nur lokaler Commit. Kein Merge, kein Push, kein Tag. **Keine Änderung an echter Hardware, kein Flashen.** Kein produktiver Signaturschlüssel erzeugt. Keine fremden Prozesse beendet, keine Bauordner oder Sicherungen gelöscht.

Ausgangsbasis war Commit `d1863ca`.

Einzelnachweise:

- `docs/nachweise/0.8.0/os/AUSWERTUNG-P3.md`
- `docs/nachweise/0.8.0/os/SICHERHEIT-WATCHDOG.md`

Hardware-Vorbereitung: `docs/HARDWARE-ZIEL-0.8.md`.

## Ergebnis nach Auftrag

| Punkt | Stand | Nachweis |
|---|---|---|
| P0 signierte Update-Manifeste | erfüllt im Emulator: Ed25519 mit libsodium, Prüfung vor jedem Schreiben, fest verankerter Testschlüssel, Ablehnung manipulierter, unsignierter, fremd signierter Pakete und solcher für andere Geräte, Rückschrittschutz, doppelte Bootsteuerung gegen Stromausfall und Beschädigung | `abnahme-06` K, L, M, S, T; Einheitstests 68 |
| P0 System-Watchdog | erfüllt im Emulator: Hardware-Watchdog, Puls der Oberfläche, Startfrist, begrenzte Neustarts, einmaliger Wechsel auf gültige Partition, Wiederherstellung ohne Watchdog, keine Endlosschleife | `abnahme-06` W1–W5; Einheitstests 13; Ablauf in `test/legacy-os-08.test.js` |
| P1 reproduzierbarer Vollbau | **nicht durchgeführt**: zwei Vollbauten brauchen 24,8 GB, innerhalb von 55 GB nicht möglich. Vorbereitet, Quellen fixiert (`os/quellen.lock`, Prüfung „alle Quellen gleich“) | `docs/nachweise/0.8.0/vollbau-0.8/PLAN.md` |
| P1 CPU-Messung | korrigiert: Kernzeiten statt `LoadPercentage` (lieferte 0 % bei 73 % Last), Prozessliste mit fremder Last | `werkzeuge/rechnerlast.mjs`, Werte je Messung in `abnahme-06` |
| P1 Eingabe und Bildaufbau getrennt | gemessen: Eingang, Verarbeitung, Bildaufbau, gesamt ab Kernelzeitstempel | AUSWERTUNG-P3, Tabelle „Getrennte Latenz“ |
| P1 Testbedingungen, fremde Last | dokumentiert je Messung; Rechenzeitlücken des Gastes werden erkannt und gemeldet | AUSWERTUNG-P3 |
| P1 fehlgeschlagene Tests erhalten | alle Läufe mit Protokollen vorhanden, auch abgebrochene (`abnahme-03`, `abnahme-04`) und gescheiterte | `docs/nachweise/0.8.0/os/` |
| P1 ARM64-QEMU | erfüllt im Emulator: Speicherbedarf vorab ermittelt, bootfähiges Abbild mit grafischer Oberfläche, Eingabe, gemeinsamer Hardware-Abstraktion | `arm64-abnahme-03` 14/0 |
| P1 Stabilität und Darstellung | 4 Stufen erhalten; Neuzeichnungen im Leerlauf 0; Eingabe- und Zeichenweg verkürzt; adaptiver Rückfall unter gemessener Last; Medien parallel zur Bedienung; 10 min Langzeit ohne Speicherzuwachs | `abnahme-06` B, X, Y, Z |
| P2 TV-SoC-Familie | Amlogic S905X/X2/X3 gewählt und belegt (Startkette, USB-Wiederherstellung über Boot-ROM, Treiberlage); keine Hardware verändert | `docs/HARDWARE-ZIEL-0.8.md` |

## Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `npm test` (Windows) | 367/367 |
| Einheitstests Bauhost (`einheit-p3-2.txt`) | 25 + 68 + 13 + 24 Syntax, alle bestanden |
| x86_64 QEMU `abnahme-06`, Abbild `5cddc13f…` | **135 PASS, 0 FAIL** |
| ARM64 QEMU `arm64-abnahme-03`, Abbild `a96e057a…` | **14 PASS, 0 FAIL** |
| webOS 6.0 Regression (`webos-6.0-os08p3-regression`) | 85 PASS, 0 FAIL |
| Android TV 14 Regression (`android-erststart/34-os08p3-regression`) | 118 PASS, 0 FAIL |

## Verbleibende Fehler und Abweichungen, getrennt nach Plattform

### x86_64 (eigenes TV-System, Emulator)

1. **Reproduzierbarkeit von 0.8.0 unbelegt.** Alle 0.8.0-Abbilder sind inkrementell gebaut. Einen Vollbau erlaubt der Speicherrahmen nicht. Dafür braucht es deine Entscheidung: Rahmen erhöhen oder `bau-1`/`bau-2` löschen.
2. **Eine ungeklärte 10-s-Blockade der Oberfläche** während der Filmwiedergabe unter höherer Rechnerlast (`abnahme-03`). Sie kam danach nicht wieder. Ab jetzt hält der Watchdog vor jeder Auslösung den Zustand aller Fäden fest.
3. **Verarbeitungszeit beim Fokuswechsel** (≈ 65 ms p95 unter TCG) ist der größte Latenzanteil und noch nicht weiter zerlegt. Stufe „räumlich“ liegt fest eingestellt bei 104 ms Taste bis Bild, also über der Grenze. Die automatische Wahl fällt deshalb im Betrieb auf Milchglas zurück.
4. **Kein startfähiges System** (beide Partitionen kaputt oder A kaputt und B leer): GRUB hält an. Wiederherstellen geht nur von außen.
5. **Prüfschlüssel ist ein Testschlüssel.** Für Geräte braucht es einen produktiven Schlüssel mit eigener Ablage und Freigabe. Ein Schlüsselwechsel oder -widerruf ist nicht umgesetzt.
6. **Integrität des laufenden Systems wird nicht geprüft** (kein dm-verity). Geprüft werden nur Paket, geschriebene Partition und Startfähigkeit.
7. **Watchdog-Grenzen sind auf TCG ausgelegt** (Startfrist 60 s, Puls 10 s, Hardware 20 s). Für ein Gerät neu festzulegen.
8. **Rechnerlast:** Die WSL-VM ist ohne Administratorrechte nicht einzeln messbar („nicht zuordenbar“).
9. Weiter offen aus Phase 2: kein WLAN, kein IPv6, DNS-Diagnose hängt am Internet des Prüfrechners.

### ARM64 (eigenes TV-System, Emulator)

1. **Kein Bootlader und kein A/B im Profil.** QEMU lädt den Kernel direkt. Deshalb gibt es dort keine Aktualisierung und keinen Watchdog. Für Hardware ist U-Boot vorgesehen (P2).
2. **Testmedien werden aus dem x86-Bau übernommen** (bytegleich geprüft). Ohne x86-Bau desselben Stands lässt sich ARM64 nicht vollständig bauen.
3. **Nur Software-Dekodierung.** Hardwaredekoder (V4L2) sind nicht angebunden.
4. **Reproduzierbarkeit nicht geprüft**; der Erstbau war vollständig, danach wurde inkrementell gebaut.
5. **Emulation ist kein Nachweis für Fernsehgeräte.**

### Android TV

Keine neuen Fehler. `src`, `runtime` und `apps` sind seit `d1863ca` unverändert, die Regression ergab 118/0 auf dem Emulator (API 34). Offen aus früheren Phasen: Der Projektschlüssel ist noch nicht auf DPAPI umgestellt (`node werkzeuge/schluessel-dpapi.mjs JA`). Auf realen Geräten wurde nichts geprüft.

### webOS

Keine neuen Fehler; Regression 85/0 im Simulator 6.0. Auf realen Geräten wurde nichts geprüft.

## Eigene Fehler im Vorgehen (offen benannt)

- Ich habe `os/bauhost/bauen.sh` geändert, während ein Bau dieses Skript ausführte. Die Nachschritte scheiterten mit „KERNEL: parameter not set“. Der Bau wurde danach vollständig wiederholt; in `dist` landete nichts Halbes.
- Die Probe `probe-p3-01` lief parallel zum ARM64-Bau. Ihre Zeit- und Watchdog-Ergebnisse sind deshalb unbrauchbar. Gewertet wird sie nicht.
- Zwei Abnahmeläufe habe ich abgebrochen (`abnahme-03`, `abnahme-04`), um Fehler zu beheben. Beendet wurde dabei nur der eigene QEMU; geprüft wurde, dass keiner übrig blieb.

## Speicher und Downloads

| | Wert |
|---|---|
| `ext4.vhdx` vor Phase 3 / jetzt | 41,81 GB / 50,60 GB (Rahmen 55 GB, Reserve 4,4 GB) |
| davon `/opt/tvsmart/laeufe` (Schreibschichten aller Läufe seit 0.7.0) | 8,2 GB; nichts gelöscht |
| neuer Bauordner `/opt/tvsmart/bau-aarch64` | 5,99 GB |
| Downloads | libsodium 1,65 MB, Bootlin-Toolchain 78 MB, qemu-system-arm 10 MB; alles in der Bau-Distribution auf E:, nichts auf C: |
| E: frei | 324,9 GB |
| nicht in Git (zu groß, nicht ausgewertet) | `abnahme-05/` und `abnahme-06/z-dauer-ton.wav`, je ≈ 62 MB, liegen im Projektordner |

## Entscheidungen, die bei dir liegen

1. Speicher für den reproduzierbaren Vollbau 0.8.0: Rahmen erhöhen (etwa 90 GB) oder alte Bauordner bzw. Schreibschichten löschen.
2. Produktiver Signaturschlüssel: Erzeugung, Ablage, Verantwortliche.
3. Hardware-Port: Kauf einer konkreten S905X3-Platine und Prüfung der FIP-Lizenzen.
4. Merge, Push und Tag erst nach deiner Prüfung der Sicherheits-, Stabilitäts- und Reproduzierbarkeitsnachweise.
