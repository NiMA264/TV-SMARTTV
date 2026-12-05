# Hardwareempfehlung: erste ARM-Referenzplattform für 0.9.0 (Stand 2026-11-27)

**Nur Vorbereitung: nichts bestellt, nichts geflasht, keine Hardware verändert.**

Die Plattform bleibt herstellerunabhängig; die Referenzplatine ist ein Profil neben anderen, kein Sonderweg im Kern.

## Quellen

- **[Linux]** Linux 6.18.7, Quellbaum des eigenen Baus: Devicetrees unter `arch/arm64/boot/dts/` und Treiber unter `drivers/`. Ausgelesen mit `E:\DevTools\tvsmart-arbeit\p5-hw-quellen.sh` und `p5-hw-boards.sh`, Ausgaben in `p5-hw-quellen.txt` und `p5-hw-boards.txt`.
- **[UB]** U-Boot 2026.01, Quellbaum des eigenen Baus:
  - `configs/`
  - `doc/board/amlogic/` (u. a. `boot-flow.rst`, `pre-generated-fip.rst`, Boardseiten)
  - `doc/board/allwinner/sunxi.rst`
  - `doc/board/rockchip/rockchip.rst`
  - `doc/board/broadcom/raspberrypi.rst`
- **Preise** aus einer Websuche am 2026-11-27 bei Händlerseiten. Die Angaben schwanken stark und sind teils veraltet. Sie sind **Richtwerte**, beim Händler nicht bestätigt:
  - [Amazon ODROID-C4](https://www.amazon.com/dp/B088CYXK6W)
  - [ODROID Magazine](https://magazine.odroid.com/article/introducing-the-new-odroid-c4-a-new-generation-single-board-computer/)
  - [LinuxGizmos C4](https://linuxgizmos.com/odroid-c4-could-be-the-odroid-youre-looking-for/)
  - [Libre Computer Le Potato](https://libre.computer/products/aml-s905x-cc/)
  - [Newegg Le Potato](https://www.newegg.com/p/1WK-01B3-00094)
  - [BPI-Shop M5](https://www.bpi-shop.com/products/banana-pi-bpi-m5.html)
  - [Khadas VIM3L](https://www.khadas.com/product-page/vim3l-bare-board)
  - [Amazon Orange Pi 3 LTS](https://www.amazon.com/Orange-Pi-Allwinner-Computer-Android/dp/B0B9BL84C6)
  - [LinuxGizmos Orange Pi 3 LTS](https://linuxgizmos.com/orange-pi-3-slims-down-in-new-lts-version/)
  - [Ameridroid Radxa Zero 3W](https://ameridroid.com/products/radxa-zero-3w)
  - [sbc.compare](https://sbc.compare/radxa-zero-3w)

„Belegt“ heißt unten: im Hauptzweig der genannten Quellbäume vorhanden. **Nicht** gemeint ist, dass es auf dem Gerät geprüft ist.

## Anforderungen und Vergleich

| Anforderung | ODROID-C4 (Amlogic S905X3) | Le Potato (S905X) | Banana Pi M5 (S905X3) | Orange Pi 3 LTS (Allwinner H6) | ROCK 3C (Rockchip RK3566) | Raspberry Pi 4/5 |
|---|---|---|---|---|---|---|
| Bootweg im Hauptzweig | **belegt:** `odroid-c4_defconfig` und Boarddoku [UB]; DT `meson-sm1-odroid-c4.dts` [Linux] | belegt (`libretech-cc_defconfig`, DT) | belegt (`bananapi-m5_defconfig`, DT) | belegt (`orangepi_3_defconfig`, DT `sun50i-h6-orangepi-3.dts`); LTS-Variante nicht eigens geprüft | belegt (`rock-3c-rk3566_defconfig`, DT) | U-Boot `rpi_4_defconfig`/`rpi_arm64_defconfig`; davor geschlossene Firmware |
| Frühe Startstufen | FIP von Amlogic (BL2, BL30/301, BL31) **proprietär, Weitergabe untersagt** | wie C4 | wie C4 | **offen:** SPL in U-Boot, TF-A (`PLAT=sun50i_h6`), optional crust [UB] | DDR-Initialisierung (TPL) als Binärdatei aus `rkbin`; BL31 teils offen [UB] | Boot-EEPROM und GPU-Firmware geschlossen |
| Wiederherstellung | USB-Boot des ROM (pyamlboot). eMMC als **steckbares Modul**: ohne eMMC und SD fällt das ROM auf USB [UB boot-flow] | USB-ROM; eMMC steckbar | eMMC fest verlötet: USB-ROM nur über Taster bzw. Testpunkt; je Gerät offen | **FEL** über USB-OTG, auch erzwingbar per SD-Karte [UB sunxi] | Maskrom über USB (Taster) | SD-Karte; kein ROM-Wiederherstellungsweg für eigene Firmware |
| Grafik / Anzeige | HDMI (DRM `meson`), CEC; GPU Mali-G31 (Panfrost) [Linux] | HDMI, CEC, CVBS; Mali-450 (Lima) | HDMI; Mali-G31 | HDMI (`sun4i`-DRM); Mali-T720 (Panfrost) | HDMI (`rockchip`-DRM); Mali-G52 (Panfrost) | HDMI (`vc4`), V3D |
| Videodekoder (V4L2) | `meson-vdec` **Staging**: H.264, VP9, MPEG-1/2 (G12A/SM1); HEVC nicht in der Tabelle | Staging: H.264, MPEG-1/2 (GXL) | wie C4 | `cedrus` **Staging**: H.264, **HEVC**, MPEG-2 für H6; VP9 über Hantro G2 (`sun50i-h6-vpu-g2`) | Hantro G1 (`rk3568-vpu`): H.264/MPEG-2/VP8; **kein** HEVC/VP9 (rkvdec nur RK3399) | im Hauptzweig **kein** Dekoder für H.264/HEVC |
| Audio | HDMI-Ton, I²S [Linux DT] | HDMI, Klinke | HDMI | HDMI-Ton im DT nicht gefunden (offen) | HDMI, I²S | HDMI |
| Netzwerk | **Gigabit** (externes PHY) | 10/100 | Gigabit | Gigabit (Hardware); im DT der OPi 3 `disabled` | Gigabit | Gigabit |
| USB | 4 × USB 3.0, 1 × Micro-OTG | 4 × USB 2.0 | 4 × USB 3.0 | USB 3.0 + 2.0 | USB 3.0 + 2.0 | USB 3.0 |
| Fernbedienung | **IR-Empfänger auf der Platine**, `ir`-Knoten im DT; CEC | IR-Empfänger, CEC | IR laut Doku | IR im DT von `orangepi-3` eingeschaltet (`r_ir`; korrigiert, siehe Nachprüfung) | kein IR im DT | kein IR |
| Speicher | 4 GB DDR4; eMMC-Modul, microSD | 2 GB; eMMC-Modul | 4 GB; 16 GB eMMC fest | 2 GB; 8 GB eMMC | 1–8 GB; eMMC-Modul | 1–8 GB |
| Lizenzen | Kernel und U-Boot GPL; FIP proprietär (nur lokal beim Besitzer, rechtliche Prüfung); Dekoder-Firmware binär | wie C4 | wie C4 | **vollständig offen** bis auf optionale Dekoder-Firmware (cedrus braucht keine) | TPL-Binärdatei proprietär | Startfirmware proprietär |
| Richtpreis Platine | **etwa 60–70 USD** (Start 50 USD) | etwa 35–60 USD | etwa 110–180 USD | etwa 50–60 USD | etwa 40 USD (unsicher) | — |

Khadas VIM3L (S905D3, etwa 139 USD) hat ebenfalls DT und U-Boot-Konfiguration. Sie ist für die Rolle aber teurer als die C4, ohne mehr Unterstützung im Hauptzweig.

## Empfehlung

**Erste Referenzplattform: Hardkernel ODROID-C4 (Amlogic S905X3, 4 GB).**

Begründung:

1. **Höchste Abdeckung im Hauptzweig** für die geforderten Punkte in einer Platine:
   - eigene U-Boot-Konfiguration samt Boarddoku
   - Devicetree mit HDMI, CEC, IR-Empfänger, Ton, eMMC und Gigabit
   - Videodekoder (H.264, VP9), wenn auch in Staging
2. **Wiederherstellung ohne Risiko für den Flash:** Das eMMC ist ein steckbares Modul. Ohne Modul und SD-Karte startet das Boot-ROM über USB. So lässt sich der erste Start ganz aus dem Arbeitsspeicher machen (pyamlboot), ohne etwas zu schreiben.
3. **TV-taugliche Peripherie:** IR-Empfänger und CEC auf der Platine, also direkt für den Fernbedienungsadapter (F1) und die HDMI-Steuerung (D1).
4. **Passend zur Vorarbeit:** Die SoC-Familie ist in `docs/HARDWARE-ZIEL-0.8.md` bereits dokumentiert; Boot-Ablauf und FIP-Lage sind bekannt.

**Wichtigste technische Einschränkungen:**

- FIP-Stufen von Amlogic sind proprietär und dürfen nicht weitergegeben werden. Ein vom Projekt verteiltes, fertiges Abbild ist damit nicht möglich. Der Besitzer bezieht sie selbst und packt lokal; vorher rechtlich prüfen.
- **Secure Boot ist offen.** Ob und wie sich ein eigener Schlüssel in eFuses setzen lässt, ist nicht dokumentiert, und der Schritt wäre irreversibel. Bis das geklärt ist, gilt die Startkette auf der C4 als nicht hardwareverankert (siehe `docs/ARM64-VERTRAUENSMODELL-0.8.md`).
- Der Videodekoder steht in Staging, HEVC fehlt in der Formattabelle. 4K-HEVC wäre zunächst nicht hardwarebeschleunigt.
- Kein WLAN auf der Platine; zuerst nur Ethernet.
- Ein RPMB für den Anti-Rollback-Zähler hängt vom eMMC-Modul ab und ist zu prüfen.

**Zweite Vergleichsplatine (optional, später): Orange Pi 3 LTS (Allwinner H6).**

- Sie ist die einzige der geprüften Plattformen mit **vollständig offener Startkette** (SPL, TF-A, crust) und dokumentierter USB-Wiederherstellung (FEL).
- Der Dekoder kann auch HEVC (cedrus, Staging).
- Damit ist sie der Gegenpol zur C4 und prüft, dass der Kern wirklich nicht an Amlogic hängt.
- Offen bei der LTS-Variante sind IR und HDMI-Ton im Devicetree.

**Nicht empfohlen als Referenz:**

- **Raspberry Pi 4/5:** geschlossene Startfirmware, keine eigene Vertrauenskette und im Hauptzweig kein Videodekoder.
- **Banana Pi M5:** teurer, eMMC fest verlötet, die Wiederherstellung damit je Gerät offen.
- **RK3566-Platinen:** kein HEVC/VP9 im Hauptzweig, proprietäre DDR-Initialisierung.

## Nachprüfung ODROID-C4 gegen Orange Pi 3 LTS (2026-11-27, zweiter Durchgang)

Die Vorgabe lautet: Eine Platine wird erst empfohlen, wenn ihre wesentlichen Komponenten unter dem vorgesehenen Linux nachweislich unterstützt werden.

Ohne Gerät war Folgendes möglich:

- Die beiden Board-Devicetrees wurden aus **unserem** Kernelbaum (Linux 6.18.7) mit unserem `dtc` übersetzt. Danach wurde ausgewertet, welche Knoten eingeschaltet sind.
- Die Treiber und die U-Boot-Konfigurationen wurden im Quellbaum nachgesehen.

Werkzeuge: `E:\DevTools\tvsmart-arbeit\hw-c4-opi3.sh`, `hw-c4-opi3-b.sh` und `hw-dtb-probe.sh`; Ausgaben jeweils in der gleichnamigen `.txt`-Datei.

**Das ist ein Nachweis auf Quell- und Devicetree-Ebene. Er ersetzt keinen Gerätestart.**

| Komponente | ODROID-C4 (`meson-sm1-odroid-c4.dts`) | Orange Pi 3 LTS |
|---|---|---|
| Devicetree im Hauptzweig | **vorhanden**, übersetzt (51 569 Bytes) | **keiner.** Es gibt nur `sun50i-h6-orangepi-3.dts` für die Platine ohne LTS (übersetzt, 25 222 Bytes). Die LTS-Variante hat eine andere Bestückung. Ob der DT der OPi 3 auf ihr läuft, ist nicht belegt. |
| U-Boot 2026.01 | `odroid-c4_defconfig` | nur `orangepi_3_defconfig`, kein LTS-Eintrag |
| HDMI-Bild | `hdmi-tx` eingeschaltet (`meson-g12a-dw-hdmi`), DRM `meson` | `hdmi@6000000` eingeschaltet (`sun50i-h6-dw-hdmi`), DRM `sun4i` |
| HDMI-Ton | **eingeschaltet:** Soundkarte `axg-sound-card`, `tdmout_b` → `tohdmitx` | **nicht eingeschaltet:** `i2s@5091000` und `spdif@5093000` sind `disabled`, es gibt keine Soundkarte im DT. Der Treiber `sun4i-i2s` kennt H6. |
| Netzwerk | `ethernet@ff3f0000` eingeschaltet (RGMII) | `ethernet@5020000` **disabled** im DT der OPi 3. Ein Treiber für den PHY YT8531 existiert (`motorcomm.c`); welcher PHY auf der LTS sitzt, ist hier nicht geprüft. |
| Fernbedienung | IR eingeschaltet (`meson-gxbb-ir`), CEC eingeschaltet (`meson-sm1-ao-cec`) | IR eingeschaltet (`sun50i-h6-ir`, Treiber `sunxi-cir`); kein CEC im DT. **Korrektur:** Die Tabelle oben nannte IR als „nicht gefunden“. Das war falsch. |
| Videodekoder | `sm1-vdec` (Staging): H.264, VP9, MPEG-1/2; **kein HEVC**; Firmware aus `linux-firmware` (`meson/vdec/*.bin`) | `cedrus` (Staging): MPEG-2, H.264, **HEVC einschließlich 10 Bit**, VP8; dazu VP9 über Hantro G2; keine Firmware nötig |
| Watchdog | `meson-gxbb-wdt` eingeschaltet | `r_watchdog` eingeschaltet |
| Speicher | eMMC (`mmc@ffe07000`) und SD eingeschaltet | eMMC und SD eingeschaltet |
| Wiederherstellung | USB-ROM ohne eMMC und SD (Modul steckbar) | FEL über USB-OTG |
| Frühe Startstufen | FIP proprietär | offen (SPL, TF-A) |

### Ergebnis

- **ODROID-C4 erfüllt die Vorgabe auf Quell- und DT-Ebene für alle wesentlichen Komponenten:** Bild, Ton, Netz, IR, CEC, Watchdog, Speicher, Bootloader und Wiederherstellung. **Ausnahme: HEVC.**
  - HEVC-Videos müssten in Software dekodiert werden.
  - Für Fernsehen in Deutschland ist das eine echte Lücke, denn DVB-T2 HD sendet in HEVC.
  - Für den Hardwarepiloten, also Start, Oberfläche, Ton, Netz, Fernbedienung und Update, ist sie **nicht** blockierend.
- **Orange Pi 3 LTS erfüllt die Vorgabe nicht.**
  - Es gibt keinen eigenen Devicetree und keine U-Boot-Konfiguration.
  - Netzwerk und HDMI-Ton sind auch im DT der Schwesterplatine ausgeschaltet.
  - Erst mit einem eigenen DT, der im Projekt gepflegt werden müsste, kämen ihre offene Startkette und HEVC zum Tragen. Sie bleibt deshalb **Vergleichsplatine für später**, ohne Beschaffungsempfehlung.
- **Beschaffungsempfehlung für den ersten Piloten: ODROID-C4.** Sie gilt unter dem Vorbehalt, dass HEVC fehlt und ein Gerätenachweis noch aussteht. Gekauft wird erst nach deiner Freigabe.
- **Nächster Nachweis ohne Gerät:** Bau des Profils (P1) mit Kernel-Konfiguration für SM1. Er zeigt, dass alle Treiber mit unserem Stand übersetzen. Dafür braucht es etwa 7 GB Speicher.

## Kosten (Richtwerte, ungeprüft)

| Posten | ODROID-C4-Satz | Orange-Pi-3-LTS-Satz (optional) |
|---|---|---|
| Platine | 60–70 USD | 50–60 USD |
| Netzteil (C4: 12 V/2 A) | etwa 10 USD | etwa 8 USD (USB-C 5 V/3 A) |
| eMMC-Modul (C4) bzw. microSD | etwa 20–30 USD (geschätzt) | microSD etwa 10 USD; eMMC eingebaut |
| USB-Seriell-Adapter 3,3 V (Konsole) | etwa 10 USD | (derselbe) |
| IR-Fernbedienung (NEC-Codes) | etwa 5 USD | — |
| USB-A-auf-A- bzw. Micro-USB-Kabel für ROM-Start | etwa 5 USD | (vorhanden) |
| **Summe** | **etwa 110–130 USD**, umgerechnet grob 100–120 € zuzüglich Versand und Zoll | etwa 70–80 USD |

Vor jeder Bestellung sind die aktuellen Preise beim Hersteller- bzw. Händlershop zu bestätigen.

## Vorgehen nach Freigabe (Arbeitspaket P1 in `docs/PLANUNG-0.9.md`)

1. **Bestellung** nur nach deiner Freigabe.
2. **Rechtliche Prüfung** der FIP- und Dekoder-Firmware, bevor sie lokal verwendet werden.
3. **Profil ohne Gerät vorbereiten:**
   - Board-Ordner `os/br2-external/board/tvsmart-odroid-c4`
   - Kernel-Devicetree aus dem Hauptzweig
   - U-Boot `odroid-c4_defconfig` mit derselben Startlogik wie `tvsmart.env`
   - Profil `/etc/tvs/profil.conf` mit IR-Keymap, ALSA-Gerät, DRM-Anschluss und Watchdog (`meson-gxbb-wdt` bzw. passender Treiber)
4. **Erster Gerätestart** ausschließlich aus dem Arbeitsspeicher per USB-ROM, eMMC entfernt. **Kein Schreiben auf eMMC, SPI oder eFuses.**
5. Erst nach eigener Freigabe: Installation auf ein eMMC-Modul. Das Modul ist austauschbar und die Platine bleibt über USB wiederherstellbar.

ORION und DYON bleiben ausschließlich Testgeräte und sind nicht Ziel dieser Empfehlung.
