# Lizenzprüfung: Bootloader-Komponenten der Referenzhardware

Stand 2026-11-30, Abschnitt 3a ergänzt am 2026-12-01. Dies ist **keine Rechtsberatung**. Festgehalten sind der tatsächliche Wortlaut der Lizenzdateien und der Stand der Suche. Eine Erlaubnis wird nicht schon deshalb angenommen, weil Dateien öffentlich verfügbar sind.

## 1. Amlogic-Startbausteine (ODROID-C4: BL2, BL30/BL301, BL31, DDR-Firmware, `aml_encrypt_g12a`)

### Gefundene Lizenztexte und Hinweise

| Quelle | Befund |
|---|---|
| `LibreELEC/amlogic-boot-fip`, Datei `LICENSE`, Commit `c592f26` (per GitHub-API gelesen) | Amlogic-Vermerk von 2018. Der Inhalt ist „Amlogic confidential“ und wird nur unter einer Softwarelizenzvereinbarung (SLA) mit Amlogic bereitgestellt. Weitergabe und Nutzung, mit oder ohne Änderung, sind ohne vorherige schriftliche Genehmigung von Amlogic untersagt |
| `hardkernel/u-boot`, Zweig `odroidg12-v2015.01`, Ordner `fip/g12a` | dieselben Dateiarten (`bl2.bin` mit 52.480 B weicht in der Größe von LibreELEC ab, dort 52.992 B). **Keine Lizenzdatei für die Binärdateien.** `Licenses/` enthält nur die üblichen U-Boot-Lizenzen (GPL, BSD …); sie gelten für den U-Boot-Quellcode, nicht für die Amlogic-Binärdateien |
| Buildroot 2026.02.3, Paket `amlogic-boot-fip` (lokal) | `LICENSE = PROPRIETARY`, `REDISTRIBUTE = NO` |
| Buildroot-Mailingliste 2022 (Prüfung dieses Pakets) | Die Prüfer lesen dieselbe `LICENSE` als Verbot von Weitergabe und Nutzung ohne Genehmigung und nennen das ein großes Hindernis. Das Paket wurde mit „keine Weitergabe“ aufgenommen |
| U-Boot-Doku 2026.01 | „Amlogic does not provide sources for the firmware and tools“; verweist auf die LibreELEC-Sammlung, ohne Lizenzaussage |

**Nicht gefunden:** eine ausdrückliche Nutzungs- oder Weitergabeerlaubnis von Amlogic oder Hardkernel für diese Dateien, weder in den Repositorys noch in der Doku oder den durchsuchten öffentlichen Diskussionen.

**Grenzen der Suche:**
- Ich habe weder Amlogic noch Hardkernel angefragt.
- Hardkernel-Wiki und -Forum sind nicht vollständig durchsucht.
- Eine nicht öffentliche SLA zwischen Amlogic und Hardkernel kann bestehen. Sie würde TV-SMARTTV aber nicht berechtigen.

### Bewertung je Verwendungsart (Wortlaut der `LICENSE`)

| Verwendung | Erlaubt? | Begründung |
|---|---|---|
| 1. Interne Entwicklung (Bau eines Abbilds im Projekt) | **nicht ausdrücklich erlaubt** | Der Vermerk untersagt schon die Nutzung ohne SLA oder schriftliche Genehmigung |
| 2. Private Hardwaretests (eigenes Board, eigene Karte) | **nicht ausdrücklich erlaubt** | wie 1: Auch das Ausführen ist Nutzung |
| 3. Weitergabe als fertiges Betriebssystemabbild | **untersagt** | Ein Abbild mit FIP verbreitet die Binärdateien |
| 4. Kommerzielle Verwendung | **untersagt** ohne Vertrag | wie 3, zusätzlich ohne jede Lizenzgrundlage |
| 5. Weitergabe zusammen mit Hardware | **untersagt** ohne Vertrag | gilt auch, wenn das Board selbst gekauft ist |

**Folge:** Der C4-Pfad ist nur mit einer **schriftlichen Erlaubnis** rechtlich abgesichert, von Amlogic oder über Hardkernel mit nachweisbarem Recht zur Unterlizenzierung. Ein Anfrageentwurf steht in Abschnitt 4. Das Senden ist eine Nachricht nach außen und braucht deine Freigabe.

## 2. Raspberry Pi (Vergleich): Firmware von Broadcom und Raspberry Pi Ltd

Wortlaut `raspberrypi/firmware`, `boot/LICENCE.broadcom` (per GitHub-API gelesen): Weitergabe und Nutzung in Binärform ohne Änderung sind erlaubt, wenn
- die Software nur zum Entwickeln für, Betreiben oder Nutzen eines Raspberry-Pi-Geräts dient (oder eines autorisierten Derivats über den element14-Customization-Service);
- der Copyright-Vermerk und der Haftungsausschluss beiliegen;
- der Name Broadcom nicht zur Werbung benutzt wird.

| Verwendung | Erlaubt? |
|---|---|
| 1. Interne Entwicklung | ja, für Raspberry-Pi-Geräte |
| 2. Private Hardwaretests | ja |
| 3. Weitergabe als Abbild | ja, unverändert, mit Vermerk, nur für Raspberry-Pi-Geräte |
| 4. Kommerziell | Der Text schließt es nicht aus; Bedingung bleibt die Bindung an Raspberry-Pi-Geräte |
| 5. Mit Hardware | ja, wenn die Hardware ein Raspberry Pi ist |

Die Lizenz ist klar, die Firmware aber geschlossen. Beim Pi 5 liegt der Bootloader im EEPROM des Boards. Wichtig: Kernel 6.18.7 enthält **keinen** Hardware-Videodekoder für Pi 4/5, und die Boards haben keinen IR-Empfänger.

## 3. Freie Bootketten (ohne Hersteller-Binärdateien)

| Plattform | Bausteine | Lizenzen | Nachweis (lokal) |
|---|---|---|---|
| **Rockchip RK3399** (RockPro64) | U-Boot TPL mit eigener DDR-Initialisierung (`CONFIG_RAM_ROCKCHIP_LPDDR4`), SPL, TF-A BL31 aus Quellen (`PLAT=rk3399`, mit Cortex-M0-Firmware aus Quellen), U-Boot | GPL-2.0+ (U-Boot), BSD-3-Clause (TF-A) | U-Boot `rockpro64-rk3399_defconfig`: `CONFIG_TPL=y`, `RAM_ROCKCHIP_LPDDR4`, kein externes TPL. Buildroot `rockpro64_defconfig`: TF-A v2.14 aus Quellen, kein `rkbin` |
| **Allwinner H6** (Orange Pi 3, Pine H64) | U-Boot SPL mit eigener DRAM-Initialisierung, TF-A BL31, optional `crust` (SCP) | GPL-2.0+, BSD-3-Clause | U-Boot-Doku: „Allwinner support is fully mainlined“; `crust` ist optional |
| Rockchip RK3568/RK3588 | DDR-Initialisierung nur als `rkbin`-Binärdatei | `rkbin`: Buildroot `PROPRIETARY` | U-Boot-Doku 2026.01 nennt `ROCKCHIP_TPL` aus `rkbin` |

Für RK3399 und H6 gilt in allen fünf Verwendungsarten: erlaubt unter den Bedingungen von GPL und BSD, also Quellangebot für GPL-Teile und Lizenzvermerke. Dafür ist kein gesonderter Vertrag nötig. Das Boot-ROM im SoC wird nicht verbreitet.

**Einschränkungen:**
- Die offene DDR-Initialisierung des RK3399 hatte bei einzelnen LPDDR4-Bausteinen Probleme (Mailingliste 2022). Für die RockPro64 ist sie die Vorgabe in U-Boot 2026.01. Belegt ist das nur durch die Konfiguration, ein Lauf auf Hardware fehlt.
- Bei der Orange Pi 3 schaltet TF-A PMIC-Ausgänge ein, das störte den Ethernet-PHY (Patch im Devicetree bekannt).

## 3a. RockPro64: TF-A v2.14, arm-none-eabi-Werkzeuge und GStreamer (geprüft 2026-12-01, nach Download)

Grundlage: die Downloads R1, R3 und R4 nach Freigabe vom 2026-12-01. Alle über Buildroot mit Prüfsummenzwang und ohne Ausweichserver (`BR2_BACKUP_SITE` leer). Die Prüfskripte und ihre Ausgaben liegen in `rockpro64/nachweise/bl31/`.

### TF-A v2.14 (R1)

| Punkt | Befund |
|---|---|
| Herkunft | Git-Klon von `https://git.trustedfirmware.org/TF-A/trusted-firmware-a.git`, Tag `v2.14`. Buildroot erzeugt daraus `arm-trusted-firmware-v2.14-git4.tar.gz` mit 12.230.586 B und sha256 `6fd749e5…87ff`, gleich der Prüfsumme in Buildroot |
| Version | `VERSION_MAJOR 2`, `MINOR 14`, `PATCH 0` |
| Lizenz | `docs/license.rst`: BSD-3-Clause. Alle 181 SPDX-Kennungen unter `plat/rockchip` lauten `BSD-3-Clause` |
| Binärdateien im Baum | 63 Nicht-Textdateien. 62 davon sind Bilder der Dokumentation (png, jpg, svg u. a.). **Einzige echte Binärdatei: `plat/rockchip/rk3399/drivers/dp/hdcp.bin` (864 B)**. Ohne Quelltext und ohne eigene Lizenzangabe; die Herkunft ist damit rechtlich ungeklärt |
| Gelangt `hdcp.bin` in BL31? | **Nein.** `platform.mk` bindet die Datei und `cdn_dp.c` nur mit `PLAT_RK_DP_HDCP` ein. Weder die defconfig noch Buildroot setzen diesen Schalter. Nachgeprüft: kein `cdn_dp` und kein `hdcp.bin` im Bauprotokoll, null Treffer für „hdcp“ in `bl31.elf`. `post-image.sh` bricht den Bau ab, sobald „hdcp“ in `bl31.elf` steht |
| Folge | DisplayPort-HDCP im TF-A fehlt. Für TV-SMARTTV ist das ohne Belang, weil die RockPro64 HDMI nutzt und kein HDCP-Schlüssel verarbeitet wird |
| Cortex-M0-Firmware | aus den TF-A-Quellen (`plat/rockchip/rk3399/drivers/m0`, BSD-3-Clause), gebaut mit `-nostdlib`. Sie bindet nur eigene Kopfdateien ein, keine C-Bibliothek und kein libgcc. Beide Teile (`rk3399m0.bin` 784 B, `rk3399m0pmu.bin` 576 B) stecken Byte für Byte in `bl31.elf` |

### arm-none-eabi-Werkzeuge (Variante B, kein Download)

- gcc 14.3.0 und binutils 2.44 aus den schon vorhandenen Quellarchiven, sha512 wie in Buildroot.
- gmp 6.3.0, mpfr 4.1.1 und mpc 1.3.1 über die Buildroot-Hostpakete.
- Lizenzen: GPL-3.0+ (GCC, binutils), LGPL-3.0+ (gmp, mpfr, mpc).
- Es sind reine Bauwerkzeuge. Sie gelangen nicht ins Abbild, und in die M0-Firmware wird kein Laufzeitteil von GCC gelinkt. Daraus entsteht keine Weitergabepflicht für das Abbild.
- **Das Arm-Binärpaket (R2) wurde weder heruntergeladen noch verwendet.**

### GStreamer-Weg (R3/R4)

| Paket | Version | Lizenz | im Abbild |
|---|---|---|---|
| gstreamer | 1.24.13 | LGPL-2.1+ | ja (Bibliotheken, Kernelemente) |
| gst-plugins-base | 1.24.13 | LGPL-2.1+ | ja (app, videoconvertscale, Bibliotheken app/video) |
| gst-plugins-bad | 1.24.13 | LGPL-2.0+ | nur v4l2codecs und videoparsers |
| glib | 2.86.5 | LGPL-2.1+ | ja |
| eudev | 3.2.14 | GPL-2.0+ (udevd, Werkzeuge), LGPL-2.1+ (libudev) | ja |
| libgudev | 238 | LGPL-2.1+ | ja |
| gperf | 3.3 | GPL-3.0+ | nein (nur Bauwerkzeug) |
| libxcrypt | 4.5.2 | LGPL-2.1+ | nein (nur Host, für `host-mkpasswd`) |

**Weitergabepflichten beim Verteilen eines Abbilds:**
1. Lizenztexte beilegen und den vollständigen Quelltext anbieten, für die GPL- und LGPL-Teile in genau der verwendeten Version. Buildroot `legal-info` erzeugt beides (Manifest, Lizenztexte, Quellarchive).
2. Die Oberfläche (Projektlizenz) bindet GStreamer, glib und FFmpeg nur dynamisch. Damit bleiben die LGPL-Bibliotheken austauschbar. Die Lizenzbedingungen des Projekts dürfen das Ändern dieser Bibliotheken und das dafür nötige Untersuchen nicht verbieten (LGPL-2.1 §6).
3. eudev ist GPL-2.0+. Es wird als eigenständiges Programm ausgeliefert und nicht mit der Oberfläche gelinkt.
4. Nicht aktiviert: gst-plugins-ugly, gst-libav und Plugins mit Patentlizenzhinweis.
5. **Offener Punkt, nicht urheberrechtlich:** Für H.264 können Patentpools Lizenzgebühren für Geräte verlangen. Das gilt unabhängig davon, ob in Software (FFmpeg) oder in Hardware dekodiert wird. Vor einer kommerziellen Verteilung ist das gesondert zu prüfen.

### Bewertung je Verwendungsart (RockPro64-Bootkette mit BL31)

Erlaubt in allen fünf Verwendungsarten aus Abschnitt 1, unter den Bedingungen von BSD-3-Clause, GPL und LGPL:
- Lizenzvermerke beilegen;
- Quellangebot für GPL- und LGPL-Teile.

Voraussetzung: `hdcp.bin` bleibt ausgeschlossen. Ein Bau mit `PLAT_RK_DP_HDCP` wäre wieder zu prüfen und braucht deine Entscheidung.

## 4. Entwurf einer Anfrage (nicht gesendet)

> Betreff: Erlaubnis zur Nutzung der G12A/SM1-Bootloader-Binärdateien (ODROID-C4) in einem Open-Source-Betriebssystem
>
> Wir entwickeln TV-SMARTTV, ein herstellerneutrales TV-Betriebssystem, und möchten auf dem ODROID-C4 die Startbausteine BL2, BL30, BL301, BL31, die DDR-Firmware und das Verpackungswerkzeug verwenden. Die `LICENSE` der verbreiteten Sammlung untersagt Nutzung und Weitergabe ohne schriftliche Genehmigung.
>
> Wir bitten um schriftliche Auskunft, ob und unter welchen Bedingungen erlaubt sind:
> 1. interne Entwicklung;
> 2. private Hardwaretests;
> 3. Weitergabe als fertiges Abbild;
> 4. kommerzielle Verwendung;
> 5. Weitergabe zusammen mit Hardware.
>
> [Absenderangaben lokal ergänzen — bewusst nicht im öffentlichen Quellcode]

Mögliche Empfänger: Hardkernel (Kontakt laut Website) und Amlogic (Ansprechpartner unbekannt). Gesendet wird erst nach deiner Freigabe.

## Quellen

- LibreELEC amlogic-boot-fip, `LICENSE` @ `c592f26`: https://github.com/LibreELEC/amlogic-boot-fip
- Hardkernel u-boot, `odroidg12-v2015.01`, `fip/g12a`: https://github.com/hardkernel/u-boot
- Raspberry Pi firmware, `boot/LICENCE.broadcom`: https://github.com/raspberrypi/firmware
- Buildroot-Diskussion 2022: https://lore.kernel.org/all/20220122160914.7e4cc513@windsurf/ und https://lore.kernel.org/all/20220122143327.7d1a1cf7@windsurf/t/
- U-Boot-Doku Amlogic FIP: https://docs.u-boot.org/en/latest/board/amlogic/pre-generated-fip.html
- U-Boot-Doku sunxi: https://docs.u-boot-project.org/en/latest/board/allwinner/sunxi.html
- RK3399-DDR-Initialisierung (Mailingliste 2022): https://lore.kernel.org/all/YquBUfkaScI2txiA@google.com/T/
- Lokale Quellprüfung: `nachweise/alternativen-quellpruefung.txt`, `nachweise/rockpro64-quellpruefung.txt`
