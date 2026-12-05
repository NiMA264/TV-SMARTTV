# Speicherbelegung 0.7.0

Stand 2026-11-24, gemessen vor dem Untersuchungslauf Android TV 14.

## WSL und QEMU (E:)

| Stelle | Größe | Inhalt |
|---|---|---|
| `E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx` | 26,14 GB | Debian 13, darin ext4 mit 25 GB belegt (von 1007 GB möglich) |
| `/opt/tvsmart/bau` | 12,4 GB (12 377 688 KB) | Bau 1: `build` 11 GB, `host` 694 MB, `legal-info` 508 MB, `images` 99 MB, `target` 41 MB |
| `/opt/tvsmart/bau-2` | 12,4 GB (12 378 276 KB, 761 627 Dateien) | Bau 2, gleiche Aufteilung; Liste `os/bauordner/bau-2-liste.txt` |
| `/opt/tvsmart/dl` | 505 MB (54 Pakete) | Download-Zwischenspeicher; 335 Dateien je Bauordner sind harte Links darauf |
| `/opt/tvsmart/buildroot-2026.02.3` | 88 MB | Buildroot-Quellen |
| `/opt/tvsmart/ansicht`, `quellen`, `laeufe` | 203 MB, 5,8 MB, 19 MB | LVGL-Quelle zur Ansicht, Hilfsdateien, QEMU-Overlays der Abnahmeläufe |
| Debian-System (`/usr`, `/var`) | 5,0 GB, 350 MB | Pakete einschließlich QEMU |

Vereinbarter Rahmen: 15–25 GB. Stand: 26,14 GB (rund 4,6 % darüber). Ein weiterer vollständiger Bau
neben den beiden vorhandenen braucht rund 12,4 GB zusätzlich (vhdx etwa 38–39 GB) und liegt damit
**erheblich** über dem Rahmen; er wird ohne erneute Zustimmung nicht gestartet.

## Projekt (F:)

| Stelle | Größe |
|---|---|
| Projekt gesamt | 23,57 GB |
| `.toolchain` | 23,21 GB (Android-SDK 12,46, Emulatorabbilder 6,9, webOS-Simulatoren 1,79, Downloads 1,5, Prüfklone 0,43) |
| `dist` | 0,12 GB (Abbild 112 MB, Kernel, Lizenzen) |
| `sicherung` | 0,16 GB (darin Abbild-Sicherung vor Bau 3: 145 MB) |
| `docs` | 0,06 GB |

Freier Platz F: fiel von 1720,0 GB (2026-11-23 abends) auf 1674,7 GB (2026-11-24 morgens). Im Projekt
wurden in dieser Zeit nur rund 1,3 GB Dateien geändert (Emulatorabbilder). Der übrige Rückgang ist
diesem Projekt nicht zuzuordnen; vermutlich ein anderes Programm auf demselben Laufwerk, nicht geprüft.

## C:

47,7 GB frei. Vom Projekt auf C: nur WSL-Systemdateien und die Windows-Temp-Ordner der Werkzeuge.
