# Hardware-Pilot ARM64: erste reale Testplatine

Stand 2026-11-30. Grundlage ist der Quellstand von 0.9.0-beta.1: Linux 6.18.7, U-Boot 2026.01, Buildroot 2026.02.3, ffmpeg 6.1.5.

> **Kein Kauf und kein Flashvorgang ohne gesonderte Zustimmung.**
> - Dieser Plan beschreibt nur. Er bestellt nichts, lädt nichts herunter und schreibt auf kein Gerät.
> - ORION, DYON und andere echte Fernseher bleiben unberührt.

## 1. Empfehlung

| Rolle | Platine | SoC |
|---|---|---|
| **Pilot (Empfehlung)** | **Hardkernel ODROID-C4** | Amlogic S905X3 (SM1), 4× Cortex-A55, Mali-G31, 4 GB DDR4 |
| Rückfallebene, günstig | Libre Computer AML-S905X-CC „Le Potato“, **Version 1** (ohne SPI-Flash) | Amlogic S905X (GXL), 4× Cortex-A53, Mali-450, 2 GB |
| Nicht für den ersten Pilot | Raspberry Pi 5, RK3588-Platinen (Radxa ROCK 5B, Orange Pi 5), Khadas VIM3 | siehe Abschnitt 3 |

**Begründung für den ODROID-C4:**
1. **TV-typischer SoC.** Die Amlogic-Familien S905X und S905X3 stecken in sehr vielen TV-Boxen und TV-Geräten. Ein Erfolg hier ist näher an echten Fernsehern als bei einem Bastelrechner-SoC.
2. **Fernbedienung an Bord.** Laut U-Boot-Doku hat das Board einen IR-Empfänger; im Kernel-DTS ist `&ir` aktiv mit `rc-odroid`. HDMI-CEC ist ebenfalls aktiv (`cecb_AO`).
3. **Hardware-Videodekoder im Mainline-Kernel, den unser ffmpeg nutzen kann.**
   - Der Amlogic-Dekoder (`staging/media/meson/vdec`) ist ein **zustandsbehafteter** V4L2-M2M-Dekoder für SM1 (H.264, VP9, MPEG-1/2).
   - Unser ffmpeg 6.1.5 ist mit `CONFIG_V4L2_M2M 1` gebaut und enthält `h264_v4l2m2m` und `vp9_v4l2m2m` (Nachweis siehe Abschnitt 6).
   - Die Dekoder von Rockchip und Raspberry Pi sind **zustandslos** und bräuchten die V4L2-Request-Schnittstelle, die ffmpeg 6.1 nicht enthält.
4. **Alles in den Quellen von 0.9.0 vorhanden:** DTS `meson-sm1-odroid-c4.dts`, U-Boot `odroid-c4_defconfig`, Treiber für Anzeige (`meson_drv`), HDMI-Audio (`axg-card`), IR (`meson-ir`), CEC (`ao-cec-g12a`) und Watchdog (`meson_gxbb_wdt`).
5. **Start vom externen Medium.** Das Board hat einen microSD-Steckplatz. Das eMMC ist ein steckbares Zusatzmodul und wird **nicht** gekauft. Der Pilot startet nur von der microSD-Karte. Zieht man die Karte, bleibt das Board im Lieferzustand.
6. **Leistung:** Quad-A55 und 4 GB reichen für die Softwaredekodierung (HEVC) besser als S905X (A53, 2 GB).

**Le Potato v1 als Rückfallebene:** gleicher Amlogic-Bootweg und gleiche Treiberfamilie (GXL ist im vdec-Treiber enthalten), mit IR-Empfänger und CEC und deutlich günstiger. Aber nur 2 GB, langsamere Kerne und 100-Mbit-Ethernet. **Nur Version 1:** Version 2 („Sweet Potato“, `AML-S905X-CC-V2`) hat einen SPI-Flash mit vorinstalliertem Bootloader.

## 2. Vergleich

Legende:
- **Q** = in den Quellen von 0.9.0 nachgewiesen (Abschnitt 6).
- **D** = laut Hersteller- oder U-Boot-Doku.
- **?** = offen, vor dem Kauf zu prüfen.

| Merkmal | ODROID-C4 | Le Potato v1 | Raspberry Pi 5 | RK3588 (ROCK 5B) | Khadas VIM3 |
|---|---|---|---|---|---|
| Kernel-DTS 6.18.7 | ja (Q) | ja (Q) | ja (Q) | ja (Q) | ja (Q) |
| U-Boot 2026.01 | `odroid-c4_defconfig` (Q) | `libretech-cc_defconfig` (Q) | `rpi_arm64_defconfig`, Standard-DT ist Pi 4, Pi-5-Unterstützung **?** | `rock5b-rk3588_defconfig` (Q) | `khadas-vim3_defconfig` (Q) |
| Buildroot-Vorlage | keine (nur `odroidc2`) → eigenes BSP | keine → eigenes BSP | `raspberrypi5_defconfig` (Q) | `rock5b_defconfig` (Q) | `khadas_vim3_defconfig` (Q) |
| Start von microSD ohne Eingriff in den Bordspeicher | ja, eMMC nicht bestückt; SPI-Flash **?** (Quellen widersprechen sich) | ja, kein SPI, eMMC nicht bestückt (D) | ja, Bootloader im EEPROM bleibt unverändert, ist aber proprietär | SPI/eMMC je nach Ausführung **?** | **nein:** eMMC mit vorinstalliertem System, Start von SD nur über den Herstellerlader |
| Proprietäre Startbausteine | Amlogic-FIP (BL2/BL30/BL31, signiert) | Amlogic-FIP | EEPROM-Firmware von Raspberry Pi | `rkbin` DDR-Init (TPL) | Amlogic-FIP |
| Anzeige (DRM) | `meson_drv`, HDMI (Q) | `meson_drv`, HDMI 2.0 (Q) | `vc4` (Q) | `rockchip_drm`, `dw_hdmi_qp` (Q) | `meson_drv` (Q) |
| GPU | Mali-G31, `panfrost` (Q) | Mali-450, `lima` (Q) | `v3d` (Q) | Mali-G610, `panfrost` (Q) | Mali-G52, `panfrost` (Q) |
| **HW-Video in 6.18.7, für ffmpeg 6.1 nutzbar** | **H.264, VP9, MPEG-2** (zustandsbehaftet, staging) (Q) | **H.264, VP9, MPEG-2** (Q) | **keiner** (kein HEVC-Treiber im Mainline-Kernel) (Q) | **kein H.264/HEVC**; `rkvdec` nur RK3399, `hantro` nur AV1 (zustandslos) (Q) | H.264, VP9 (G12A/G12B) |
| HEVC-Hardware | nein (Software) | nein | nein | nein | nein |
| Audio | HDMI (`axg-card`) (Q) | HDMI und Klinke (`gx-card`) (Q) | HDMI | HDMI | HDMI |
| IR-Empfänger | ja, `rc-odroid` (Q) | ja (Q) | **nein** (USB-IR oder CEC nötig) | **nein** | ja, `rc-khadas` (Q) |
| HDMI-CEC | ja (Q) | ja (Q) | ja | ja | ja (Q) |
| Netzwerk | 1 Gbit | 100 Mbit | 1 Gbit, WLAN | 2,5 Gbit | 1 Gbit, WLAN |
| Watchdog | `meson_gxbb_wdt` (Q) | `meson_gxbb_wdt` (Q) | `bcm2835_wdt` (Q) | ja | `meson_gxbb_wdt` |
| Recovery ohne Eingriff | microSD tauschen | microSD tauschen | microSD tauschen | ? | nur mit Maskrom/eMMC-Eingriff |
| Richtpreis Board (**?**, vor Kauf prüfen) | ca. 50–75 € (Einführung 50 USD) | ca. 25–45 € | ca. 60–90 € | ca. 130–200 € | ca. 150–200 € |

**Folgerung:** Raspberry Pi 5 und RK3588 sind leistungsstärker. Für 0.9.1 fehlt ihnen aber der Videodekoder, den Mainline-Kernel 6.18 und ffmpeg 6.1 gemeinsam nutzen können, und sie haben keinen IR-Empfänger. Bei Khadas VIM3 verletzt der Start vom externen Medium die Vorgabe, die Originalfirmware nicht zu ändern.

## 3. Technische Voraussetzungen (überprüfbar)

| Nr. | Voraussetzung | Prüfung | Stand |
|---|---|---|---|
| V1 | DTS für das Board im Kernel 6.18.7 | `meson-sm1-odroid-c4.dts` im Quellarchiv | **erfüllt** (Q) |
| V2 | U-Boot-defconfig in 2026.01 | `configs/odroid-c4_defconfig` | **erfüllt** (Q) |
| V3 | IR und CEC im DTS aktiv | `&ir` mit `rc-odroid`, `cecb_AO` `okay` | **erfüllt** (Q) |
| V4 | V4L2-M2M in ffmpeg | `CONFIG_V4L2_M2M 1`, `h264_v4l2m2m` in `libavcodec` | **erfüllt** im Bau `bau-0.9-aarch64` (Q); im Board-Bau erneut prüfen |
| V5 | Amlogic-FIP-Binärdateien für `odroid-c4` | aus `LibreELEC/amlogic-boot-fip` (in der U-Boot-Doku genannt) | **offen:** Download braucht Freigabe; Lizenz der Binärdateien prüfen |
| V6 | Board-Build mit passender CPU | eigene defconfig `tvsmart_odroid_c4_defconfig` mit `BR2_cortex_a55`. Die QEMU-defconfig nutzt `BR2_cortex_a72` | **offen** |
| V7 | Kein Bootloader im Bordspeicher, der den SD-Start verhindert | Board ansehen: SPI-Flash bestückt? Bootreihenfolge laut Hardkernel-Wiki | **offen:** Quellen widersprechen sich zum SPI-Flash. Falls vorhanden, wird er weder gelesen noch beschrieben |
| V8 | Serielle Konsole | USB-UART 3,3 V an der Debug-Leiste | Zubehör nötig |
| V9 | Anti-Rollback ohne eFuse | Zähler als Partition auf der microSD, wie `sicher.img` in QEMU | **Festlegung:** Keine eFuses, kein OTP, kein Amlogic-Secure-Boot |
| V10 | Herstellerneutraler Kern | Boardanteile nur unter `os/br2-external/board/odroid-c4/` | Vorgabe für 0.9.1 |

## 4. Risiken

| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| **Proprietäre, von Amlogic signierte Startbausteine (FIP)** | Die Startkette ist ohne Fremdbinärdateien nicht baubar. Weitergabe lizenzrechtlich offen | Nur interne Nutzung; Lizenz in `LIZENZEN.md` aufnehmen; Prüfsummen der Bausteine festhalten |
| Vertrauensanker nur auf der SD-Karte | Wer die Karte tauscht, umgeht die Startkette | Als Einschränkung dokumentieren. Hardwaregebundener Secure Boot nur mit gesonderter Entscheidung, weil er **unumkehrbar** eFuses brennt |
| vdec-Treiber ist in staging | Instabilität, kein dynamischer Auflösungswechsel bei MPEG-1/2 (laut `TODO` des Treibers) | Abnahme mit H.264 und VP9; MPEG-2 nur als Zusatz |
| Kein HEVC-Hardwaredekoder | 4K-HEVC nicht flüssig | HEVC-Leistung messen, nicht zusagen |
| Board-Build weicht vom QEMU-Build ab | Neue Fehlerquellen | Gleicher Kern und gleiche Pakete, nur das Boardpaket ist anders; QEMU-Abnahme läuft weiter mit |
| SPI-Flash beim C4 ungeklärt | Bootreihenfolge anders als erwartet | V7 vor dem ersten Start prüfen; notfalls Le Potato v1 |
| Lieferung aus Korea, Zoll | Verzögerung | EU-Händler bevorzugen |
| Netzteil oder SD-Karte minderwertig | Scheinfehler | Netzteil aus dem Herstellerzubehör, Markenkarten, zwei Karten |
| Speicherrahmen auf E: (VHDX 100,28 von 115 GB) | Ein zusätzlicher Board-Bau braucht etwa 10–15 GB | Vorher alte Laufüberlagerungen nach gesonderter Freigabe bereinigen |

## 5. Kosten (Richtwerte, ungeprüft, vor Bestellung prüfen)

| Posten | Richtwert |
|---|---|
| ODROID-C4 | 50–75 € |
| Netzteil 12 V / 2 A (Herstellerzubehör) | 8–15 € |
| USB-UART-Adapter 3,3 V | 8–15 € |
| 2× microSD 32 GB, A1/U3, Marke | 15–25 € |
| IR-Fernbedienung (NEC; die vom Hersteller oder eine vorhandene) | 0–8 € |
| HDMI-Kabel, Gehäuse mit Kühlkörper | 0–20 € |
| Versand / Zoll | 10–30 € |
| **Summe ODROID-C4-Pilot** | **ca. 90–190 €** |
| Rückfallebene Le Potato v1 komplett | ca. 50–90 € |

Arbeitsaufwand (Schätzung): BSP und erster Start 3–5 Arbeitstage; Anzeige und Fernbedienung 2–3; Video- und Audiomessung 2–3; Recovery-Nachweis 1–2.

## 6. Nachweise der Quellprüfung

Die Prüfung war rein lesend, gegen die Quellarchive im Releaseordner `lizenzen/aarch64/sources/`.

| Datei | Inhalt |
|---|---|
| `nachweise/quellpruefung-1.txt` | DTS, Treiber, U-Boot- und Buildroot-defconfigs |
| `nachweise/quellpruefung-2.txt` | vdec-Formate je SoC, `rkvdec` nur `rk3399-vdec`, `hantro` auf RK3588 nur `vepu121` und `av1-vpu`, IR und CEC im DTS, U-Boot-Doku zur FIP |
| `nachweise/ffmpeg-v4l2.txt` | `CONFIG_V4L2_M2M 1` und die Dekoder `h264/vp9/hevc/mpeg2_v4l2m2m` in `libavcodec` aus `/opt/tvsmart/bau-0.9-aarch64` |
| `nachweise/*.sh` | die Prüfskripte |

`hevc_v4l2m2m` gibt es in ffmpeg. Der Amlogic-Treiber bietet HEVC aber nicht an, deshalb gibt es kein Hardware-HEVC.

Preise und die Frage nach dem SPI-Flash des C4 stammen aus einer Websuche. Die Quellen widersprechen sich zum Teil, die Werte sind deshalb als **?** markiert.

## 7. Abnahmekriterien des Piloten (H-Reihe)

Jedes Kriterium hat einen Nachweis: serielles Protokoll, Messdatei oder Foto. Ein nicht bestandenes Kriterium bleibt dokumentiert, Grenzen werden ohne Messung nicht geändert.

| Nr. | Kriterium | Bestanden, wenn |
|---|---|---|
| H0 | Lieferzustand festgehalten | Fotos von Ober- und Unterseite, Revision, kein eMMC-Modul; V7 geklärt |
| H1 | Start vom externen Medium | Serielle Konsole zeigt U-Boot 2026.01 mit Projektkennung, nur von microSD |
| H2 | Signierte Startkette | Gültiges FIT startet; manipuliertes, unsigniertes, fremd signiertes und älteres FIT werden abgewiesen (wie die QEMU-Abnahme) |
| H3 | Anzeige | `tvs-oberflaeche` zeigt den Startbildschirm über HDMI in 1920×1080; Zeit vom Einschalten bis zum Bild gemessen |
| H4 | Fernbedienung | IR (`meson-ir`) und HDMI-CEC: Auf, Ab, Links, Rechts, OK, Zurück, Home bedienen die Oberfläche; `evtest`-Protokoll; 100 Tastendrücke ohne Verlust |
| H5 | Audio | Testton über HDMI, `aplay -l` zeigt die Karte, Pegel und Dauer im Protokoll |
| H6 | Video mit Leistungsnachweis | H.264 1080p30 und VP9 1080p über `*_v4l2m2m`: 10 min ohne verworfene Bilder, CPU-Last gemessen; HEVC 1080p in Software gemessen, nur dokumentiert |
| H7 | Aktualisierung | A/B-Aktualisierung mit Ed25519-Testpaket; Rückfall bei defektem Slot; Watchdog löst bei Hänger aus |
| H8 | Recovery auf Referenzhardware | Defektes System → Wiederherstellungssystem startet; Neuinstallation auf eine leere microSD vom Installationsmedium |
| H9 | Unberührtheit | Nach Abschluss: microSD entfernt, Board im Lieferzustand; kein Schreibzugriff auf Bordspeicher, keine eFuse, kein OTP (Konsolenprotokoll ohne entsprechende Befehle) |
| H10 | Dauerlauf | 12 h Oberfläche mit Videowiedergabe ohne Absturz, Temperatur protokolliert |

## 8. Ablauf und Freigabepunkte

| Schritt | Inhalt | Braucht Zustimmung |
|---|---|---|
| F1 | Kauf von Board und Zubehör (Abschnitt 5) | **ja, Kauf** |
| F2 | Download der Amlogic-FIP-Bausteine (`LibreELEC/amlogic-boot-fip`, nur `odroid-c4`) | **ja, Download** |
| F3 | Board-Build in WSL (unter 115 GB, nötigenfalls nach Bereinigung) | ja, wenn eine Bereinigung nötig ist |
| F4 | Schreiben des Abbilds **auf die eigene microSD-Karte** (nicht auf das Board) | **ja, gesondert** |
| F5 | Einschalten, Abnahme H0–H10 | – |
| – | Hardwaregebundener Secure Boot, eFuses, SPI-Flash beschreiben | **ausgeschlossen** ohne neue Grundsatzentscheidung |
