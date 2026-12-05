# Installation – TV-SMARTTV 0.9.0-beta.1 (interne Testversion)

> **Nur Emulatoren und Simulatoren.**
> - Keine Installation auf realen Fernsehern.
> - Kein Flashen und keine Firmwareänderung.
>
> Der Installer sperrt reale Hardware selbst. Diese Sperre darf nicht umgangen werden.

## 0. Prüfsummen kontrollieren

Vor jeder Nutzung im Releaseordner:

```powershell
Get-Content SHA256SUMS.txt | ForEach-Object { $h, $f = $_ -split '  ', 2; if ((Get-FileHash $f).Hash.ToLower() -ne $h) { "ABWEICHUNG $f" } }
```

Gibt der Befehl nichts aus, stimmen alle Dateien.

Unter Linux oder WSL: `sha256sum -c SHA256SUMS.txt`

## 1. Universal Installer (Windows)

1. Voraussetzung: Node.js 22 oder neuer. Weitere Abhängigkeiten gibt es nicht.
2. `installer/TV-SMARTTV-0.9.0.zip` in einen eigenen Ordner entpacken und die Prüfsumme mit `TV-SMARTTV-0.9.0.zip.sha256` vergleichen.
3. Zum Starten gibt es zwei Wege:
   - `START.cmd` öffnet das Menü.
   - `ASSISTENT.cmd` öffnet den Installationsassistenten im Browser.
4. Wichtige Befehle (`node src/cli.js …`):

   | Befehl | Wirkung |
   |---|---|
   | `suchen` | Fernseher am PC und im Netz suchen, nur lesend |
   | `pruefen --marke … --modell … [--plattform …]` | Kompatibilitätsprüfung mit Sperrgründen je Weg |
   | `plattformen`, `validieren` | Adapter und Datenbank anzeigen bzw. prüfen |
   | `ziele` | verbundene Installationsziele, nur lesend |
   | `installieren`, `aktualisieren`, `entfernen` | **nur Emulator**, jeweils mit ausdrücklicher Bestätigung |

5. **adb:**
   - Das Paket enthält kein adb.
   - Für Emulatortests `TV_SMARTTV_ADB` auf eine `adb.exe` setzen, zum Beispiel aus einem Android-SDK.
   - Der Installer startet einen eigenen adb-Server auf Port 5137, der **kein USB-Gerät** annimmt und sich nicht selbst mit Netzgeräten verbindet.

Jede Installationsausgabe ist als **SIMULATION** gekennzeichnet. Sie ist kein Nachweis für einen echten Fernseher.

## 2. Android-TV-App (APK) im Emulator

- Paket: `apps/androidtv/tv-smarttv-androidtv-0.9.0.apk`
  - Signiert mit Schema v1, v2 und v3.
  - Zertifikat `CN=TV-SMARTTV Test`, SHA-256 `b0abc48a97acd517e7e76f15c98ad2f8c1e1a7a37427f5e6cdc88641caf2be96`.
- Manifest prüfen: `*.manifest.json` mit `*.manifest.sig`, gegen `apps/vertrauen/test-app.pem` (RSA, Kanal `test`).
- Installation über den Universal Installer:

  ```powershell
  node src\cli.js installieren --plattform androidtv --ziel emulator-5580 --paket <Pfad>\tv-smarttv-androidtv-0.9.0.apk
  ```

  Danach den angezeigten Bestätigungstext genau eingeben.
- Getestet in Android-TV-Emulatoren mit API 34 (Android 14) und API 23 (Android 6). Mindestversion: API 21.

## 3. webOS-App (IPK) im Simulator

- Paket: `apps/webos/tvsmarttv.app_0.9.0_all.ipk` mit signiertem Manifest (Kanal `test`).
- Getestet im offiziellen **webOS TV Simulator** 6.0 (1.4.1) und 26 (1.5.0). Dort wurde der Inhalt des IPK gestartet.
- **Grenze:** Eine Installation auf webOS-Geräten über den Installer ist **nicht implementiert**.

## 4. Systemabbilder in QEMU

**Voraussetzungen:**
- Linux oder WSL2 mit `qemu-system-x86_64`, `qemu-system-aarch64` und `qemu-img`.
- Für ARM64 zusätzlich `dtc` (device-tree-compiler).
- Unter Windows 10 läuft QEMU ohne KVM per TCG, also langsam.

`os/start/` enthält die Startskripte aus dem Projekt. Die Abnahmewerkzeuge rufen sie auf. Sie starten ohne Bildschirmfenster (`-display none`), mit serieller Konsole in eine Datei und mit QMP auf 127.0.0.1. Für eine Sichtprüfung `-display none` durch zum Beispiel `-display gtk` ersetzen.

**Allgemein gilt:**
- Die Originaldateien nie direkt beschreiben, sondern immer eine Schreibschicht (qcow2) darüberlegen.
- Ein Emulatorerfolg belegt nichts für die SoCs von Fernsehern.

### 4.1 x86_64 (qemu-x86_64, GRUB, A/B)

```sh
qemu-img create -f qcow2 -F raw -b "$PWD/os/x86_64/disk.img" lauf.qcow2
sh os/start/qemu-lauf.sh lauf.qcow2 seriell.log ton.wav 4444 512
```

**Parameter:** Abbild, serielle Ausgabe, Tonaufnahme (WAV), QMP-Port, RAM in MB.
- **Optional:** ein Aktualisierungsmedium als weiterer Parameter.
- **Ausstattung der Maschine:**
  - Watchdog i6300ESB
  - virtio-Netz (User-Mode)
  - Bildschirm 1280×720
  - Ton über intel-hda
- `rootfs.ext2` ist das Partitionsabbild für Aktualisierungen.

### 4.2 aarch64 (qemu-aarch64, U-Boot, signierte Startkette)

```sh
qemu-img create -f qcow2 -F raw -b "$PWD/os/aarch64/disk.img" lauf.qcow2
TVS_DTC=$(command -v dtc) sh os/start/qemu-lauf-aarch64.sh lauf.qcow2 seriell.log ton.wav 4445 512 - "$PWD/os/aarch64"
```

**Firmware-Ordner** (`os/aarch64`):
- `u-boot.bin`: wird als `-bios` geladen.
- `tvs-start-schluessel.dtb`: der **öffentliche** Prüfschlüssel der Startkette.
- `sicher.img`: der Zählerspeicher für Anti-Rollback.

Das Skript legt neben der Schreibschicht eine eigene Schicht für `sicher.img` an.

U-Boot startet nur gültig signierte FIT-Abbilder.

### 4.3 Installationsmedium aarch64 (Installation auf einen leeren Datenträger)

```sh
truncate -s 256M leer-256m.img
qemu-img create -f qcow2 -F raw -b "$PWD/leer-256m.img" ziel.qcow2
TVS_DTC=$(command -v dtc) sh os/start/qemu-lauf-aarch64.sh ziel.qcow2 seriell.log ton.wav 4446 512 - "$PWD/os/aarch64" "$PWD/installationsmedium/aarch64/installation.img"
```

**Ablauf:**
1. Ist der Datenträger leer, startet U-Boot das signierte Wiederherstellungssystem vom Medium.
2. Nach Bestätigung mit der Fernbedienung richtet es den Datenträger ein: Partitionstabelle, Steuerung, Wiederherstellung, System A, Daten.

**Prüfung des Mediums:** Partitionen 2 und 3 sind mit dem Ed25519-Testschlüssel signierte Pakete. Unsignierte, manipulierte, fremde und ältere Medien werden abgewiesen. Das ist in der Abnahme geprüft (I2–I5).
