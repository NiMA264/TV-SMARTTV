# Nachbereitung 0.9.0-beta.1

Stand 2026-11-30. Freigabe: internes Test-Release.

## P0: Releasebestand gesichert

| Punkt | Nachweis |
|---|---|
| Tag `v0.9.0-beta.1` | Tag-Objekt `bb7035ffd8d48fcc8ece0c298f213cf52a9cfc99`, zeigt auf `04a6a1666206e90daf2273752ec44bb148669947`, unverändert |
| Releaseordner `F:\Projekte\TV-SMARTTV-Releases\0.9.0-beta.1` | erhalten; `sha256sum -c` 389/389 OK (`pruefung.txt`); keine ungelisteten oder fehlenden Dateien |
| Prüfsummen-Referenz | `SHA256SUMS.txt`, SHA-256 `3e6acdff2987b32f31e449630d988b1fa582b668255d940a36ef3724b620a395`; gleiche Kopie in Git unter `../releaseordner/SHA256SUMS.txt` (Commit `d2a1c25`) |
| Bestandsübersicht | `bestand.csv` (Pfad; Größe; SHA-256 für alle 389 Dateien), `summen.csv` (je Ordner) |
| Summe der 389 Dateien | 2.031.963.918 B. Dazu kommen `SHA256SUMS.txt` (51.897 B) und die Nachträge |
| Gelöscht | nichts |

## Installierbare Komponenten (gemessen)

| Komponente | Größe |
|---|---|
| APK | 57.966 B |
| IPK | 19.430 B |
| Installer (zip) | 212.569 B |
| x86_64 `disk.img` | 226.642.432 B |
| aarch64 `disk.img` | 247.463.936 B |
| Installationsmedium aarch64 | 155.189.248 B |

## Nachtrag im Releaseordner

- `LIESMICH.md`: Startseite. Sie enthält:
  - den Hinweis TESTSOFTWARE;
  - die Einschränkungen;
  - die Voraussetzungen für Emulator und Simulator;
  - Q-01.
- `NACHTRAG.sha256`: die Prüfsumme der Startseite.

Die 389 Releasedateien sind unverändert. Die neue Startseite gehört nicht zur ursprünglichen Prüfsummenliste.

## P1: Ergebnisse

- Mängel aus der Anleitungsprüfung (A-01 bis A-06) und die Qualitätsabweichung Q-01: [Planung 0.9.1](../../../planung/0.9.1.md)
- Hardware-Pilot: [PILOTPLAN-ARM64.md](../../../hardware-pilot/PILOTPLAN-ARM64.md)
