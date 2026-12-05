# Entscheidungsvorlage 0.9.1: Bootloader und erster physischer Hardwaretest

Stand 2026-11-30. Grundlagen:
- [Lizenzprüfung](LIZENZPRUEFUNG-BOOTLOADER.md)
- [ODROID-C4-BSP](odroid-c4/README.md)
- lokale Quellprüfung: `nachweise/alternativen-quellpruefung.txt`, `nachweise/rockpro64-quellpruefung.txt`

Dies ist keine Rechtsberatung.

## 1. Kurzfassung

1. **ODROID-C4 ist rechtlich blockiert.** Die Amlogic-Startbausteine haben nur einen Vermerk, der schon die *Nutzung* ohne schriftliche Genehmigung untersagt. Eine Erlaubnis von Amlogic oder Hardkernel ist nicht auffindbar. Das BSP bleibt als Entwicklungsstand erhalten (Lauf 7 bestanden, siehe unten).
2. **Rechtlich klar ohne Vertrag:** Plattformen mit freier Bootkette, RK3399 und Allwinner H6. Raspberry Pi hat eine klare, aber an Raspberry-Pi-Geräte gebundene Binärlizenz.
3. **Empfehlung:** Als erste physische Referenzhardware **Pine64 RockPro64 (RK3399)**:
   - freie Bootkette (U-Boot mit eigener DDR-Initialisierung, TF-A aus Quellen);
   - IR-Empfänger, HDMI-Ton und CEC im Devicetree;
   - Buildroot-Vorlage vorhanden.

   **Preis dafür:** Der Videodekoder ist zustandslos. FFmpeg braucht dafür die freien, aber nicht in FFmpeg aufgenommenen V4L2-Request-Patches.
4. **Parallel:** schriftliche Anfrage an Hardkernel und Amlogic (Entwurf liegt bei, Senden braucht Freigabe). Kommt eine Erlaubnis, wird der C4 wieder zur Option.

## 2. Bootloader-Optionen

| Option | Bootkette | Rechtslage (5 Verwendungsarten) | Stand im Projekt |
|---|---|---|---|
| A: ODROID-C4 mit Amlogic-FIP | BL1 im ROM, BL2/BL30/BL31 von Amlogic, unser U-Boot als BL33 | **ohne schriftliche Erlaubnis keine** der fünf Arten abgedeckt | BSP gebaut, Abbild ohne FIP, nicht startfähig |
| B: RockPro64 (RK3399), frei | BootROM, U-Boot TPL/SPL (GPL, eigene DDR-Init LPDDR4), TF-A BL31 aus Quellen (BSD-3), U-Boot | alle fünf erlaubt unter GPL/BSD (Quellangebot, Vermerke) | nur Quellprüfung; BSP noch nicht begonnen |
| C: Allwinner H6 (Orange Pi 3 / Pine H64), frei | BootROM, U-Boot SPL mit DRAM-Init (GPL), TF-A (BSD-3), optional crust | alle fünf erlaubt unter GPL/BSD | nur Quellprüfung |
| D: Raspberry Pi 4/5 | geschlossene Firmware (Pi 5: im EEPROM), dann U-Boot oder Kernel | erlaubt, aber nur für Raspberry-Pi-Geräte; Binärdatei unverändert; Vermerk beilegen | nur Quellprüfung |

## 3. Technischer Vergleich (Kernel 6.18.7, U-Boot 2026.01, Buildroot 2026.02.3)

| Merkmal | A: ODROID-C4 | B: RockPro64 | C: H6 (Orange Pi 3) | D: Raspberry Pi 4 |
|---|---|---|---|---|
| CPU | 4× A55 | 2× A72 + 4× A53 | 4× A53 | 4× A72 |
| Grafik/Anzeige | DRM meson, HDMI 2.0 | DRM rockchip, dw-hdmi | DRM sun4i, dw-hdmi | DRM vc4 |
| **Videodekoder** | zustandsbehaftet: H.264, VP9, MPEG-2 (staging). **Mit FFmpeg 6.1 nutzbar** | zustandslos: H.264, VP9 (rkvdec), MPEG-2, VP8 (hantro). **Braucht V4L2-Request** | zustandslos: H.264, **HEVC**, MPEG-2, VP8 (cedrus, staging). Braucht V4L2-Request | **keiner** im Mainline-Kernel |
| Ton über HDMI | ja (AXG) | ja (`hdmi_sound` aktiv, i2s2) | im Board-Devicetree **nicht** eingetragen (Lücke) | ja (vc4) |
| IR-Empfänger | ja (meson-ir) | ja (`gpio-ir-receiver`) | ja | **nein** |
| HDMI-CEC | ja | CEC-Pin am HDMI eingetragen (dw-hdmi-cec) | im Board-Devicetree nicht eingetragen | ja (vc4) |
| Netzwerk | 1 Gbit | 1 Gbit (RTL8211F) | 1 Gbit | 1 Gbit |
| Recovery ohne Board-Eingriff | microSD; SPI-Flash vorhanden? (Test B0) | microSD; **SPI-Flash vorhanden, Boot-ROM fragt ihn zuerst** (leer wird übersprungen; Test B0 klärt den Inhalt) | microSD | microSD; EEPROM-Bootloader bleibt unverändert |
| Buildroot-Vorlage | keine (eigenes BSP fertig) | `rockpro64_defconfig` | keine für H6 | `raspberrypi4_64_defconfig` |

### Schlüsselfrage Video

FFmpeg upstream enthält die V4L2-Request-Schnittstelle nicht. Geprüft wurde, ob es `libavcodec/v4l2_request.c` im offiziellen GitHub-Spiegel gibt: HTTP 404. Unser FFmpeg 6.1.5 hat sie auch nicht.

Für B und C gibt es zwei Wege:
- **(a)** die freien Patches von Jonas Karlman (LGPL, seit 2018 in LibreELEC) als Buildroot-Patch für FFmpeg 6.1 übernehmen;
- **(b)** GStreamer `v4l2codecs` verwenden. Das ist ein größerer Umbau der Wiedergabe.

Ohne einen dieser Wege dekodieren B und C in Software. Für 1080p H.264 auf dem A72 der RockPro64 ist das wahrscheinlich machbar, für HEVC nicht. Beides ist zu messen.

## 4. Erwartete Hardwarekosten (Richtwerte, ungeprüft)

| Option | Board | Zubehör | Summe |
|---|---|---|---|
| A: ODROID-C4 | 50–75 € | Netzteil 12 V/2 A, UART 3,3 V, 2× microSD, USB-Stick, NEC-Fernbedienung | ca. 90–170 € |
| **B: RockPro64 4 GB** | **79,99 USD** (Pine64-Listenpreis; Lieferbarkeit in der EU unklar, ein Händler nennt „nur B2B“) | Netzteil 12 V/**5 A**, **Kühlkörper oder Lüfter (Pflicht)**, UART 3,3 V mit **1,5 Mbaud**, 2× microSD, USB-Stick, NEC-Fernbedienung | **ca. 140–200 €** mit Versand/Zoll aus Asien |
| C: Orange Pi 3 (H6) | ca. 40–60 € | ähnlich A | ca. 80–150 € |
| D: Raspberry Pi 4 (4 GB) | ca. 55–65 € | Netzteil USB-C, microSD, **IR-Empfänger-Modul** (GPIO), Gehäuse/Kühlung | ca. 90–130 € |

## 5. Erforderliche Downloads (alle frei lizenziert, trotzdem gesondert freizugeben)

| Option | Download | Lizenz |
|---|---|---|
| B | TF-A v2.14 (Quellarchiv) | BSD-3-Clause |
| B | Arm-GNU-Toolchain für arm-none-eabi (baut die Cortex-M0-Firmware im TF-A) | GPL/LGPL |
| B (Video) | V4L2-Request-Patches für FFmpeg (Kwiboo/LibreELEC) | LGPL-2.1+ |
| B, C (optional) | GStreamer mit `v4l2codecs` | LGPL |
| C | TF-A, optional crust samt or1k-Toolchain | BSD-3, GPL |
| D | `raspberrypi/firmware` | Broadcom-Binärlizenz (Abschnitt 2 der Lizenzprüfung) |
| A | Amlogic-FIP (D1) | **gesperrt** bis zur schriftlichen Erlaubnis |

Linux 6.18.7, U-Boot 2026.01, die Bootlin-Toolchain und alle Systempakete liegen bereits vor.

## 6. Risiken für eine spätere kommerzielle Veröffentlichung

| Risiko | betrifft | Gegenmaßnahme |
|---|---|---|
| Amlogic-Binärdateien ohne Lizenz | A | nur mit Vertrag oder schriftlicher Erlaubnis; sonst Plattform wechseln |
| Binärlizenz an Raspberry-Pi-Geräte gebunden | D | nur für Pi-Produkte; Vermerk beilegen |
| Patentlizenzen für Videoformate (H.264, HEVC; AAC beim Ton) | alle | vor dem Verkauf Patentpools prüfen (z. B. Via LA, Access Advance). Hardware-Dekoder des SoC ändern daran nichts |
| HDMI und HDCP: Logo und Adopter-Vertrag | alle Produkte mit HDMI-Kennzeichnung | prüfen, sobald ein Gerät verkauft werden soll |
| GPL-Pflichten (Kernel, U-Boot, BusyBox) | alle | vollständige Quellen (legal-info) mitliefern oder anbieten; Ablauf aus 0.9.0-beta.1 übernehmen |
| Nicht aufgenommene FFmpeg-Patches | B, C | eigene Pflege; Wechsel auf ein FFmpeg mit Request-API, sobald es das gibt |
| Lieferbarkeit der Referenzhardware (RockPro64 „bis 2027 und darüber hinaus“) | B | Plattform (RK3399) statt Board wählen; zweites RK3399-Board als Ersatz prüfen |
| Projektlizenz fehlt, E-Mail im Impressum fehlt | alle | vor jeder Veröffentlichung festlegen |
| Markennamen („ODROID“, „Raspberry Pi“, „Pine64“) | Werbung | nur beschreibend verwenden |

## 7. Empfohlener erster physischer Hardwaretest

**Board:** Pine64 RockPro64 (4 GB), ohne eMMC-Modul, mit eigener microSD.

**Voraussetzungen (je gesondert freizugeben):**
1. Kauf (Abschnitt 4).
2. Downloads TF-A und arm-none-eabi-Toolchain (Abschnitt 5).
3. BSP `tvsmart_rockpro64_defconfig` nach dem Muster des C4. Aufwand etwa 1–2 Tage.
   - Startumgebung abgeleitet; FIT und dm-verity unverändert.
   - Bootloader ab Sektor 64 (idbloader) und `u-boot.itb`.
   - Die erste Partition liegt deshalb weiter hinten.
4. Schreiben auf die eigene microSD.

**Erster Test (Reihenfolge):**

| Schritt | Prüfung | Bestanden, wenn |
|---|---|---|
| 1 | Board ohne Karte einschalten, UART mit 1.500.000 Baud | Boot-ROM meldet sich, kein Start; das zeigt den Inhalt des SPI-Flashs. Der SPI-Flash wird **nicht** beschrieben |
| 2 | Start von microSD | TPL meldet die DDR-Initialisierung, SPL lädt TF-A und U-Boot. Damit ist die freie Bootkette bewiesen |
| 3 | Signaturprüfung | gültiges FIT startet; manipuliertes, unsigniertes und fremd signiertes nicht (wie QEMU B3) |
| 4 | Anzeige und Fernbedienung | Startbildschirm über HDMI; IR-Tasten bedienen die Oberfläche |
| 5 | Ton | Testton über HDMI |
| 6 | Video | `tvs-vdec-pruefung` Stufe 1 meldet `zustandslos 1`. Danach Messung der Software-Dekodierung (H.264 1080p). Hardware-Dekodierung erst mit Request-API |
| 7 | Recovery | Wiederherstellung aus Partition 6; Karte gezogen, Board wieder wie in Schritt 1 |

**Alternative ohne neuen Kauf:** Erlauben Hardkernel oder Amlogic die Nutzung schriftlich, ist das C4-BSP bis auf das Einsetzen des FIP fertig. Dann gilt der C4-Testplan (B0–D1, E1–E13), und der Videodekoder ist ohne FFmpeg-Patches nutzbar.

## 8. Ergebnis der offline freigegebenen Arbeiten am C4-BSP (heute)

Gebaut wurde Lauf 7, offline aus `d59aef4`, bestanden in 12 Minuten. Die Kernelprüfung mit 36 Pflichtoptionen und 7 Verboten ist bestanden. Das FIT ist gegen den Schlüssel im U-Boot-Devicetree geprüft (`OK`), der Bootloaderbereich ist leer.

| Neu | Inhalt |
|---|---|
| `tvs-cec` | herstellerneutral (Linux CEC-API). Richtet CEC als Wiedergabegerät ein, damit Tasten der Fernseher-Fernbedienung als Eingabe ankommen (`MEDIA_CEC_RC`). Sendet keine Befehle an den Fernseher |
| `S09cec`, `tvs-hw-bericht` (nur C4) | CEC beim Start; Hardwarebericht für die Abnahme (Anzeige, Ton, IR, CEC, Video, Netz, Datenträger, Temperatur) |
| `test/c4-layout.test.js` | Zähler, Bootloader und Partitionen ohne Überschneidung. Speicheradressen der Startkette überschneiden sich nicht. Wiederherstellung schreibt nur Tabelle und Partitionen |
| Testplan E1–E13 | HDMI, Hotplug, Modusauswahl, Ton, IR-Protokoll, Reichweite, CEC einschließlich Negativfällen |

| Messwert Lauf 7 | Wert |
|---|---|
| Kernel `Image` | 22.304.776 B, gzip 8.696.481 B |
| `tvs.itb` | 8.750.582 B (Grenze 14 MiB) |
| `disk.img` | 250.609.664 B, SHA-256 `cc8cde86…` |
| `installation.img` | 155.189.248 B, SHA-256 `eaa15b3b…` |
| Quelltests | `npm test` 402/402 |
| VHDX | 103,06 GB (Grenze 115 GB) |

Release 0.9.0-beta.1 und Tag `v0.9.0-beta.1` sind unverändert.
