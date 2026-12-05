# TV-SMARTTV 0.9.0-beta.1 – interne Testversion

> **Nur für interne Tests in Emulatoren und Simulatoren.**
> Dies ist kein produktives und kein öffentliches Release. Alle Signaturen stammen aus dem **Testkanal**: Testschlüssel, kein produktiver Schlüssel.
> Die Pakete sind auf keinem realen Fernseher erprobt und dafür nicht freigegeben.

| Angabe | Wert |
|---|---|
| Releasebezeichnung | 0.9.0-beta.1 |
| Paket- und Systemversion | 0.9.0 |
| Release-Commit | `04a6a1666206e90daf2273752ec44bb148669947`, Branch `entwicklung/0.7.0`, nur lokal |
| Nachweis-Commits danach | nur `docs/` und `.gitignore`, keine Änderung am Code |
| Quellstand der Systemabbilder | `459ef7c`; Git-Baum `os/` = `ee5ba1960c02d73a02761d3aa59875160fa4f0fe`, gleich in 459ef7c, f2e12c1 und 04a6a16 |
| Erstellt | 2026-11-30 |

## Inhalt

| Ordner | Inhalt | Status |
|---|---|---|
| `apps/androidtv` | APK 0.9.0 (Versionscode 900) mit signiertem Manifest | **freigegeben für Emulatortests** |
| `apps/webos` | IPK 0.9.0 mit signiertem Manifest | **freigegeben für Simulatortests** |
| `apps/vertrauen` | öffentlicher Testanker `test-app.pem` zum Prüfen der Manifeste | – |
| `os/x86_64` | Systemabbilder für das Emulatorprofil qemu-x86_64 (GRUB, A/B) | **freigegeben für QEMU-Tests** |
| `os/aarch64` | Systemabbilder für das Emulatorprofil qemu-aarch64 (U-Boot mit FIT-Signatur, A/B, Anti-Rollback) | **freigegeben für QEMU-Tests** |
| `installationsmedium/aarch64` | Installationsmedium für qemu-aarch64 (Installation auf einen leeren Datenträger) | **freigegeben für QEMU-Tests** |
| `os/start` | QEMU-Startskripte aus dem Projekt (`os/bauhost`) | – |
| `installer` | Universal Installer (Windows-Programmpaket) mit Prüfsumme | **freigegeben für Emulatortests** |
| `lizenzen` | legal-info beider Systembuilds: Lizenztexte, Manifeste, Quellarchive der Zielpakete | – |

Gesperrt ist keine Komponente. Offene Mängel und Einschränkungen stehen unten und in `TESTERGEBNISSE.md`.

## Neu gegenüber 0.8.0

- **ARM64-Emulatorprofil mit gesicherter Startkette:**
  - U-Boot 2026.01 startet nur ein gültig signiertes FIT-Abbild (RSA-3072, SHA-256).
  - Anti-Rollback mit Zählerspeicher.
  - Wiederherstellungssystem und Installation auf einen leeren Datenträger.
- **Reproduzierbarkeit:**
  - Grundlage sind vier vollständige Neubauten aus `459ef7c`, je zwei für x86_64 und aarch64 bei Pfadlängen 36 und 40.
  - Abbilder, Partitionen, Zielbäume, Metadaten, Manifeste und legal-info sind bytegleich.
- **Apps:** Versionsstand 0.9.0. Die APK ist bytegleich reproduzierbar, die IPK inhaltsgleich (der Unterschied liegt nur im Zeitstempel im Archiv).

## Bekannte Einschränkungen

1. **Nur Emulatoren und Simulatoren.**
   - Auf realen Fernsehern ist nichts installiert oder getestet.
   - Der Installer sperrt reale Hardware.
   - Ein Emulatorerfolg belegt nichts für die SoCs von Fernsehern.
2. **Testschlüssel.** Die Apps sind mit `CN=TV-SMARTTV Test` signiert, die Systemabbilder prüfen gegen Testschlüssel. Die privaten Schlüssel sind nicht im Release enthalten (geprüft).
3. **x86_64 ohne geprüfte Startkette.**
   - GRUB prüft keine Signatur. Nur Aktualisierungspakete werden geprüft (Ed25519).
   - Der Prototyp für eine gesicherte x86-Startkette (S4) ist offen: 13 PASS / 2 FAIL (P7, P11).
4. **Mindest-RAM nicht gemessen.** Getestet wurde mit 512 MB.
5. **Projektlizenz fehlt.** Der eigene Code hat noch keine Lizenzdatei. Weitergabe nur intern, siehe `LIZENZEN.md`.
6. **Patente.** Die Decoder für AAC und MPEG-4 Part 2 in ffmpeg (LGPL) können patentrechtlich lizenzpflichtig sein. Für interne Tests ist das unkritisch, vor jeder Verbreitung muss es geklärt werden.
7. **Lastabhängiger Testfehler.**
   - `test/erkennung.test.js:74` ist bisher dreimal fehlgeschlagen: zweimal nach einer VHDX-Kompaktierung, einmal unter fremder Last.
   - Der Releaselauf ergab 387/387.
   - Die Ursache ist ungeklärt, die Zeitgrenze ist unverändert.
8. **Emulator hart beenden kann Installationen verlieren.**
   - Wird der Android-Emulator mit `adb emu kill` hart beendet, kann eine eben installierte APK verloren gehen. Die Paketliste bleibt dabei erhalten.
   - Der Installer meldet die App danach zu Recht als nicht installiert.
   - Abhilfe: den Emulator regulär herunterfahren (`adb shell reboot -p`).
   - Kein Fehler des Installers, siehe `TESTERGEBNISSE.md`.
9. **Metadaten.** Im Buildroot-Manifest steht `tvs-oberflaeche` noch als Paketversion 0.8.0. Die Systemversion im Abbild ist 0.9.0.

## Nicht enthalten

- Buildverzeichnisse.
- Host-Quellarchive (`legal-info/host-sources`): Host-Werkzeuge werden nicht weitergegeben.
- Private Schlüssel und Passwörter.
- Persönliche Daten.
- Die leere Verknüpfung `rootfs.ext4`, die auf `rootfs.ext2` zeigt.
