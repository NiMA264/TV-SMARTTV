# ODROID-C4: Board-Support-Paket (0.9.1, M1), Stand 2026-11-30

Das ODROID-C4 ist Referenzhardware, ein Testgerät und kein Fernseher. Der universelle Kern bleibt herstellerneutral. Boardanteile liegen nur in `os/br2-external/board/tvsmart-odroid-c4/` und `configs/tvsmart_odroid_c4_defconfig`; ein Test prüft das.

| Dokument | Inhalt |
|---|---|
| [BOOTLOADER-BAUSTEINE.md](BOOTLOADER-BAUSTEINE.md) | Amlogic-Startbausteine: Herkunft, Lizenzen, Risiken, Downloads |
| [MICROSD-START.md](MICROSD-START.md) | Aufbau der Karte, Startkette, Schritte bis zum ersten Start |
| [VIDEODEKODER-NACHWEIS.md](VIDEODEKODER-NACHWEIS.md) | Gegenüberstellung FFmpeg ↔ Amlogic-Treiber, Prüfprogramm |
| [HARDWARETESTPLAN.md](HARDWARETESTPLAN.md) | Abnahmen Start, Bild, Ton, Video, Netzwerk, IR, Recovery |
| `nachweise/` | Bauergebnis, Startkette, Videodekoder, Probe von `fip-einsetzen.sh`, Bauskript |

## 1. Quellenprüfung (vorhanden, ohne Download)

| Quelle | Unterstützung |
|---|---|
| Linux 6.18.7 | `meson-sm1-odroid-c4.dts`; Treiber für MMC, DRM/HDMI, AXG-Ton, IR, CEC, vdec (staging), dwmac, DWC3, Watchdog |
| U-Boot 2026.01 | `odroid-c4_defconfig` (Boardordner `amlogic/odroid-n2`), FIT-Signatur enthalten |
| Buildroot 2026.02.3 | keine C4-Vorlage, daher eigenes BSP. Toolchain, Pakete und Prüfsummen lagen in `/opt/tvsmart/dl` |

## 2. Was das BSP enthält

| Teil | Inhalt |
|---|---|
| CPU und Toolchain | `BR2_cortex_a55`, dieselbe Bootlin-musl-Toolchain wie im Emulatorprofil |
| Kernel | arm64-Standardkonfiguration und drei Fragmente: nur Plattform Meson, Boardtreiber fest eingebaut, Verkleinerung. Es gibt keine Module. `post-build.sh` prüft 35 Pflichtoptionen und 7 Verbote |
| Devicetree | `meson-sm1-odroid-c4.dts` unverändert eingebunden, dazu Alias `mmc0` = microSD; **eMMC-Steckplatz abgeschaltet** |
| U-Boot | `odroid-c4_defconfig` mit Ergänzungen: FIT-Signatur Pflicht, feste Umgebung, kein Abbruch. Abgeschaltet sind DFU, USB-Massenspeicher-Gadget und Umgebung auf Datenträgern |
| Startlogik | `tvsmart.env` und `tvs.its` erzeugt `werkzeuge/c4-ableiten.mjs` aus dem Emulatorprofil. Nur Geräte, Adressen und Konsole sind ersetzt; ein Test prüft, dass sie aktuell sind |
| System | dieselbe Oberfläche, dieselben Einstellungen, Medien, Aktualisierung (A/B), Wiederherstellung und dm-verity. Nur das Profil `odroid-c4` ist eigen |
| Abbild | MBR. Bootloaderbereich leer, Mindestzähler bei 3 und 3,5 MiB, Partitionen ab 4 MiB |
| Installationsmedium | für einen USB-Stick, wie im Emulatorprofil |

## 3. Bau: Ergebnisse und Größen

Gebaut wurde **offline**: Ein Proxy ins Leere ließ jeden Download scheitern, `make source` war vollständig. Quellstand war ein Git-Export von `698507a`, Bauzeit 15,5 Minuten.

| Lauf | Ergebnis | Ursache, Abhilfe |
|---|---|---|
| 1 | Fehler | U-Boot: Umgebung größer als 8 KiB, `CONFIG_ENV_SIZE` auf 64 KiB gesetzt |
| 2 | Fehler | `BR2_LINUX_KERNEL_DEFCONFIG="defconfig"` ergab `defconfig_defconfig`; jetzt `USE_ARCH_DEFAULT_CONFIG` |
| 3 | Fehler | Skripte im Git ohne Ausführungsrecht |
| 4 | Fehler | Kernelprüfung: `CONFIG_VT` lässt sich ohne `EXPERT` nicht abschalten, das ist im Emulator genauso. Geprüft wird jetzt, dass es keine Bildschirmkonsole gibt |
| 5 | Fehler | Kernel zu groß: gzip 19.737.102 B, das FIT darf höchstens 14 MiB groß sein. Fragment `linux-verkleinern` |
| **6** | **bestanden** | alle Pflichtoptionen gesetzt, FIT gegen den Schlüssel in `u-boot-tvs.dtb` geprüft: `OK` |
| **7** | **bestanden** (`d59aef4`, 12 min) | dazu `tvs-cec`, `S09cec`, `tvs-hw-bericht`, `MEDIA_CEC_RC`; 36 Pflichtoptionen. Werte in `nachweise/bau-ergebnis.txt`; die Tabelle unten zeigt Lauf 6 |

**Lizenzlage (2026-11-30):** Die Amlogic-Startbausteine sind ohne schriftliche Erlaubnis für keine Verwendungsart freigegeben, siehe [Lizenzprüfung](../LIZENZPRUEFUNG-BOOTLOADER.md) und [Entscheidungsvorlage](../ENTSCHEIDUNGSVORLAGE-0.9.1.md).

Die Protokolle der Läufe 1–5 liegen in `E:\DevTools\tvsmart-arbeit\bau-c4\`.

| Datei | Bytes | SHA-256 (Anfang) |
|---|---|---|
| `disk.img` (microSD, ohne Bootloader) | 250.609.664 | `32a2327b…` |
| `installation.img` (USB-Stick) | 155.189.248 | `4e481a71…` |
| `system.img` (Slot A) | 100.663.296 | `4b10b256…` |
| `wiederherstellung.img` | 25.165.824 | `13473f50…` |
| `tvs.itb` (FIT, signiert) | 8.750.518 | `2e515fbd…` |
| `Image` (Kernel) | 22.302.728, gzip 8.696.418 | `e2b588e7…` |
| `linux.dtb` | 51.573 | `003c0458…` |
| `u-boot-tvs.bin` (BL33 mit Prüfschlüssel) | 887.904 | `dca94547…` |
| `rootfs.ext2` (80 MiB, belegt 36.144 KiB) | 83.886.080 | `c4d380c3…` |

| Speicher | Wert |
|---|---|
| Bauordner `/opt/tvsmart/bau-0.9.1-c4` | 6,50 GB |
| Quellexporte `quelle-0.9.1-*` (6 Stände) | je etwa 0,4 GB |
| VHDX der Bau-Distribution | 103,06 GB, vorher 93,4 GB; Grenze 115 GB |

## 4. Technisch offene Punkte

| Nr. | Punkt | Klärung |
|---|---|---|
| O1 | Amlogic-Startbausteine fehlen, `disk.img` ist ohne sie nicht startfähig | Download D1 und Lizenzprüfung, siehe BOOTLOADER-BAUSTEINE.md |
| O2 | Lizenz der Amlogic-Binärdateien und von `aml_encrypt_g12a` ungeklärt | vor jeder Weitergabe klären |
| O3 | microSD als `mmc 0` in U-Boot nur aus der Reihenfolge im Devicetree abgeleitet | Test B2; sonst `tvs_mmc` anpassen |
| O4 | Laufzeitnachweis des Videodekoders fehlt; HEVC nur in Software; NV12→BGRA in der CPU | Tests V1–V6 |
| O5 | HDMI-CEC braucht eine Einrichtung im System (logische Adresse) | ab Lauf 7 `tvs-cec` und `S09cec`; nicht auf Hardware geprüft (Test E10–E13) |
| O6 | Mindestzähler liegt auf der Karte und ist nicht manipulationsgeschützt | bekannte Einschränkung; kein eFuse, kein OTP |
| O7 | Hat das Board einen SPI-Flash mit Vorrang? | Test B0 |
| O8 | Die Wiedergabe- und Prüfprogrammänderung betrifft auch die Emulatorabbilder (neues Programm, neuer Codepfad aus) | vor einem 0.9.1-Release die QEMU-Abnahmen x86_64 und aarch64 wiederholen |
| O9 | Die Tastenbelegung von `rc-odroid` ist aus dem Emulatorprofil übernommen | Test I1, Profil ergänzen |
| O10 | `tvs-vdec-pruefung` ließ sich ohne Gerät nicht ausführen (kein qemu-user) | läuft auf der Hardware in Test V1 |

## 5. Benötigte Downloads (gesonderte Freigabe)

Siehe BOOTLOADER-BAUSTEINE.md, Abschnitt 6:
- **D1:** Amlogic-FIP für `odroid-c4`; nötig.
- **D2:** Gegenprobe; optional.
- **D3:** `gxlimg`; optional.
- **D4:** H.264- und VP9-Testdateien für Test V3/V4.

## 6. Einkaufsliste (Richtpreise, **ungeprüft**, vor Bestellung prüfen)

| Nr. | Artikel | Zweck | Richtpreis |
|---|---|---|---|
| 1 | Hardkernel ODROID-C4 (4 GB), **ohne** eMMC-Modul | Referenzhardware | 50–75 € |
| 2 | Netzteil 12 V / 2 A, Hohlstecker 5,5/2,1 mm, EU (Hardkernel-Zubehör) | Stromversorgung | 8–15 € |
| 3 | USB-UART-Adapter 3,3 V, passend zur Debug-Leiste (z. B. Hardkernel USB-UART 2 Module Kit; Steckerart vor Kauf prüfen) | serielle Konsole, Pflicht für alle Tests | 8–15 € |
| 4 | 2× microSD 32 GB, A1, Markenware | Systemkarte und Ersatz für Negativtests | 15–25 € |
| 5 | USB-Stick 8–16 GB | Wiederherstellungs- und Aktualisierungsmedium (R1, R4, R5) | 5–10 € |
| 6 | IR-Fernbedienung NEC (Hardkernel ODROID-Fernbedienung, passend zu `rc-odroid`) | Test I1/I2 | 5–8 € |
| 7 | HDMI-Kabel (Standard-HDMI) | Anzeige | 0–8 € (meist vorhanden) |
| 8 | Ethernet-Kabel | Netzwerktest | 0–5 € (meist vorhanden) |
| 9 | microSD-Kartenleser für den PC | Schreiben und Zurücklesen der Karte | 0–10 € (falls nicht vorhanden) |
| 10 | optional: USB-Tastatur | Ersatzeingabe (I4) | vorhanden |
| | **Summe** | | **ca. 90–170 €**, zuzüglich Versand |

Der C4 wird mit Kühlkörper ausgeliefert, nach Herstellerangabe zu prüfen. Ein Gehäuse ist für die Tests nicht nötig.
