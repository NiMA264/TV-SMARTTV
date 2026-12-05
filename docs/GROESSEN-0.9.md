# Tatsächliche Installationsgröße (Stand 2026-11-27)

**Alle Zahlen sind gemessen**, und zwar an den fertigen Abbildern in der Bau-Distribution. Werkzeuge:

- `E:\DevTools\tvsmart-arbeit\groessen.sh`, Rohausgabe `groessen.txt`
- `groessen2.sh`

Ausgewertet wurden:

- die Dateien in `images/`
- `dumpe2fs -h` der ext4-Abbilder
- je Datei im Zielsystem die Zuordnung zum Buildroot-Paket über `build/packages-file-list.txt`

Wo nichts gemessen wurde, steht das ausdrücklich da.

Einheiten: Bytes. MB = 10^6, MiB = 2^20.

| Bau | Stand | Ordner |
|---|---|---|
| ARM64 | 0.9-Entwicklung (Härtung, `976aa49`), Emulatorprofil `tvsmart-qemu-aarch64` | `/opt/tvsmart/bau-0.9-aarch64` |
| x86_64 | 0.8.0 (abgenommen), Emulatorprofil `tvsmart-qemu` | `/opt/tvsmart/bau` |

Beide sind **Emulatorprofile**:

- Treiber für virtio sind enthalten, für echte SoCs fehlen sie.
- Die Testmedien (5,6 MB) gehören nicht in ein Gerät.

## 1. Kernel und Bootloader

| | ARM64 | x86_64 |
|---|---|---|
| Kernel | `Image` 13 709 824 (unkomprimiert) | `bzImage` 6 616 064 (komprimiert, liegt in der Systempartition unter `/boot`) |
| Devicetree | `linux.dtb` 7 166 | — |
| Signiertes Startpaket | `tvs.itb` 13 719 500 (Kernel + DT + Signatur), **je Slot** | — (S4 offen) |
| Kernelmodule im Wurzeldateisystem | 449 300 | 353 386 |
| Bootloader | `u-boot.bin` 1 446 760 (auf Gerät: SPI oder Boot-Bereich des eMMC) | GRUB: `boot.img` 512 + `grub.img` 149 277 (Lücke vor Partition 1) |

## 2. bis 4. Inhalt des Wurzeldateisystems

Gezählt sind reguläre Dateien, Hardlinks nur einmal.

| Anteil | ARM64 | x86_64 | Pakete |
|---|---|---|---|
| Basissystem ohne Medien | 5 337 040 | 2 397 118 | C-Bibliothek und Laufzeit (ARM: Bootlin-Toolchain 3 535 080; x86: musl + gcc 940 732), BusyBox, libsodium, zlib, Init-Skripte, TV-Systemdienste (Update, Watchdog, Signatur, Netz: zusammen etwa 52–61 kB); ARM zusätzlich Kernelmodule |
| Medienbibliotheken | 21 718 325 | 24 688 845 | ffmpeg (ARM 20 226 551, x86 23 180 175) + alsa-lib |
| Grafiksystem | 3 192 760 | 3 192 792 | Schriften DejaVu 3 096 848 + libdrm; keine GPU-Bibliotheken; LVGL ist statisch in der Oberfläche |
| TV-Oberfläche | 1 112 752 | 1 153 752 | `tvs-oberflaeche` (LVGL 9.6, statisch) |
| Testmedien (nicht für Geräte) | 5 610 750 | 5 610 750 | `/usr/share/tvs/medien` |
| Kernel im Wurzeldateisystem | — | 6 616 064 | `/boot/bzImage` |
| **Summe Dateien** | **36 971 627** | **44 012 707** | |

**ffmpeg allein macht 55 % (ARM) bzw. 53 % (x86) des Wurzeldateisystems aus.** Das ist der größte Hebel beim Ressourcenverbrauch. ffmpeg ist bisher nicht auf die tatsächlich gebrauchten Dekoder, Demuxer und Filter beschnitten.

## 5. A/B-Systempartitionen

Je Slot 96 MiB = 100 663 296 Bytes, zwei Slots.

### ARM64 (Slot-Abbild `slot-bauen.sh`)

| Bereich | Größe | Belegt |
|---|---|---|
| ext4, 4096-Byte-Blöcke | 83 886 080 (80 MiB) | 47 304 704 (11 549 Blöcke einschließlich Metadaten und Journal); frei 36 581 376, davon für root reserviert 4 194 304 |
| dm-verity-Hash-Baum | 2 097 152 (Bereich) | 667 648 (163 Blöcke) |
| FIT ab 82 MiB | 14 680 064 (Rest) | 13 719 500; **frei nur 960 564** |

**Befund:** Der Kernel darf um weniger als 1 MB wachsen, sonst passt das FIT nicht mehr in den Slot. Ein Kernel für echte Hardware mit DRM, V4L2 und Netzwerktreibern wird größer. Für P1 muss das Slot-Layout geändert werden, etwa mit komprimiertem Kernel im FIT oder einem größeren Slot.

### x86_64

| | |
|---|---|
| ext4 mit 1024-Byte-Blöcken | 100 663 296 |
| belegt | 56 188 928 (einschließlich Kernel) |
| frei | 44 474 368, davon reserviert 5 032 960 |
| dm-verity | keines (S4 offen) |

## 6. Datenpartition

Beide Architekturen: 16 MiB (16 777 216). Im frisch erzeugten Zustand belegt: 2 413 568 (Metadaten und Journal, 12 Inodes).

Wie viel Platz Einstellungen und Protokolle im Betrieb brauchen, wurde **nicht** gemessen. In den Abnahmen blieb die Datenpartition weit unter 16 MiB, eine Langzeitmessung fehlt.

## 7. Reservierter Speicher

| | ARM64 | x86_64 |
|---|---|---|
| Steuerpartition | 1 048 576 (Rohformat, Bootsteuerung A/B) | 8 388 608 (ext4 mit grubenv) |
| Lücke vor der ersten Partition | 1 048 576 (Partitionstabelle, Ausrichtung) | 150 016 (MBR + GRUB-Kern) |
| frei in jedem Slot (ext4 frei + Rest Hash-Bereich + Rest FIT) | 36 581 376 + 1 429 504 + 960 564 = 38 971 444 | 44 474 368 |

## 8. Gesamtbedarf auf dem Zielgerät

| | ARM64 | x86_64 |
|---|---|---|
| Datenträgerabbild (`disk.img`) | 220 200 960 (210 MiB) | 226 642 432 (216,1 MiB) |
| zusätzlich Bootloader außerhalb | 1 446 760 (U-Boot) | — |
| **Summe Flash nach jetzigem Layout** | **221 647 720** | **226 642 432** |
| davon tatsächlich beschrieben (2 × Slot-Inhalt + Daten + Steuerung + Bootloader) | 2 × (47 304 704 + 667 648 + 13 719 500) + 2 413 568 + 1 048 576 + 1 446 760 = 128 292 608 | 2 × 56 188 928 + 2 413 568 + 8 388 608 + 150 016 = 123 330 048 |

Gezählt ist der beschriebene Inhalt ohne Testmedien. In einem Geräteabbild sind die Testmedien zweimal (je Slot) 5 610 750 kleiner.

## Mindestanforderungen

### Flash

- **Gemessen:** Das jetzige Layout passt in **256 MB**; ARM braucht 221,6 MB und x86 226,6 MB.
- Für Hardwareprofile kommen größere Kerneltreiber dazu, siehe den Befund zum FIT. Wie viel, ist nicht gemessen.
- Ein Flash mit 256 MB ist deshalb die gemessene Untergrenze für den Emulatorstand, keine Zusage für ein Gerät.

### RAM

Gemessen ist nur Folgendes:

| Messung | Ergebnis | Nachweis |
|---|---|---|
| 0.7.0 x86, Start bis Oberfläche bereit | **bestanden mit 64, 96, 128 und 256 MB**; bei 64 MB: MemTotal 45 148 kB, MemAvailable 21 948 kB, Oberfläche RSS 4 724 kB | `docs/nachweise/0.7.0/os/ram-*` |
| 0.7.0 x86, volle Abnahme | **40 PASS, 0 FAIL bei 128 MB** (Betrieb: RSS 9 012 kB, MemAvailable 84 560 kB) | `docs/nachweise/0.7.0/os/abnahme-04-128mb` |
| 0.8.0/0.9 beide Architekturen | nur mit **512 MB** geprüft; Oberfläche RSS 4,9 MB im Leerlauf, 17,6–18 MB bei Filmwiedergabe (ffmpeg, Software-Dekodierung); MemAvailable nach 10 min etwa 462 MB | `docs/nachweise/0.8.0/os/AUSWERTUNG*.md` |

- **Nicht gemessen** ist der Mindest-RAM für 0.8/0.9 mit ffmpeg und Filmwiedergabe, und zwar auf keiner der beiden Architekturen.
- Aus den Messungen folgt nur: Ohne Film genügten bei 0.7.0 128 MB für die volle Abnahme.
- Für 0.9 ARM braucht es eine Messreihe (128/96/64 MB, Teil Medien). Die Läufe sind klein (je unter 1 GB), passen aber erst nach der Speicherbereinigung in den Rahmen.
- Decoderpuffer echter Hardware (V4L2-M2M, CMA) sind im Emulator nicht messbar.

## Nachtrag 2026-11-28: Stand nach S3 (ARM64)

- **Grundlage:** dieselben Messwerkzeuge (`stat`, `du`, `dumpe2fs -h`, `sfdisk -d`), angewandt auf `/opt/tvsmart/bau-0.9-aarch64/images` (S3, Version 0.9.0, Folge 800). Die Rohausgabe steht in `docs/nachweise/0.9.0/groessen-s3.txt`.
- **x86_64:** unverändert gegenüber oben, der Bau ist noch 0.8.0 mit GRUB.

### Geänderte und neue Teile

| Teil | vor S3 (oben) | nach S3 |
|---|---|---|
| Kernel im FIT | unkomprimiert, `tvs.itb` 13 719 500 | gzip -9n (5 985 756), `tvs.itb` **5 995 462**. Im Slot sind damit ab 82 MiB 8 684 602 frei (8,3 MiB) statt 960 564. Der Befund zum FIT aus Abschnitt 5 ist damit behoben. |
| U-Boot | 1 446 760 | 1 448 256 |
| Partitionstabelle | 4 primäre Partitionen | MBR mit erweiterter Partition: 1 Steuerung 1 MiB, 2/3 System A/B je 96 MiB, 5 Daten 16 MiB, 6 Wiederherstellung 24 MiB |
| Wiederherstellungssystem | — | Partition 6, 24 MiB (`wiederherstellung.img` 25 165 824). Darin liegen ext4 mit 8 MiB, ein Hash-Baum und das FIT ab 10 MiB; der Inhalt umfasst 2 032 KiB. |
| `disk.img` | 220 200 960 (210 MiB) | **247 463 936 (236 MiB)**, belegt 125 204 KiB laut `du` (dünn belegte Datei) |
| Installationsmedium | — | `installation.img` **155 189 248 (148 MiB)**, mit xz -6 33 749 084 (32,2 MiB). Es enthält die Wiederherstellung, das Systempaket und die signierte Tabellenvorlage. |
| Zählerspeicher | — | `sicher.img` 64 MiB (Flash-Bank von QEMU virt), belegt sind 2 KiB in zwei Kopien |

### Systempartition und komprimiertes Wurzeldateisystem

| | Wert |
|---|---|
| ext4 je Slot (80 MiB, 4096-Byte-Blöcke) | 11 554 Blöcke belegt = 47 325 184, frei 8 926 Blöcke = 36 560 896 |
| Inhalt `target/` (du -sk) | 36 828 KiB |
| Wurzeldateisystem mit gzip -9 | 19 120 097 |
| Wurzeldateisystem mit xz -9e | 13 645 668 |
| zum Vergleich x86_64 (96 MiB ext4) mit xz -9e | 20 325 960 |

### Arbeitsspeicher im laufenden Betrieb (S3, ARM64, 512 MB)

Die Werte stammen aus den Messereignissen `TVS:mess` der Oberfläche in der Regression `arm64-s3-04-regression`: 111 Ereignisse aus allen seriellen Protokollen dieses Laufs. Es war kein zusätzlicher Lauf nötig.

| Größe | Wert |
|---|---|
| MemTotal | 500 704 kB |
| belegt (MemTotal − MemAvailable) | 33 516 bis 45 508 kB, Mittel 36 733 kB |
| höchster Wert | während eines Updates (Ansicht "aktualisierung") |
| Oberfläche RSS, Bedienung | 4 768 bis 10 748 kB |
| Oberfläche RSS, Filmwiedergabe | 17 456 kB, CPU 49,5 % (2 vCPU, TCG) |

- **Flash:** Das Layout nach S3 braucht 236 MiB plus U-Boot und Zählerspeicher. Die 256-MB-Untergrenze von oben ist damit knapp: 247,5 MB Datenträger plus 1,4 MB U-Boot. Für Geräte ist das ein Grund für mindestens 512 MB Flash, das ist aber nicht gemessen.
- **RAM:** Bei 512 MB sind unter 46 MB belegt. Der **Mindest-RAM ist weiterhin nicht gemessen**; die Messreihe aus Abschnitt RAM bleibt offen.
