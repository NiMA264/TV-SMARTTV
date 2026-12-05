# TV-SMARTTV 0.9.0-beta.1 – zuerst lesen

> ## ⚠ TESTSOFTWARE – KEINE PRODUKTIVE INSTALLATION
> - **Nur für interne Tests** in Emulatoren (Android-TV-Emulator, QEMU) und im webOS TV Simulator.
> - **Nicht** auf realen Fernsehern installieren. Kein Flashen, keine Firmwareänderung.
> - Alle Signaturen sind **Testsignaturen** (`CN=TV-SMARTTV Test`, Testschlüssel). Ein Paket mit Testsignatur ist nie ein produktives Paket.
> - Keine öffentliche Weitergabe: Die Projektlizenz fehlt noch.

Freigabe: internes Test-Release, Release-Commit `04a6a16`, lokaler Tag `v0.9.0-beta.1`.

## Bekannte Einschränkungen (Kurzfassung)

| Nr. | Einschränkung | Folge für Tester |
|---|---|---|
| 1 | Nur in Emulatoren und Simulatoren geprüft | Ein Erfolg dort belegt nichts für echte Fernseher oder TV-SoCs |
| 2 | Testschlüssel statt produktiver Schlüssel | Pakete nicht als produktiv weitergeben |
| 3 | x86_64: GRUB prüft beim Start keine Signatur | Nur die Aktualisierungspakete werden geprüft |
| 4 | Mindest-RAM nicht gemessen | Mit 512 MB starten, wie getestet |
| 5 | Projektlizenz fehlt, AAC- und MPEG-4-Patente ungeklärt | Weitergabe nur intern |
| 6 | **Offene Qualitätsabweichung Q-01:** `test/erkennung.test.js:74` läuft unter Last gelegentlich in die Zeitgrenze | Bisher dreimal fehlgeschlagen; im Releaselauf 387/387; Ursache offen, Zeitgrenze unverändert |
| 7 | Android-Emulator hart beenden (`adb emu kill`) kann eine frische Installation verlieren | Emulator mit `adb shell reboot -p` herunterfahren |
| 8 | webOS: keine Installation über den Installer | IPK nur im Simulator prüfen |
| 9 | Buildroot-Manifest nennt `tvs-oberflaeche` 0.8.0 | Systemversion im Abbild ist 0.9.0 |

Die vollständige Liste steht in `RELEASE-NOTES.md`, die Messwerte stehen in `TESTERGEBNISSE.md`.

## Was liegt wo

| Ordner oder Datei | Inhalt | Installierbare Größe |
|---|---|---|
| `apps/androidtv/` | APK 0.9.0 (Testsignatur) | 57.966 B |
| `apps/webos/` | IPK 0.9.0 (Testsignatur) | 19.430 B |
| `installer/` | Universal Installer für Windows (zip) | 212.569 B |
| `os/x86_64/disk.img` | Systemabbild QEMU x86_64 | 226.642.432 B |
| `os/aarch64/disk.img` | Systemabbild QEMU aarch64 | 247.463.936 B |
| `installationsmedium/aarch64/installation.img` | Installationsmedium QEMU aarch64 | 155.189.248 B |
| `lizenzen/` | Lizenztexte und Quellen | – |
| `SHA256SUMS.txt` | **Verbindliche Referenz:** 389 Prüfsummen | – |

## Voraussetzungen für die Tests

| Test | Benötigt | So wurde geprüft |
|---|---|---|
| Prüfsummen | PowerShell oder `sha256sum` | `INSTALLATION.md`, Abschnitt 0, **im Releaseordner** ausführen |
| Universal Installer | Windows 10/11, Node.js 22 oder neuer | Windows 10 Pro 22H2 |
| APK | Android SDK mit Emulator und `adb`, Systemabbild **Android TV x86** (`sdk_google_atv_x86`) ab API 21; `TV_SMARTTV_ADB` auf die `adb.exe` setzen | API 34 (Android 14, 1920×1080) und API 23 (Android 6, 1280×720) |
| APK über den Installer | laufender Emulator; seine Kennung (z. B. `emulator-5554`) als `--ziel` angeben. `emulator-5580` in der Anleitung ist nur ein Beispiel und gilt nur, wenn der Emulator mit `-port 5580` gestartet wurde | – |
| IPK | **webOS TV Simulator** von LG (webOS TV SDK); das IPK ist ein `ar`-Archiv, den App-Ordner aus `data.tar.gz` entpacken und im Simulator öffnen | Simulator 6.0 (1.4.1) und 26 (1.5.0) |
| Systemabbilder | Linux oder WSL2 mit `qemu-system-x86_64`, `qemu-system-aarch64`, `qemu-img`; für aarch64 zusätzlich `dtc` | QEMU mit TCG, 2 vCPU, 512 MB |

Die Originalabbilder nie direkt starten, immer eine qcow2-Schreibschicht darüberlegen (siehe `INSTALLATION.md`, Abschnitt 4).

## Hinweis zu diesem Blatt

`LIESMICH.md` und `NACHTRAG.sha256` kamen nach der Freigabe hinzu. Die 389 Dateien aus `SHA256SUMS.txt` sind unverändert. Die Prüfsumme dieses Blatts steht in `NACHTRAG.sha256`.
