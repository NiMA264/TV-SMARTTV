# Phase 4: Technische Klassifikation älterer Fernseher (22.11.2026)

Beleggrade: **D** Herstellerdokument, **C** Community-Projekt oder Quellcode, **S** Suchauszug oder
Reparaturseite, **E** eigene Einordnung ohne Beleg. Aus keiner Zeile folgt eine Freigabe.

## Drei verschiedene Eingriffe

| | App-Installation | Firmwareanpassung | Austausch des Betriebssystems |
|---|---|---|---|
| Was sich ändert | eine App kommt dazu | die Originalfirmware wird verändert | Kernel, Treiber und Oberfläche werden ersetzt |
| Voraussetzung | App-Plattform mit Installationsweg | unsignierte oder vom Hersteller freigegebene Updates, belegter Rückweg | offener Bootloader, Treiber für Panel, Tuner, Ton, Infrarot, Netz |
| Risiko | gering | Totalausfall möglich | Totalausfall wahrscheinlich ohne Treiber (E) |
| Rückweg | deinstallieren | nur mit Sicherung und funktionierendem Bootloader | externer Programmer, also Hardwareeingriff |
| Stand hier | Android im Emulator, webOS im Simulator | **gesperrt** | **gesperrt, für kein TV-Board belegt** |

## Klassen

| Klasse | Merkmale | App | Anpassung | Austausch |
|---|---|---|---|---|
| L0 Analog, Scaler | Mikrocontroller (E) | nein | nein | nein |
| L1 Digital-TV mit RTOS | eine Firmware ohne Programmlader (E) | nein | höchstens mit Herstellerquellen | nein |
| L2 Linux ohne belegtes Netz | Kernel, BusyBox, SquashFS | keine Schnittstelle | Einzelfall, gesperrt | nicht belegt |
| L3 Linux mit Netzmerkmalen | zusätzlich Netzwerktreiber | nur Herstellerweg | Einzelfall, gesperrt | nicht belegt |
| L4 ältere App-Plattform | Android und andere | über den Plattformadapter | unnötig | nicht belegt |
| U nicht bestimmbar | zu wenig Klartext | unbekannt | gesperrt | gesperrt |

Regeln und Texte: `data/firmware-klassen.json`.

## SoCs, Mainboards, Speicher

| Plattform | Befund | Grad |
|---|---|---|
| MStar MSD3463 (TP.MS3463S.*) | 8 oder 16 MB Flash je Variante, RAM nicht gefunden | S |
| MStar mit eMMC (Kogan, 2013) | Linux und Android, U-Boot-artige Skripte, Recovery-Partition | [C](https://github.com/Benjamin-Dobell/kogan-tv-gpl/blob/master/MstarUpgrade.md) |
| MediaTek MT5522 und verwandte | PKG-Updatecontainer, je Generation verschlüsselt | [C](https://raw.githubusercontent.com/openlgtv/epk2extract/master/include/mediatek_pkg.h) |
| Novatek NT72563 (Vestel 17MB211) | NAND 8 Gbit, SPI-Flash, DDR3 (im Handbuch widersprüchlich 2 oder 4 Gbit) | [D](https://www.manualslib.com/manual/3642289/Vestel-Mb211.html), Kopie des Servicehandbuchs |
| MediaTek MT53xx und MT588x (Vizio) | Linux 3.0 und U-Boot im Quellcode, Teile proprietär | [C](https://github.com/unitedcolorsofg/vizio_oss) |
| LG1312, LG1313 | Devicetrees für Referenzboards im Linux-Baum | [C](https://ratatoskr.run/linux-devicetree/2026/01/3362754/t), Suchauszug |
| Realtek, HiSilicon, Amlogic-TV | 0.6: keine offenen TV-Boardquellen gefunden, Realtek und Amlogic gesucht, HiSilicon nicht | S |

## Bootloader

- MStar-Updates sind Skripte, die der Bootloader ausführt (`filepartload`, `mmc write.p`) ([C](https://github.com/dipcore/mstar-bin-tool)).
- Vestel 17MB211 startet das Update im Bootvorgang, mit gehaltener OK-Taste beim Einstecken ([D](https://www.vestelservice.com/VestelService/docs/3002/SW_UPDATE_INST/17MB211_FULL_SOFTWARE_UPDATE_PROCEDURE.pdf)).
- Ist der Bootloaderbereich beschädigt, hilft laut Reparaturforum nur externes Programmieren (S).

## Firmwareformate

| Format | Analysator prüft | Quelle |
|---|---|---|
| U-Boot uImage | Kopf- und Daten-CRC32 | [U-Boot](https://raw.githubusercontent.com/u-boot/u-boot/master/include/image.h) |
| SquashFS 4 | sechs Felder auf Stimmigkeit | [Spezifikation](https://dr-emann.github.io/squashfs/) |
| UBI | Kopf-CRC32, Blockabstand | [Kernel](https://raw.githubusercontent.com/torvalds/linux/master/drivers/mtd/ubi/ubi-media.h) |
| CramFS | Signatur | [Kernel](https://raw.githubusercontent.com/torvalds/linux/master/include/uapi/linux/cramfs_fs.h) |
| Android-Boot | Version, Größen | [AOSP](https://source.android.com/docs/core/architecture/bootloader/boot-image-header) |
| Devicetree | Modell, compatible, RAM | [Spezifikation](https://devicetree-specification.readthedocs.io/en/stable/flattened-format.html) |
| MStar-Skript | Befehle, Partitionen, Kopf-CRC32 | C, inoffiziell |
| MediaTek PKG | Kopf, Produktkennung | C, inoffiziell |
| GPT (eMMC) | Kopf- und Tabellen-CRC32, Partitionen | UEFI-Spezifikation, aus Kenntnis umgesetzt, nicht erneut abgerufen |
| Partitionsliste | `mtdparts=`, `blkdevparts=` | Kernelsyntax, aus Kenntnis umgesetzt, nicht erneut abgerufen |
| LG EPK | nicht implementiert: v2 und v3 signiert und verschlüsselt | [C](https://raw.githubusercontent.com/openlgtv/epk2extract/master/README.md) |

Ein CRC ist keine Signatur. Verschlüsselte Formate werden nicht entschlüsselt.

## USB-Updateverfahren

| Hersteller | Verfahren | Grad |
|---|---|---|
| Philips, Linux ohne Smart-TV | `autorun.upg` im Wurzelverzeichnis, nur neuere Version, Menü oder automatisch | [D](https://tv-sound-monitors.philips.com/s/article/How-to-update-the-software-of-the-Philips-Linux-non-Smart-TV-via-USB-stick?language=en_US) |
| Vestel 17MB211 | `shredder_usb_update.bin` und `.scr`, löscht Einstellungen und Sender | [D](https://www.vestelservice.com/VestelService/docs/3002/SW_UPDATE_INST/17MB211_FULL_SOFTWARE_UPDATE_PROCEDURE.pdf) |
| Samsung | Datei ins Wurzelverzeichnis, startet automatisch | [D](https://www.samsung.com/hk_en/support/tv-audio-video/how-to-update-the-samsung-tvs-firmware-using-a-usb-drive/) |
| DYON Sigma 32, Start 22 | Menü „Software Upgrade (USB)“ | S |

Keines davon nimmt nachweislich fremde Software an.

## Netzwerk, Eingabe, Grafik

- **Netzwerk:** für keines der untersuchten Boards belegt. Ein Treibertext ist keine Hardware, ein
  USB-Adapter braucht einen vorhandenen Treiber (E).
- **Eingabe:** Infrarot hängt am SoC oder Standby-Controller, der Treiber ist herstellereigen (E).
- **Grafik, Tuner, Panel:** keine offenen Treiber gefunden. [linux-chenxing](http://linux-chenxing.org/)
  arbeitet an Kamera-SoCs, für TV-SoCs ist keine Mainline-Unterstützung genannt (C).

## Wiederherstellung

| Verfahren | Stand |
|---|---|
| Originalupdate per USB | setzt funktionierenden Bootloader voraus. Philips lehnt ältere Versionen ab |
| Bootzeit-Update (Vestel 17MB211) | dokumentiert, Erfolg nach Fehlschlag nicht belegt |
| Recovery-Partition | bei einem MStar-Beispiel vorhanden, Wirkung nicht belegt |
| ISP über DDC, externer Programmer | Hardwareeingriff, nicht Teil des Projekts |

**Folgerung:** Für Fernseher ohne App-System ist derzeit kein sicherer Weg zu einem vollwertigen
Smart-TV-System belegt. Die Plattform kann sie erkennen, einordnen und das ehrlich sagen.

## Testbasis aus echter TV-Firmware (0.6)

**Abnahmekriterium 5 ist nicht erreicht.** Entscheidung des Besitzers vom 22.11.2026: offen ausweisen, kein Download.

| Kandidat | Befund | Urteil |
|---|---|---|
| Kogan-GPL-Repository, `mboot.bin`, `u-boot.bin` | echte MStar-TV-Bootloader von 2013, keine Lizenzangabe gefunden | nicht geladen |
| Kogan-Firmwarearchiv | Nutzungsbedingungen nicht abrufbar (403) | nicht geladen |
| Vizio-GPL-Quellen | in den geprüften Pfaden kein TV-Abbild | ungeeignet |
| LG1314-Port | keine Abbilder | ungeeignet |
| Philips-Firmware | Bedingungen verbieten Reverse Engineering | nicht geladen |
| Datei des Besitzers für das eigene Gerät | § 69d Abs. 3 UrhG erlaubt Berechtigten das Beobachten und Untersuchen unter Bedingungen | gangbar, keine Datei vorhanden. Keine Rechtsberatung |

Weiter: [Spezifikation](LEGACY-OS.md), [BSP](BSP.md), [Recovery](RECOVERY.md), [Matrix](HARDWAREMATRIX.md).

## Analysator

    node src/cli.js analyse DATEI [--json]

- Öffnet nur lesend. Ein Test verbietet Schreib-, Entpack- und Entschlüsselungsfunktionen im Code.
- Jeder Befund nennt Güte, Offset und Quelle. Sechzehn Bereiche, unbelegte heißen „nicht erkennbar“.
- Neue Formate: Datei in `formate/` ablegen.
- Nachweis an drei fremden Dateien (OpenWrt 23.05.5): Prüfsummen stimmen, SquashFS beginnt exakt
  hinter dem Kernel, 38 UBI-Blöcke zu 128 KiB ergeben exakt die Dateigröße.
- **Nicht an TV-Firmware getestet.** Die offizielle Philips-Firmware wurde bewusst nicht geladen:
  ihre Lizenz verbietet Reverse Engineering. MStar- und MediaTek-Prüfer kennen nur selbst erzeugte Testdateien.
