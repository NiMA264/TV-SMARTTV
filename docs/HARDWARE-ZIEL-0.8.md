# Erster möglicher Hardwareport: Amlogic S905X, S905X2, S905X3 (Stand 2026-11-26, Phase 4)

Reine Vorbereitung auf Papier. **Keine Änderung an echter Hardware, kein Flashen, nichts gekauft.** Jede Angabe nennt ihre Quelle. Was dort nicht steht, ist als offen markiert.

Quellen:

- **[UB-Doku]** U-Boot 2026.01, `doc/board/amlogic/` (index.rst, boot-flow.rst, pre-generated-fip.rst, Boardseiten). Gelesen im Quellbaum des eigenen Baus, Archiv `u-boot-2026.01.tar.bz2`, SHA-256 `b60d5865…0d54`.
- **[UB-Web]** [U-Boot: Amlogic SoC Boot Flow](https://docs.u-boot-project.org/en/latest/board/amlogic/boot-flow.html). Die übrigen Seiten dieser Website lieferten beim Abruf HTTP 429; dafür gilt die gleichlautende Doku im Quellbaum.
- **[Linux]** Linux 6.18.7, Quellbaum des eigenen Baus: `arch/arm64/boot/dts/amlogic/`, `drivers/staging/media/meson/vdec/`.
- **[LM]** [linux-meson.com Hardware](https://linux-meson.com/hardware.html). Die Tabelle wurde maschinell gelesen; die Zuordnung der Spalten ist wahrscheinlich, aber nicht sicher.
- **[pyamlboot]** [github.com/superna9999/pyamlboot](https://github.com/superna9999/pyamlboot)

## Wichtigste Einschränkungen

1. **Ein USB-Wiederherstellungsweg einer Gerätefamilie gilt nicht für jeden Fernseher mit diesem SoC.** Das Boot-ROM bietet ihn, aber ob der USB-Port eines Geräts mit dem ROM verbunden ist und ob ein Taster oder Kontakt die Startreihenfolge umschalten kann, ist je Gerät verschieden. Ist auf einem Gerät **Secure Boot** über eFuses aktiv, startet das ROM nur vom Hersteller signierte Startstufen. Dann ist weder ein eigener Bootlader noch eine Wiederherstellung damit möglich. Die gelesenen Quellen beschreiben Secure Boot nicht; das ist je Gerät **offen**.
2. **Lizenz der frühen Startstufen (FIP: BL2, BL30, BL301, BL31, BL32) von Amlogic:** Weitergabe „ohne vorherige schriftliche Erlaubnis … strikt untersagt“ [UB-Doku, pre-generated-fip.rst]. Ein fertiges Abbild mit diesen Teilen dürfte das Projekt also nicht verteilen. Möglich wäre nur, dass der Besitzer des Geräts sie selbst aus der von U-Boot genannten Sammlung (LibreELEC `amlogic-boot-fip`) bezieht und lokal mit U-Boot verpackt. Das braucht vor jedem Einsatz eine rechtliche Prüfung.
3. Die TV-SoCs von Amlogic (T9xx), wie sie in Fernsehern selbst verbaut sind, stehen weder in der U-Boot-Tabelle noch unter den Linux-Devicetrees. Der erste Port wäre deshalb eine Platine oder TV-Box am HDMI-Eingang eines Fernsehers, nicht der Fernseher selbst.
4. Emulation (Profil qemu-aarch64) und diese Recherche sind **kein Nachweis** für die Lauffähigkeit auf diesen Geräten.

## Konkrete Platinen mit Unterstützung im Hauptzweig

Belegt durch je eine Devicetree-Datei in Linux 6.18.7 und eine Konfiguration in U-Boot 2026.01 [Linux], [UB-Doku: `configs/`].

| SoC (Familie) | Platinen mit Linux-DT und U-Boot-Konfiguration | nur Linux-DT (TV-Boxen u. a.) |
|---|---|---|
| S905X (GXL) | Libre Computer AML-S905X-CC „Le Potato“ (`libretech-cc`, auch `-v2`), Khadas VIM (`khadas-vim`), Amlogic-Referenz P212 (`p212`) | Nexbox A95X, Vero 4K, Hwacom AmazeTV |
| S905X2 (G12A) | Amlogic SEI510 (`sei510`), Referenz U200 (`u200`), Radxa Zero (`radxa-zero`) | X96 Max, Freebox FBX8AM |
| S905X3 (SM1) | Hardkernel ODROID-C4 (`odroid-c4`), Banana Pi M5 (`bananapi-m5`), Amlogic SEI610 (`sei610`) | H96 Max, X96 Air, A95X F3 Air, ODROID-HC4, Banana Pi M2 Pro |

Khadas VIM3L und Libre Computer „Solitude“ tragen den nahen S905D3 (SM1) und haben ebenfalls DT und U-Boot-Konfiguration. Kandidat für einen ersten Test wäre eine Platine mit U-Boot-Konfiguration und offener Dokumentation, etwa ODROID-C4 oder Le Potato. Gewählt ist noch nichts.

## Ermittelte Punkte je Thema

| Thema | S905X (GXL) | S905X2 (G12A) / S905X3 (SM1) | Quelle | Offen |
|---|---|---|---|---|
| Boot-ROM und Startreihenfolge | fest im ROM; bei POC=0: SPI-NOR, eMMC, NAND, SD, USB; manche Platinen haben einen Taster, der eMMC abschaltet und so auf USB fallen lässt | über drei Pins (POC0–2); üblich bei Seriengeräten: NAND/eMMC, SD, USB; meist ein Taster, der USB erzwingt | [UB-Web] | Belegung der Pins je Gerät |
| Startstufen | BL1 im ROM, BL2 (Takte, DDR), BL30/BL301 (Systemsteuerung, DVFS, Ruhezustand), BL31 (PSCI), optional BL32 (TEE), BL33 = U-Boot | gleich | [UB-Doku pre-generated-fip.rst] | — |
| Ablage | FIP ab Sektor 1 (512 Byte) auf SD, eMMC oder SPI; eMMC: sonst boot0, boot1 | gleich | [UB-Web] | — |
| Wiederherstellung | USB-Protokoll des ROM (USB-ID 1b8e:c003); pyamlboot lädt U-Boot in den Arbeitsspeicher oder stellt ein Gerät wieder her; HDMI-Kennung „boot@USB“ (I²C 0x52) erzwingt USB-Start | gleich | [UB-Web], [pyamlboot] | ob ein konkretes Gerät den ROM-USB-Port nach außen führt; Secure Boot (siehe oben) |
| Linux-Kernel | Hauptzweig, Devicetrees siehe Tabelle | Hauptzweig | [Linux] | — |
| Anzeige | HDMI und CVBS im Hauptzweig (DRM); LCD/LVDS nicht | HDMI bis 4K, CVBS | [LM], [UB-Doku index] | Panel-Ansteuerung eines Fernsehers (LVDS/V-by-One) nicht belegt |
| Grafik | Mali (3D laut Tabelle ja); freie Treiber Lima/Panfrost seit Linux 5.2 | wie links | [LM] | Unsere Oberfläche zeichnet in Software (LVGL), braucht nur DRM/KMS |
| Videodekoder | V4L2-Dekoder `meson-vdec` (Staging): MPEG-1/2, H.264; braucht Firmware `meson/vdec/gxl_*.bin` | zusätzlich VP9 (`g12a_vp9.bin`, `sm1_vp9_mmu.bin`), H.264; HEVC-Dateien im Quellbaum, für G12A/SM1 nicht in der Formattabelle | [Linux vdec_platform.c, TODO] | Staging laut TODO, „nicht garantiert“ mit aktueller Spezifikation; Lizenz der Dekoder-Firmware prüfen; für HD/4K braucht `video_ffmpeg.c` den Weg über V4L2 M2M |
| Videokodierer | nein | nein | [LM] | nicht benötigt |
| Audio | Audio-Subsystem und HDMI-Audio | wie links | [LM] | ALSA-Gerätenamen je Board ins Profil |
| Netzwerk | Ethernet, internes 10/100-PHY, ohne Gigabit | 1G-MAC und internes 100M-PHY (Gigabit nur mit externem PHY) | [LM], [Linux: `-gbit`-Varianten] | WLAN/Bluetooth nicht in den Quellen; zuerst nur Ethernet |
| Fernbedienung | IR-Empfänger im Kernel (rc-core, evdev-Codes wie im Profil); in U-Boot nicht | wie links | [LM], [UB-Doku index] | Tastenbelegung je Fernbedienung (rc-keymap) |
| CEC | im Kernel ja | ja | [LM] | — |
| Flash-Speicher | eMMC, SD, SDIO; NAND in U-Boot nicht | wie links; zusätzlich PCIe/NVMe in U-Boot | [UB-Doku index], [LM] | Größen geräteabhängig; Ziel ≥ 2 GB RAM, ≥ 8 GB eMMC |
| Watchdog | in U-Boot für GXL ja | in U-Boot nicht; Kernel-Treiber nicht geprüft | [UB-Doku index] | Watchdog-Grenzen neu festlegen (heute auf TCG ausgelegt) |
| Lizenzen und Treibergrenzen | Kernel und U-Boot GPL; Lima/Panfrost frei; FIP-Teile proprietär, Weitergabe untersagt; Dekoder-Firmware als Binärdatei | wie links | [UB-Doku pre-generated-fip.rst], [Linux] | rechtliche Prüfung vor jedem Einsatz |

## Übertragung der Startkette (Stand qemu-aarch64)

Im Emulator ist die Sicherheitskette für ARM64 umgesetzt und abgenommen:

- U-Boot startet nur ein FIT-Abbild mit gültiger RSA-3072-Signatur.
- A/B mit doppelter, prüfsummengesicherter Bootsteuerung.
- Zählung der Fehlstarts, Watchdog, Wiederherstellung.

Für eine Amlogic-Platine käme hinzu:

1. U-Boot für die Platine, mit derselben festen Umgebung (`tvsmart.env`), verpackt mit den FIP-Teilen. Der Prüfschlüssel stünde im eingebauten Devicetree von U-Boot statt im Devicetree der Maschine.
2. Die Kette ist nur so vertrauenswürdig wie die Stufe vor U-Boot. Ohne Secure Boot des ROM kann jemand mit Zugriff auf den Flash U-Boot selbst ersetzen. Der Emulator bildet diese Stufe nicht ab: Dort gehören U-Boot und Schlüssel zur Maschine, wie ein ROM.
3. Bootsteuerung auf einer eigenen kleinen Partition oder in einem eMMC-Bereich; Aufbau wie in `tvsmart.env`.

## Nächste Schritte (jeweils eigene Freigabe)

1. Eine konkrete Platine wählen, z. B. ODROID-C4 oder Le Potato. Dabei prüfen: USB-ROM-Zugang, Taster für die Startreihenfolge, Ethernet, Secure Boot nicht aktiv.
2. Kauf freigeben.
3. Lizenz der FIP-Teile und der Dekoder-Firmware rechtlich prüfen.
4. Gerät zuerst nur per USB-ROM in den Arbeitsspeicher starten (pyamlboot), ohne Flash zu schreiben.
