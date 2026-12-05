# USB-04: Nachweisprüfung, Stand 2026-12-02

> **Nachtrag USB-05:** Der Ausschluss von Vestel 17MB82S beruhte allein auf der heutigen Systemgröße. Er ist neu bewertet: Speicher UNGEPRÜFT, Status UNGEPRÜFT, Entscheidung weiterhin „zurückgestellt“ aus anderen Gründen. Siehe [USB-05-ENTSCHEIDUNG.md](USB-05-ENTSCHEIDUNG.md).

> **Kein Fernseher ist nachweislich nachrüstbar.** Von 16 Einträgen sind 15 UNGEPRÜFT und einer mit Herstellerbeleg NICHT UNTERSTÜTZT (Vestel 17MB82S, Speicher). Keine Installation ist freigegeben.
> 13 Familien sind zurückgestellt. Zurückgestellt heißt: Ein Nachweis fehlt. Eine allgemeine technische Unmöglichkeit ist damit nicht behauptet.
> Keine Hardwarekäufe, keine Änderungen an Fernsehern, keine Schutzumgehung. Heruntergeladen wurden nur die fünf freigegebenen Vestel-Handbücher.

## Harte Voraussetzung: drei unabhängige Nachweise je Familie

| | Nachweis | Was **nicht** zählt |
|---|---|---|
| **A** | Ein USB-Installationsprogramm (TV-SMARTTV) startet auf dem Fernseher. | Ein offizielles Herstellerupdate per USB |
| **B** | Der Fernseher erlaubt die Installation des TV-SMARTTV-Systems. | Ein Updateweg, der nur Originalfirmware annimmt |
| **C** | Das installierte System nutzt Anzeige, Ton, Netzwerk, Fernbedienung und Empfang. | Treiber, die nur im Herstellersystem laufen; Quelltext ohne Laufzeitnachweis |

Umgesetzt in der Datenbank: Bewertungen A/B/C. A ist ohne Gerätetest des TV-SMARTTV-Mediums nie erfüllt.

**Neu:** Jede Familie trägt eine **Entscheidung** über die weitere Untersuchung: weiter untersuchen, zurückgestellt oder offen.
- Eine Zurückstellung muss als fehlender Nachweis begründet sein; das prüft die Datenbank.
- Entscheidungen ändern nie Bewertungen oder Freigabe. Beides ist mit Tests belegt.

## 1. Sony abgeschlossen (GN1S_Salvia_FY15)

**Befund:** zwei offizielle Quellpakete, nur lesend ausgewertet. Nachweis: `docs/nachweise/0.10.0/quellcode-sony-gn1s-fy15/`.

| Kategorie | Inhalt |
|---|---|
| **Quellcode vorhanden** | Linux 3.0.13 mit Maschine `mach-mt53xx` und Konfiguration `CONFIG_ARCH_MT5880=y`; U-Boot 2011.12 mit MediaTek-Treiberbibliothek (`drv_lib/mt5880`) und Sony-Paneltabellen (`panel_table.c`); Ethernet-Treiber `star_mac`; ALSA-Hülle `sound/drivers/mtk`; USB-Updateverfahren im Herstellerlader. |
| **Quellcode im untersuchten Paket nicht vorhanden** | Bildverarbeitung (`nptv`: nur 138 Kopfdateien, keine Bibliothek); Tuner- und Demodulatortreiber (kein DVB-Kern in der Kernelkonfiguration); Fernbedienungstreiber (kein IR-/RC-Kern in der Konfiguration); die übrigen Teile von MediaTeks Treiberschicht. |
| **Laufzeitfunktion nicht nachgewiesen** | Ob die vorhandenen Teile (Ethernet, Ton, Panelansteuerung) unter einem eigenen System laufen. Nichts wurde übersetzt oder ausgeführt, und es gab keinen Gerätetest. |
| **Installation fremder Software nicht nachgewiesen** | Kein dokumentierter Weg. Die Startkette prüft die Integrität (`dm-verity` aktiv); der SoC kennt einen Secure-Boot-Modus, ob aktiv, unbekannt. Für die Modelle ist keine Updateanleitung gefunden. |

**Stand:** UNGEPRÜFT, Entscheidung **zurückgestellt**. Weitere Sony-Downloads verspricht kein neuer Erkenntnisgewinn und sind nicht vorgesehen.

## 2. Vestel 17MB82, 17MB95, 17MB97, 17MB110

**Quellenlage:**
- Das Vestel-Serviceportal verlangt eine Anmeldung mit CAPTCHA; beides nutze ich nicht.
- Die Kopien auf manualmachine.com sind hinter einer Bot-Prüfung und zudem keine Herstellerquelle.
- Auf **vestelservice.com** liegen die Servicehandbücher jedoch **öffentlich** als PDF. Das Lesen ist ein Download; ich habe nur Existenz, Größe und Datum per HEAD geprüft:

| Nr. | Familie | Datei (offiziell, vestelservice.com) | Größe | Stand |
|---|---|---|---|---|
| V1 | 17MB82S | `/VestelService/docs/3002/SM/TFT/MB82S/17MB82S_SERVICE_MANUAL.PDF` | 3 570 027 Bytes | 21.11.2013 |
| V2 | 17MB95S | `/VestelService/docs/3002/SM/TFT/MB95S/17MB95S_SERVICE_MANUAL.PDF` | 7 183 330 Bytes | 16.11.2012 |
| V3 | 17MB95 | `/VestelService/docs/3002/SM/TFT/MB95/17MB95_SERVICE_MANUAL.PDF` | 4 049 116 Bytes | 12.11.2012 |
| V4 | 17MB97 | `/VestelService/docs/3002/SM/TFT/MB97/17MB97_SERVICE_MANUAL.PDF` | 13 971 488 Bytes | 14.04.2015 |
| V5 | 17MB110 | `/VestelService/docs/3002/SM/TFT/MB110/17MB110_SERVICE_MANUAL.PDF` | 18 415 817 Bytes | 19.01.2016 |

Gesamt etwa 47 MB. Lizenz: Herstellerdokument für Service und Reparatur, öffentlich verlinkt. Vestel verweist zusätzlich auf Dokumentenzugang für Verbraucher und Reparaturbetriebe nach der EU-Ökodesign-Verordnung.

**Ausgewertet** (Download V1–V5 freigegeben und durchgeführt; Größen wie per HEAD angekündigt):
- 17MB82S vollständig gelesen, die übrigen per Textauszug.
- Nachweis: `docs/nachweise/0.10.0/handbuecher-vestel/` mit Prüfsummen, Auszügen und Leseskript. Die PDFs liegen nur auf E:.

| Familie | SoC | RAM / interner Speicher | Empfangsbausteine | USB-Aufruf und Updateformat |
|---|---|---|---|---|
| 17MB82S | MediaTek MT5820, ARM11 700 MHz; Handbuch: „Supports security boot“ | DDR3; **nur SPI-Flash 8 MB + 2 MB** | MxL601 + MT5135 (DVB-T/C, CI); M88TS2022 + M88DS3002 (DVB-S/S2) | `MB82.bin` im Stammordner, Stick im ausgeschalteten Gerät, beim Einschalten OK |
| 17MB95S | MStar MSD8WB9BX | DDR3 1 Gbit (Anzahl offen); NAND 256 MB; SPI 2 MB | Si2156 + Si2165 (DVB-T/C) | `MB90_en.bin`, `mboot.bin`, `usb_auto_update_A1.txt`; OK beim Einschalten |
| 17MB95 | MStar MSD8WB9BX | NAND (Schaltplan), RAM nicht ausgewertet | Si2156; MSB1231 (DVB-T2); M88TS2022 + M88DS3002 (DVB-S/S2) | Abschnitt nicht lesbar ausgewertet |
| 17MB97 | MStar MSD88RKM2 | DDR3 256 MB; NAND 256 MB; SPI 2 MB | M88RS6000 (DVB-S/S2, optional) | `mb97_en.bin`, `RomBoot.bin`, `PM51.bin`, `usb_auto_update_D7L.txt`; OK beim Einschalten |
| 17MB110 | MStar MSD93F3PK2 | DDR3 512 MB; NAND 512 MB; SPI 2 MB | Si2151 (DVB-T/T2/C); M88RS6000 (DVB-S/S2, optional) | `mb110_en.bin`, `mb110_RomBoot.bin`, `mb110_PM51.bin`, `usb_auto_update_G7.txt`; OK beim Einschalten |

**Gemeinsam für alle fünf:**
- **Bootmechanismus:** Das Update wird manuell beim Einschalten mit der OK-Taste ausgelöst. Bei MStar-Familien enthält das Paket auch Bootladerdateien (`mboot.bin`, `RomBoot.bin`, `PM51.bin`); deren Format ist nicht beschrieben.
- **Signatur und Prüfsummen:** keine Angabe in den Handbüchern.
- **Wiederherstellung:** Kein Verfahren beschrieben. Bei Startproblemen empfehlen die Handbücher, erneut zu aktualisieren und die serielle Ausgabe am PC zu lesen; das braucht Zusatzgeräte.
- **Treiber:** Anzeige, Videoverarbeitung und Demux sitzen im SoC (MediaTek bzw. MStar). Vestel veröffentlicht keine Treiber.

**Bewertung nach A/B/C:**
- **A:** Das Herstellerupdate ist belegt, ein TV-SMARTTV-Medium ist nicht nachgewiesen, also UNGEPRÜFT.
- **B:** Ein Weg für eigene Systeme ist nicht dokumentiert, also UNGEPRÜFT.
- **C:**
  - 17MB82S: **NICHT ERFÜLLT**, belegt durch das Handbuch: etwa 10 MB interner Flash gegenüber 52–61 MB belegtem Systemspeicher von TV-SMARTTV.
  - 17MB97 und 17MB110: Speicher rechnerisch ausreichend.
  - Übrige Familien: Treiber für Anzeige, Video und Empfang nicht verfügbar, also UNGEPRÜFT.

**Ergebnis:**
- 17MB82S ist der erste Eintrag, der mit Herstellerbeleg **NICHT UNTERSTÜTZT** ist (Speicher).
- Alle fünf Familien sind **zurückgestellt**: Ein Installationsweg für eigene Software und die Treiber fehlen als Nachweis.

## 5. Entscheidungsmatrix

| Familie / Modelle | Offizielle Quellen | USB-Installationsverfahren | System- und Empfangstreiber zugänglich | Recovery | Fehlende Belege | Entscheidung |
|---|---|---|---|---|---|---|
| Sony GN1S_Salvia_FY15 (KDL-32R400C, KDL-40R450C u. a., MT5880) | oss.sony.net (Quellpakete) | nur Herstellerupdate im Lader; keine Anleitung für die Modelle | Ethernet, Tonhülle: ja (Quelltext); Video, Tuner, IR: nein | nicht dokumentiert | A, B, C | **zurückgestellt** |
| Philips TPN206E (43PUS7505/12) | philips.de, firmware.nettvservices.com | Herstellerupdate `autorun.upg` (automatisch) | nein (Paket wahrscheinlich verschlüsselt, Quellen nur auf Anfrage) | nur für Originalfirmware | A, B, C | **zurückgestellt** |
| Philips/TP Vision Linux (Plattform) | philips.co.uk, Handbücher | wie oben | nicht nachgewiesen | nur für Originalfirmware | A, B, C | **zurückgestellt** |
| LG webOS | lg.com, opensource.lge.com | Herstellerupdate `.epk` | GPL-Paket laut SFC unvollständig | nicht dokumentiert | A, B, C | **zurückgestellt** |
| Samsung Tizen | samsung.com, opensource.samsung.com | Herstellerupdate `upgrade.msd` | nicht nachgewiesen | nicht dokumentiert | A, B, C | **zurückgestellt** |
| Android TV | developer.android.com | nur App über ADB | – | – | B (System), C | **zurückgestellt** |
| RCA 55AN3D (MStar, ATSC) | Handbuch | Herstellerupdate MBoot | nicht nachgewiesen | nicht dokumentiert | A, B, C; falscher Empfangsstandard | **zurückgestellt** |
| Vestel 17MB130 | keine (nur Foren) | nur Forenangaben | nicht nachgewiesen | – | alles | **zurückgestellt** |
| Vestel 17MB211 (NT72563) | Servicehandbuch, Updateanleitung | Herstellerupdate (OK-Taste) | nicht veröffentlicht | nicht dokumentiert | A, B, C | offen |
| Vestel 17MB82S (MT5820) | Servicehandbuch V1 | nur Herstellerupdate `MB82.bin`, manuell | nein | nicht beschrieben | A, B; C belegt nicht erfüllt (Speicher etwa 10 MB) | **zurückgestellt**, NICHT UNTERSTÜTZT |
| Vestel 17MB95S (MSD8WB9BX) | Servicehandbuch V2 | nur Herstellerupdate mit `mboot.bin`, manuell | nein | nicht beschrieben | A, B, C | **zurückgestellt** |
| Vestel 17MB95 (MSD8WB9BX) | Servicehandbuch V3 | Abschnitt nicht ausgewertet | nein | nicht beschrieben | A, B, C | **zurückgestellt** |
| Vestel 17MB97 (MSD88RKM2) | Servicehandbuch V4 | nur Herstellerupdate mit `RomBoot.bin`/`PM51.bin`, manuell | nein | nicht beschrieben | A, B, C (Speicher ausreichend) | **zurückgestellt** |
| Vestel 17MB110 (MSD93F3PK2) | Servicehandbuch V5 | nur Herstellerupdate mit `RomBoot.bin`/`PM51.bin`, manuell | nein | nicht beschrieben | A, B, C (Speicher ausreichend) | **zurückgestellt** |
| ORION CLB32B700, DYON (Testgeräte) | Typenschild | unbekannt | unbekannt | unbekannt | alles | **weiter untersuchen**: Typenschild und Infomenü ablesen |

**Abnahme:**
- 16 Einträge.
- **Kein Nachweis A, B und C für irgendeine Familie.** Keine Installation ist freigegeben.
- 1 Eintrag ist mit Herstellerbeleg **NICHT UNTERSTÜTZT** (17MB82S, Speicher), 15 sind UNGEPRÜFT.
- **13 Familien sind zurückgestellt**, 1 ist offen (17MB211), 2 Testgeräte werden weiter untersucht.

Das bestätigte Muster: Bei allen untersuchten Familien steckt die Fernsehfunktion (Video, Tuner, Fernbedienung) in nicht veröffentlichten Herstellertreibern, und kein Hersteller dokumentiert einen Weg für eigene Systeme. Das ist ein **fehlender Nachweis**, keine allgemeine technische Unmöglichkeit.

**Was einen Familienstatus ändern würde:**
- Eine Herstellerdokumentation, die die Installation eigener Software erlaubt.
- Veröffentlichte SoC- und Empfangstreiber.
- Ein freigegebener Gerätetest an einem eigenen Gerät mit belegtem Rückweg.
