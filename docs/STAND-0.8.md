# Stand TV-SMARTTV 0.8.0 (Entwicklung)

Stand 2026-11-26. Branch `entwicklung/0.7.0`, nur lokale Commits. Kein Merge nach `main`, kein Push,
kein Tag, keine realen Fernseher. 0.7.0 bleibt als Teilabnahme eingefroren (`docs/ABNAHME-0.7.md`).
Planung: `docs/PLANUNG-0.8.md`. Zwischenabnahme Phase 2: `docs/ABNAHME-0.8-ZWISCHEN.md`.

## Phase 1: Voraussetzungen und Web-Plattformen (erledigt)

| Nr. | Aufgabe | Ergebnis | Nachweis |
|---|---|---|---|
| 0.1 | Projektrechte | ausgeführt nach bedingter Freigabe; nur Marko, Administratoren, SYSTEM; Rückweg ohne Sonderrechte geprüft | `docs/nachweise/0.8.0/rechte/` |
| S2 | Passwort des Testschlüssels | DPAPI-Lösung vorbereitet und getestet; **Projektschlüssel noch nicht umgestellt** (`node werkzeuge/schluessel-dpapi.mjs JA`) | `docs/nachweise/0.8.0/schluessel/` |
| 0.2 | zweiter Vollbau 0.7.0 im selben Pfad | **VOLLSTAENDIG GLEICH**, `disk.img` = `0c4d433f…` | `docs/nachweise/0.8.0/vollbau/` |
| B1 | sichtbare Fehlermeldung bei ungültiger Medienadresse | Ursache des webOS-Eingabeverlusts gefunden und behoben | `docs/nachweise/0.8.0/b1-b2/` |
| B2 | Navigationsstabilität | Wiederholungen begrenzt, Android puffert beim Laden | `docs/nachweise/0.8.0/b1-b2/` |
| B3 | gemeinsame Oberfläche im Glasdesign, adaptiv | Stufen 0–3, Rückfall nach Messung, Kontrast ≥ 4,5:1 | `docs/nachweise/0.8.0/webos-*-b3/` |

## Phase 2: eigenes TV-Betriebssystem (erledigt im Emulator)

Nummern wie im Auftrag der Phase 2.

| Nr. | Aufgabe | Ergebnis |
|---|---|---|
| A1 | persistente Einstellungen | Format mit Prüfsumme, Sicherung, Rückfall; übersteht Neustart, Stromausfall, Schreibabbruch, Beschädigung |
| A2 | Netzwerk | Schnittstellen aus dem Kernel, DHCP/statisch per Fernbedienung, Diagnose, Fehler (Kabel, Gateway) erkannt |
| A3 | echte Medienwiedergabe | FFmpeg, eigene Fäden für Lesen, Bild, Ton; Pause/Stopp/Suchen; Ton der Dateien am Ausgang nachgewiesen |
| A4 | adaptive native Oberfläche | 4 Stufen in LVGL, Freigabe per Probezeichnung, Wahl und Rückfall nach Messung |
| A6 | Aktualisierung A/B | Steuerpartition mit grubenv, inaktive Partition, SHA-256, Probestart mit 3 Versuchen, automatischer Rückfall |

| Prüfung | Ergebnis |
|---|---|
| `npm test` | 355/355 (345 bisherige + 10 neue) |
| `npm run os-einheit` (WSL) | 69/69 |
| `npm run os-abnahme` (QEMU, TCG) | `abnahme-02`: 84 PASS, 0 FAIL, Abbild `592142bf…` |
| webOS 6.0 Regression | 85 PASS, 0 FAIL |
| Android TV 14 Regression | 118 PASS, 0 FAIL |

Offene Abweichungen stehen in der Zwischenabnahme. Die wichtigsten:

- Unter TCG liegt die Stufe „räumlich“ über der Latenzgrenze. Die automatische Wahl fällt deshalb auf Milchglas
  zurück.
- Pakete werden nur per SHA-256 geprüft, eine Signatur fehlt.
- Es gibt keinen Watchdog.
- 0.8.0 wurde inkrementell gebaut; die Reproduzierbarkeit ist nicht geprüft.
- Die Rechnerlast während der Messungen ist nicht belegt.

## Phase 3: Sicherheit, ARM64, Systemreife (erledigt im Emulator, Vollbau offen)

Zwischenabnahme: `docs/ABNAHME-0.8-PHASE3.md`.

| Punkt | Ergebnis |
|---|---|
| P0 signierte Updates | Ed25519 (libsodium), Prüfung vor jedem Schreiben, Rückschrittschutz, doppelte Bootsteuerung; Testschlüssel, kein produktiver |
| P0 Watchdog | i6300esb + `tvs-wache`, begrenzte Neustarts, Wechsel auf gültige Partition, Wiederherstellung ohne Schleife, Kernelprüfung in GRUB |
| P1 Messqualität | CPU-Last korrekt gemessen, Latenz getrennt (Eingang, Verarbeitung, Bild), fremde Last protokolliert |
| P1 ARM64 | Profil qemu-aarch64, gemeinsame Oberfläche und HAL, bootfähig mit Grafik und Eingabe |
| P1 Stabilität | 0 Neuzeichnungen im Leerlauf, Rückfall unter Last, Medien parallel, 10 min Langzeit |
| P1 Vollbau 0.8.0 | **nicht durchgeführt** (Speicherrahmen), vorbereitet; Quellen in `os/quellen.lock` |
| P2 Hardware | Amlogic S905X/X2/X3 als erster Port belegt (`docs/HARDWARE-ZIEL-0.8.md`) |

| Prüfung | Ergebnis |
|---|---|
| `npm test` | 367/367 |
| Einheitstests Bauhost | 130/130 |
| x86_64 `abnahme-06` | 135 PASS, 0 FAIL (`5cddc13f…`) |
| ARM64 `arm64-abnahme-03` | 14 PASS, 0 FAIL (`a96e057a…`) |
| webOS 6.0 / Android TV 14 | 85/0, 118/0 |

## Offen

| Aufgabe | Voraussetzung |
|---|---|
| reproduzierbarer Vollbau 0.8.0 | Freigabe Speicher (Rahmen erhöhen oder alte Bauordner löschen) |
| produktiver Signaturschlüssel | Freigabe, Ablage, Verantwortliche |
| Hardware-Port Amlogic | Kauf einer Platine, Prüfung der FIP-Lizenzen |

Speicher: vhdx 50,60 GB von 55 GB.

## Phase 4: ARM64-Systemreife und Release-Vorbereitung (erledigt im Emulator, Vollbau offen)

Technische Abnahme: `docs/ABNAHME-0.8-PHASE4.md`, Auswertung `docs/nachweise/0.8.0/os/AUSWERTUNG-P4.md`.

| Punkt | Ergebnis |
|---|---|
| P0 Bestand | Abbilder von Phase 3 mit SHA-256 in `dist/sicherung/0.8.0-p3-be1ced7/`; Speicher gemessen, Speicherplan geschrieben |
| P0 ARM64-Sicherheit | U-Boot 2026.01 mit FIT-Signatur (RSA-3072), A/B, doppelte Bootsteuerung, signierte Updates, Rückschrittschutz, Watchdog, Rückfall bei beschädigtem System; `arm64-abnahme-p4-03` 88/0 |
| P1 Stabilität | Stillstandswächter, Öffnen im eigenen Faden, Glasstufe ohne Neuaufbau; Hypothese synchrones Öffnen nicht bestätigt; Watchdog-Fehler beim langsamen Start gefunden und behoben |
| P1 Reproduzierbarkeit | **nicht durchgeführt**, Ressourcenblocker Speicher (etwa 41 GB nötig, 1,5 GB frei); Quellen fixiert |
| P1 Hardwareport | Amlogic S905X/X2/X3 dokumentiert (`docs/HARDWARE-ZIEL-0.8.md`), nichts geflasht |

Abschluss Phase 4 (bedingte Entwicklungsabnahme): x86 `abnahme-p4-03` auf dem letzten Abbild 142/1 (W4 Prüfverfahren, danach 13/0), ARM64 88/0 und 13/0, Speicherstrategie mit Option A/B, ARM64-Vertrauensmodell (`docs/ARM64-VERTRAUENSMODELL-0.8.md`), nächste Stufe `docs/PLANUNG-0.9.md`. Offen: Vollbau, Watchdog-Restfenster, 10-s-Ereignis aus `abnahme-03`.

## Abschluss 0.8.0 und Übergang zu 0.9.0 (2026-11-27)

Bericht: `docs/ABNAHME-0.8.md`. Planung: `docs/PLANUNG-0.9.md`. Status: Entwicklungsmeilenstein mit dokumentierten Restfehlern, kein Release.

| Punkt | Ergebnis |
|---|---|
| Speicher Option B | Rahmen 115 GB mit Wächter (`os/bauhost/speicherrahmen.conf`, `werkzeuge/bau.mjs`); Spitze 111,8 GB |
| Watchdog-Restfehler | behoben ohne Grenzänderung; W6 auf x86 und ARM bestanden |
| x86 / ARM64 0.8.0 | 145/0 (`abnahme-p5-02`), 90/0 (`arm64-abnahme-p5-03`) |
| Reproduzierbarkeit | **nicht bestanden** (Bauordnerpfad in ffmpeg, gdb.py); Korrektur im Stand 0.9 |
| ARM64-Härtung 0.9 (Emulator) | dm-verity, signierter Devicetree und signierte Angaben, Anti-Rollback; 109/0 (`arm64-h-02`) |
| Hardware 0.9 | Empfehlung ODROID-C4 (`docs/HARDWARE-EMPFEHLUNG-0.9.md`), nichts bestellt |
| webOS 6.0 / Android TV 14 | 85/0; Android 36/2 im ersten Lauf, 118/0 im Kontrolllauf |