# RockPro64 (RK3399): Board-Support-Paket (0.9.1, M2), Stand 2026-12-01

Die RockPro64 ist der bevorzugte Kandidat für den ersten physischen Hardware-Piloten. Sie ist Referenzhardware, ein Testgerät und kein Fernseher. Boardanteile liegen nur in `os/br2-external/board/tvsmart-rockpro64/` und `configs/tvsmart_rockpro64_defconfig`. Gemeinsame ARM64-Teile liegen in `board/tvsmart-arm64-gemeinsam/`. Der universelle Kern bleibt herstellerneutral, ein Test prüft das.

## 1. Bootkette: Herkunft und Lizenz jeder Komponente

| Stufe | Komponente | Herkunft | Lizenz | Proprietäre Abhängigkeit | Stand im Bau |
|---|---|---|---|---|---|
| BL1 | Boot-ROM im SoC | Rockchip, fest im Chip | – | wird nicht verbreitet | – |
| TPL | U-Boot 2026.01 TPL, DDR-Initialisierung `RAM_ROCKCHIP_LPDDR4` | `u-boot-2026.01.tar.bz2` (sha256 `b60d5865…`) | GPL-2.0+ | **keine**: `ROCKCHIP_EXTERNAL_TPL` aus, kein `rkbin` im Downloadordner und im Bauprotokoll | **gebaut** |
| SPL | U-Boot 2026.01 SPL | wie oben | GPL-2.0+ | keine | **gebaut** |
| BL31 | TF-A v2.14 `PLAT=rk3399`, dazu die Cortex-M0-Firmware aus den TF-A-Quellen | `git.trustedfirmware.org`, Buildroot-Prüfsumme `6fd749e5…` (`arm-trusted-firmware-v2.14-git4.tar.gz`) | BSD-3-Clause | keine. `hdcp.bin` (einziges Binärteil im TF-A-Baum) bleibt ausgeschlossen, geprüft bei jedem Bau. Die M0-Firmware baut eine eigene arm-none-eabi aus GCC 14.3.0/binutils 2.44 (Variante B); sie gelangt nicht ins Abbild | **gebaut** (ab 0.9.1, `BL31-GSTREAMER.md`) |
| BL33 | U-Boot 2026.01 mit fester Startumgebung und Prüfschlüssel | wie oben, dazu `tvsmart.env` (abgeleitet) und `tvs-start-schluessel.dtsi` (öffentlicher Testschlüssel) | GPL-2.0+ | keine | **gebaut** |
| OS | Linux 6.18.7, BusyBox, TV-SMARTTV | wie Emulatorprofil | GPL-2.0, LGPL, MIT u. a. (legal-info) | keine | **gebaut** |

**Kein binärer DDR-Initialisierer, geprüft bei jedem Bau** (`post-image.sh`): Die Zusammensetzung von `idbloader.img` ist vollständig erklärt:
- 2.048 B Kopf von `mkimage -T rksd`;
- der TPL aus dem eigenen Bau, dessen erste 4 Byte `mkimage` durch die SoC-Kennung `RK33` ersetzt;
- Nullen;
- der SPL aus dem eigenen Bau;
- Nullen.

Jedes andere Byte bricht den Bau ab. Die binman-Karte `simple-bin.map` zeigt nur `mkimage`, `u-boot-tpl` und `u-boot-spl`, keinen Eintrag `rockchip-tpl` (`nachweise/bootkette.txt`).

## 2. microSD-Aufbau (offline geprüft)

| Bereich | Inhalt | Prüfung |
|---|---|---|
| Sektor 0 | MBR (Partitionstabelle) | Kennung 55AA |
| 32 KiB (Sektor 64) | `idbloader.img` 194.560 B (TPL+SPL), wird vom Boot-ROM geladen | bytegleich |
| 3 MiB, 3,5 MiB | Mindestzähler (Anti-Rollback), zwei Kopien | bytegleich |
| 8 MiB (Sektor 0x4000) | `u-boot.itb` 1.199.104 B (TF-A BL31 + U-Boot), wird vom SPL geladen (`CONFIG_SYS_MMCSD_RAW_MODE_U_BOOT_SECTOR=0x4000`) | bytegleich, endet vor 16 MiB |
| ab 16 MiB (Sektor 32768) | 1 Steuerung, 2 System A, 3 System B, 5 Daten, 6 Wiederherstellung | erste Partition bei 32768 |
| alle Lücken | – | leer (Nullen) |

Keine Überschneidung mit der Partitionstabelle: Die Bootloader stehen hinter Sektor 0 und vor der ersten Partition. Wiederherstellung und Installation schreiben nur Bytes 440–511 von Sektor 0 und die Partitionen, nie den Bootloaderbereich.

**A/B, Signaturen, Recovery:**
- Startlogik wie im Emulator: abgeleitet, gleiche Skriptnamen, ein Test prüft das.
- FIT RSA-3072 gegen den Schlüssel im U-Boot-Devicetree geprüft (`Verified OK`).
- System- und Wiederherstellungsslot je 8.940.914 B FIT, unter der Grenze von 14 MiB.

## 3. Bootpriorität und Schutz der vorhandenen Board-Firmware

| Punkt | Befund | Maßnahme |
|---|---|---|
| Boot-ROM-Reihenfolge RK3399 | SPI-NOR, dann eMMC, dann microSD (Pine64-Doku); leere Geräte werden übersprungen | – |
| SPI-Flash der RockPro64 | Er ist vorhanden; ob er bei Lieferung beschrieben ist, ist unbekannt | **Test B0:** ohne Karte einschalten und die serielle Ausgabe lesen. Liegt ein Bootloader im SPI, startet ohne Eingriff nicht unsere Karte |
| SPI-Boot abschalten ohne Schreiben | Laut Pine64-Doku startet die Platine von SD statt SPI, wenn man beim Einschalten Pin 23 (SPI-CLK) und Pin 25 (GND) der Pi-2-Leiste brückt | nur für Test B0b, mit gesonderter Zustimmung; **der SPI-Flash wird nie beschrieben oder gelöscht** |
| eMMC | Steckmodul, wird nicht gekauft; Steckbrücke SW4 schaltet eMMC ab | – |
| Linux | `sdhci` (eMMC) und `spi1` (SPI-Flash) im Devicetree abgeschaltet; `SPI_ROCKCHIP`, `MTD`, eFuse/OTP-Treiber und `/dev/mem` aus | `post-build.sh` und Test prüfen das |
| U-Boot | Umgebung nirgends gespeichert (`ENV_IS_NOWHERE`, nicht im SPI); keine Befehle `sf`, `spi`, `dfu`, `rockusb`, `ums`, kein Netzstart | Test prüft das Fragment, Nachweis aus `.config` |

## 4. Bau (offline) und Ergebnisse

**Aktueller Stand, 2026-12-01:**
- Vollständige Bootkette mit TF-A BL31 aus Quellen und GStreamer-Request-Adapter, gebaut aus `8ea1da7`.
- Lauf 9 und Lauf 10 (anderer Ordner, andere Pfadlänge) sind bytegleich.
- Prüfsummen, Lizenzbewertung, Größen und Speicher stehen in **`BL31-GSTREAMER.md`**.
- Kein Hardwarestart.

Die folgenden Angaben beschreiben den früheren Stand **ohne BL31** (Lauf 1–5):

Gebaut aus Git-Export `25da618`, ohne Netz (Proxy ins Leere), `make source` vollständig. Einzige Abweichung von der defconfig, im Bauskript dokumentiert: **TF-A abgeschaltet**, binman darf BL31 fehlen lassen (`BINMAN_ALLOW_MISSING=1`). binman meldet `atf-bl31` als fehlend; `u-boot.itb` ist damit **nicht startfähig**.

| Lauf | Ergebnis | Ursache, Abhilfe |
|---|---|---|
| 1 | Fehler | Bauskript ohne `TVS_MEDIEN_QUELLE` (Testmedien); ergänzt |
| 2 | Fehler | Prüfung verlangte `MEDIA_CONTROLLER_REQUEST_API`, eine Option, die es in 6.18 nicht mehr gibt. Die Request-API kommt immer mit `MEDIA_CONTROLLER`; Prüfung angepasst |
| 3 | Fehler | idbloader-Prüfung: TPL-Anfang durch `RK33` ersetzt (mkimage). Prüfung erklärt jetzt die ganze Datei |
| **4** | **bestanden** | alle Pflichtoptionen, Bootkette und microSD-Aufbau geprüft |
| 5 | **Wiederholung bestanden** | U-Boot und Oberfläche neu gebaut, alle Abbilder neu erzeugt. Alle 10 Ergebnisdateien sind bytegleich mit Lauf 4 (`nachweise/wiederholung.txt`). Kernel und übrige Pakete wurden **nicht** neu gebaut; ein vollständiger Zweitbau in einem zweiten Ordner fehlt, weil der Speicher nicht reicht (VHDX 110,89 GB) |

| Datei | Bytes | SHA-256 (Anfang) |
|---|---|---|
| `disk.img` (microSD, ohne BL31) | 263.192.576 | `a1750cad…` |
| `idbloader.img` (TPL+SPL) | 194.560 | `678e08a6…` |
| `u-boot.itb` (ohne BL31) | 1.037.312 | `d6e44735…` |
| `installation.img` (USB-Stick) | 155.189.248 | `cfb9b110…` |
| `system.img` | 100.663.296 | `145f84e6…` |
| `wiederherstellung.img` | 25.165.824 | `fdbb0fa5…` |
| `tvs.itb` (FIT, signiert) | 8.940.914 | `218ca1f8…` |
| Kernel `Image` | 23.097.352 (gzip 8.873.544) | `75e1ac67…` |
| `rootfs.ext2` | 83.886.080 (belegt 36.180 KiB) | `e817f6c4…` |

**Größen:**
- Bootloader zusammen 1,23 MB (idbloader und u-boot.itb). Mit TF-A wird `u-boot.itb` größer; Platz bis 16 MiB ist da.
- Betriebssystem je Slot 96 MiB: Dateisystem 80 MiB, davon 35,3 MiB belegt, dazu das FIT mit 8,9 MB.

**Speicher:**
- Bauordner 6,75 GB.
- **VHDX 110,80 GB** bei einer Grenze von 115 GB: Weitere vollständige Bauten gehen erst nach einer Bereinigung, siehe Freigaben.
- **Nachtrag 2026-12-01:** Bereinigung und Kompaktierung sind erledigt, die VHDX misst jetzt 49,28 GB (Linux belegt 44,6 GB). Nachweise in `docs/nachweise/0.9.1/speicher/ERGEBNIS.md`.

## 5. Tests

| Prüfung | Ergebnis |
|---|---|
| `npm test` | 411/411 (Stand 0.9.1 mit BL31 und GStreamer) |
| Kernelprüfung (44 Pflichtoptionen, 8 Verbote) | bestanden |
| Bootkette (TPL/SPL aus Quellen, kein externes TPL, `u-boot.itb`-Sektor, Schlüssel, FIT-Signatur) | bestanden |
| microSD-Aufbau (Offsets, Lücken, Zähler, Partitionen, keine Überschneidung) | bestanden |
| Wiederherstellung und Installationsmedium gebaut, Rolle und Signatur geprüft | bestanden |
| Emulation | **nicht möglich**: QEMU hat kein RK3399-Maschinenmodell, und `qemu-user` fehlt in der Bau-Distribution |

## 6. Noch fehlende Hardware-Nachweise

| Nr. | Nachweis |
|---|---|
| B0 | Inhalt des SPI-Flashs und Verhalten des Boot-ROM ohne Karte (seriell 1.500.000 Baud) |
| B1 | TPL meldet die erfolgreiche LPDDR4-Initialisierung aus Quellen. Das ist der Kernnachweis der freien Bootkette |
| B2 | SPL lädt TF-A BL31 und U-Boot von 8 MiB (BL31 gebaut, `NOTICE:  BL31: v2.14.0(release):v2.14` erwartet) |
| B3 | microSD ist `mmc 1` in U-Boot, `TVS-UBOOT ziel=A` |
| B4–B6 | Signaturprüfung (gültig, manipuliert, unsigniert, fremd), Anti-Rollback, dm-verity |
| A/T/I/N | Bild über HDMI, Ton über `hdmisound`, IR mit `rc-odroid`, CEC (`tvs-cec`), Ethernet |
| RV1–RV4 | Video: Request-API-Geräte, Software-Grundwert, Hardware über den eingebauten GStreamer-Adapter (`VIDEOPFADE.md`) |
| R1–R6 | A/B-Aktualisierung, Rückfall, Watchdog, Wiederherstellung, Installation vom USB-Stick, Unberührtheit |
| D1 | 12-h-Dauerlauf mit Temperatur und Lüfter |

## 7. Benötigte Downloads (Quelle, Lizenz, Version, Prüfsumme, Größe), jeweils freizugeben

**Stand 2026-12-01:**
- R1, R3 und R4 sind freigegeben, geladen und geprüft.
- R2 ist **nicht** freigegeben und wird nicht gebraucht (Variante B).
- Die Tabelle zeigt den Stand der Anfrage.

| Nr. | Download | Lizenz | Version, Prüfsumme | Größe |
|---|---|---|---|---|
| R1 | TF-A (Git-Tag v2.14, Buildroot erzeugt `arm-trusted-firmware-v2.14-git4.tar.gz`) | BSD-3-Clause | sha256 `6fd749e53c455aec3418288630544e7552bbffab4442ddc48b20ebef9aee87ff` (Buildroot `board/pine64/rockpro64/patches`) | Git-Klon, geschätzt 20–40 MB, vorab nicht exakt bestimmbar |
| R2 | Arm GNU Toolchain 13.2.rel1 x86_64 arm-none-eabi | GPL-3.0+ (GCC), weitere freie Lizenzen im Archiv | sha256 `6cd1bbc1d9ae57312bcd169ae283153a9572bd6a8e4eeae2fedfbc33b115fdbb` | **179.347.712 B** (HEAD-Abfrage), entpackt geschätzt 0,8–1 GB |
| R3 (Video, Weg A) | gstreamer, gst-plugins-base, gst-plugins-bad 1.24.13 | LGPL-2.0+ | Prüfsummen in Buildroot | 1.876.964 + 2.468.556 + 7.095.312 B |
| R4 (Video, Weg A) | libglib2, eudev 3.2.14, libgudev 238 und weitere Abhängigkeiten | LGPL/GPL | Prüfsummen in Buildroot | geschätzt 10–15 MB |

Der Speicherbedarf beim Bau mit R1 und R2 beträgt geschätzt 1,5 GB zusätzlich (Toolchain entpackt, TF-A-Bau).

## 8. Einkaufsliste (Richtpreise, ungeprüft)

| Nr. | Artikel | Zweck | Richtpreis |
|---|---|---|---|
| 1 | Pine64 RockPro64, 4 GB, **ohne** eMMC-Modul | Referenzhardware | 79,99 USD (Pine64-Listenpreis; Lieferbarkeit in der EU unklar) |
| 2 | Netzteil 12 V / 5 A, Hohlstecker 5,5/2,1 mm (Pine64-Zubehör) | Strom | 15–20 € |
| 3 | Kühlkörper oder Lüfter für RK3399 (Pine64-Zubehör) | **Pflicht**, der RK3399 drosselt sonst | 5–15 € |
| 4 | USB-UART-Adapter 3,3 V, **1,5 Mbaud** (z. B. CP2102N oder FT232R) und Dupont-Kabel | serielle Konsole, Pflicht für B0–B6 | 8–15 € |
| 5 | 2× microSD 32 GB, A1, Markenware | System und Negativtests | 15–25 € |
| 6 | USB-Stick 8–16 GB | Wiederherstellung und Aktualisierung (R1, R4, R5) | 5–10 € |
| 7 | NEC-IR-Fernbedienung (ODROID-Fernbedienung, passend zu `rc-odroid`) | I1/I2 | 5–8 € |
| 8 | HDMI-Kabel, Ethernet-Kabel, microSD-Kartenleser | Anzeige, Netz, Schreiben/Zurücklesen | falls nicht vorhanden |
| | **Summe** | | **ca. 140–200 €** mit Versand und Zoll |

## 9. Benötigte weitere Freigaben

Erledigt sind die Downloads R1, R3 und R4, Variante B und der Einbau des GStreamer-Adapters.

1. **Speicher:** Die VHDX liegt bei 93,45 GiB, die Grenze bei 115 GB, die Abbruchschwelle des Bauskripts bei 100 GB. Vor einem weiteren Laufpaar alte Ordner bereinigen, mit Archiv, Probe und geprüfter Pfadliste nach den Löschregeln. Kandidaten (`BL31-GSTREAMER.md`, Abschnitt 7):
   - Lauf 6 bis 8;
   - `probe-m0`;
   - ältere Quellexporte.
2. **Kauf** der Einkaufsliste.
3. **Schreiben** von `disk.img` (mit BL31, sha256 `d47b79f3…`) auf die eigene microSD.
4. **Test B0b:** Brücke Pin 23/25 nur, wenn der SPI-Flash beschrieben ist; der SPI-Flash wird dabei nicht verändert.

Nicht nötig sind ein produktiver Schlüssel, ein Push, ein Merge oder ein Tag.
