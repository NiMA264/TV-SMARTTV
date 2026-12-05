# Technischer Referenzpunkt: USB-08 abgenommen, Stand 2026-12-03

USB-08 ist als technische Entwicklungsphase **abgenommen**. Dieser Stand ist der verbindliche technische Referenzpunkt. Weitere Installationsentwicklung bezieht sich künftig auf **konkrete neue Nachweise**, nicht auf die Wiederholung bereits abgeschlossener Untersuchungen.

- **Entwicklungsstand:** Commit `fc11dee` (Zweig `entwicklung/0.7.0`).
- **Release:** `v0.9.0-beta.1` unverändert (Tag auf `bb7035f`).

## 1. Stand

| Kennzahl | Wert |
|---|---|
| Regressionstests | 430 / 430 bestanden |
| Geräteprofile (technisch klassifiziert) | 16 |
| Installationsfreigaben auf realen Fernsehern | 0 |

| Bereich | Bewertung |
|---|---|
| Bootfähigkeitsmatrix (12 Punkte, 6 Klassen) | umgesetzt |
| Gleichzeitige technische Merkmale | sichtbar, verdecken sich nicht |
| USB-Herstellerupdates | erfasst |
| Sony A/B-Slots und `upgrade.golden` | im Quelltext gefunden (nur Originalfirmware) |
| Recovery nach Fremdsystem | nicht nachgewiesen |
| USB-Boot eines eigenen Kernels | nicht nachgewiesen |
| Installation auf realen Fernsehern | gesperrt |
| Vorhandene Software | erhalten |

## 2. Einordnung des Sony-Befunds

Die A/B-Slots und `upgrade.golden` zeigen, dass Sonys Bootloader Wiederherstellungsmechanismen für die **Originalfirmware** vorsieht. Das ist für die Dokumentation nützlich, beweist aber **weder** einen freien USB-Bootweg **noch** einen sicheren Rückweg nach einer Installation von TV-SMARTTV. Die Einstufung UNGEPRÜFT bleibt richtig.

## 3. Verbindliche Vorgaben (Abschlussentscheidung USB-08)

1. Keine weiteren allgemeinen Hersteller- oder Bootloaderrecherchen ohne neue konkrete Hinweise.
2. Keine Herstelleranfragen oder Herstellerfreigaben. TV-SMARTTV bleibt ein privates Projekt.
3. Keine zusätzliche Hardware oder Hardwarekäufe.
4. Die Bootfähigkeitsmatrix und alle 16 Geräteprofile bleiben erhalten.
5. Die USB-Installation auf realen Fernsehern bleibt gesperrt, solange Kompatibilität, Installationsweg und Recovery nicht nachgewiesen sind.
6. Die bestehende TV-Oberfläche, DVB-Empfangsschicht und Installationslogik bleiben erhalten.
7. Keine großen Neubauten, Downloads oder Löschungen ohne gesonderte Freigabe.
8. Keine Änderungen an realen Fernsehern ohne ausdrückliche Zustimmung.

## 4. Bedeutung für das Gesamtprojekt

- **Softwaregrundlage vorhanden:** eigenes Betriebssystem, Fernsehmenü, DVB-Suchläufe in Simulation, EPG, Senderverwaltung und Kompatibilitätsprüfung sind entwickelt.
- **USB-Nachrüstung weiterhin offen:** Die Software kann einen fehlenden USB-Bootmechanismus, nicht zugängliche TV-Treiber oder eine erzwungene Signaturprüfung nicht allein ersetzen.
- **Vorgehen:** Den funktionsfähigen Entwicklungsstand und die Rechercheergebnisse bewahren. Sobald für eine konkrete Fernseherplattform neue belastbare Informationen vorliegen, gezielt daran weiterarbeiten.

## 5. Wann weitergearbeitet wird (Wiederaufnahme)

Eine neue Installationsentwicklung beginnt nur mit einem **konkreten neuen Beleg** für eine bestimmte Plattform, zum Beispiel:
- der OTP-/Secure-Boot-Zustand eines realen Geräts (Güte A),
- veröffentlichte Treiber für SoC, Anzeige, Tuner/Demodulator und Fernbedienung,
- ein Bootlader-Quelltext oder -Abbild, der den USB-Start eines eigenen Kernels ohne erzwungene Signatur zeigt,
- ein belegter Rückweg (Recovery) ohne Zusatzhardware,
- Typenschild-/Infomenü-Angaben von ORION oder DYON, die auf eine solche Plattform führen.

Die vollständige Analyse steht in [USB-06](USB-06-BERICHT.md), [USB-07](USB-07-BERICHT.md) und [USB-08](USB-08-BERICHT.md); die Entscheidungsmatrix und die Nachweislücken in [USB-08](USB-08-BERICHT.md).

## Ziel (unverändert)

USB-Stick einstecken → Kompatibilität prüfen → Installation bestätigen → TV-SMARTTV installieren → Neustart → vorhandene TV-Funktionen nutzen, ohne zusätzliche Hardware.
