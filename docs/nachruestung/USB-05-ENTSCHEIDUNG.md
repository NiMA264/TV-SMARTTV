# USB-05: Abschließende Machbarkeitsprüfung und Entscheidung, Stand 2026-12-02

> **Nachtrag 2026-12-03:** Die Datenbank unterscheidet jetzt drei Einstufungen: technisch nachgewiesen kompatibel (0), ungeprüft (15) und für das aktuelle Systemprofil nachweislich ungeeignet (1, Vestel 17MB82S). Dabei wurde die Systemgröße korrigiert: Gemessen braucht das aktuelle Profil 248,9 MB Flash, nicht 52–61 MB. Damit ist 17MB97 (268,4 MB NAND) nur noch knapp, statt wie in Abschnitt 3 „ausreichend“. Einzelheiten und die Bestandssicherung stehen in [BESTAND-USB05.md](BESTAND-USB05.md).

## Entscheidung

> **Für keine untersuchte Fernsehgerätefamilie ist ein vom Hersteller dokumentierter, sicherer USB-Weg zur Installation eines unabhängigen Smart-TV-Systems nachgewiesen.**
>
> Daher wird die **Entwicklung des vollständigen Betriebssystem-Installers für echte Fernseher vorläufig zurückgestellt.**
> Das ist ein **fehlender Nachweis**, keine allgemeine technische Unmöglichkeit. Es wird keine Kompatibilität versprochen.

**Was erhalten bleibt (unverändert, nichts gelöscht):**
- Das Betriebssystem TV-SMARTTV (x86_64, ARM64) mit Empfangsschicht, Oberfläche, Abnahmen und Prüfstand.
- Der Installationsablauf mit allen Sperren, die Kompatibilitätsdatenbank (16 Einträge, Bewertungen A/B/C, Befunde, Entscheidungen) und die Profilwahl.
- Release `v0.9.0-beta.1` (unverändert).

**Was ruht:**
- Weitere große Builds für den Installer.
- Neue Installationsadapter.
- Gerätespezifische Portierungen.

Die Arbeit wird wieder aufgenommen, sobald einer der unten genannten Auslöser eintritt.

## 1. Offene Herstellerinformationen (geprüft)

- **Herstellerseitig erlaubte fremde Betriebssysteme auf Fernsehern:** Keine Dokumentation gefunden, weder bei Vestel, Sony, Philips/TP Vision, LG, Samsung noch bei Profi-Displays.
- **Öffentliche Treffer:** Sie betreffen ausschließlich Community-Projekte, Exploits (z. B. Rooting bei LG) oder TV-Boxen und Entwicklungsplatinen. Alles davon ist ausgeschlossen.
- **App-Wege** (Android-TV-ADB, Entwicklermodi von webOS/Tizen): Sie installieren nur Apps im Herstellersystem, keinen Systemaustausch.
- **Herstelleranfragen:** entfallen seit 2026-12-03; die Entwürfe bleiben unversendet ([HERSTELLERANFRAGEN.md](HERSTELLERANFRAGEN.md)).

## 2. Hersteller-Firmwareupdate und Fremdsoftware: strikt getrennt

| Familie | Hersteller-Firmwareupdate (belegt) | Fremdsoftware-Installation |
|---|---|---|
| Vestel 17MB82S/95S/97/110/211 | ja, manuell mit OK-Taste; Pakete mit Bootladerdateien | nicht dokumentiert |
| Philips TPN206E | ja, automatisch (`autorun.upg`) | nicht dokumentiert; Paket wahrscheinlich verschlüsselt (`SWType:secure`) |
| Sony GN1S_Salvia_FY15 | Updateverfahren im Lader vorhanden, für die Modelle nicht dokumentiert | nicht dokumentiert; dm-verity aktiv |
| LG webOS / Samsung Tizen | ja (`.epk` / `upgrade.msd`) | nicht dokumentiert |
| Android TV | herstellerabhängig | nur App über ADB |

## 3. Bewertung der Kriterien

| Familie | Installationsspeicher | Arbeitsspeicher | Bootzugriff | TV-Treiber (Anzeige, Video, Tuner, IR) | Wiederherstellung |
|---|---|---|---|---|---|
| Vestel 17MB110 (MSD93F3PK2) | 512 MB NAND: ausreichend (A) | 512 MB: ausreichend (A) | nicht dokumentiert | nicht veröffentlicht | nicht beschrieben |
| Vestel 17MB97 (MSD88RKM2) | 256 MB NAND: ausreichend (A) | 256 MB: ausreichend (A) | nicht dokumentiert | nicht veröffentlicht | nicht beschrieben |
| Vestel 17MB95S (MSD8WB9BX) | 256 MB NAND (A) | 1 Gbit je Baustein, Gesamtgröße offen | nicht dokumentiert | nicht veröffentlicht | nicht beschrieben |
| Vestel 17MB95 | NAND, Größe offen | offen | nicht dokumentiert | nicht veröffentlicht | nicht beschrieben |
| Vestel 17MB82S (MT5820) | etwa 10 MB SPI-Flash, **neu bewertet: UNGEPRÜFT** (siehe 4.) | offen | SoC mit „security boot“ (A) | nicht veröffentlicht | nicht beschrieben |
| Vestel 17MB211 (NT72563) | NAND 8 Gbit (A) | widersprüchlich | nicht dokumentiert | nicht veröffentlicht | nicht beschrieben |
| Sony GN1S_Salvia_FY15 (MT5880) | offen | offen | U-Boot-Quelltext vorhanden, Zugriff nicht dokumentiert; dm-verity aktiv | Ethernet und Tonhülle als Quelltext; Video, Tuner, IR fehlen | nicht dokumentiert |
| Philips TPN206E | offen | offen | Paket aktualisiert den Bootlader; verschlüsselt | nicht verfügbar | nur für Originalfirmware |
| LG, Samsung, Android TV, RCA, Vestel 17MB130 | offen | offen | nicht dokumentiert | nicht nachgewiesen | nicht dokumentiert |

## 4. Neu bewerteter Ausschluss (nur Systemgröße)

**Vestel 17MB82S:** In USB-04 war der Eintrag NICHT UNTERSTÜTZT, und zwar allein weil der interne Flash (etwa 10 MB) kleiner ist als das heutige System (52–61 MB). Das ist kein tragfähiger Ausschluss:
- Eine verkleinerte Fassung oder ein auf dem USB-Stick verbleibendes System ist weder ausgeschlossen noch nachgewiesen.
- Ein großer Build dafür ist ohne Installationsweg nicht vorgesehen.

**Jetzt:** Speicher UNGEPRÜFT, Gesamtstatus UNGEPRÜFT. Die Familie bleibt aber zurückgestellt, weil Installationsweg und Treiber fehlen. Kein anderer Eintrag war allein wegen der Größe ausgeschlossen.

## 5. Herstellerunterlagen angefragt

Entfallen (Korrektur 2026-12-03). Die Entwürfe bleiben unversendet in [HERSTELLERANFRAGEN.md](HERSTELLERANFRAGEN.md).

## 6. Entscheidungsmatrix

| Eintrag | Eindeutige Nachweise (Herstellerquellen) | Offene Punkte | Ausschlussgrund | Status / Entscheidung |
|---|---|---|---|---|
| Vestel 17MB110 | SoC, 512 MB RAM, 512 MB NAND, Tuner Si2151 / M88RS6000, Herstellerupdate | Fremdsoftware, Signatur, Treiber, Recovery | fehlender Nachweis (B, C) | UNGEPRÜFT / zurückgestellt |
| Vestel 17MB97 | SoC, 256 MB RAM, 256 MB NAND, Herstellerupdate | wie oben | fehlender Nachweis | UNGEPRÜFT / zurückgestellt |
| Vestel 17MB95S | SoC, NAND, Tuner Si2156/Si2165, Herstellerupdate | RAM, wie oben | fehlender Nachweis | UNGEPRÜFT / zurückgestellt |
| Vestel 17MB95 | SoC, Empfangsbausteine | Update, Speicher, wie oben | fehlender Nachweis | UNGEPRÜFT / zurückgestellt |
| Vestel 17MB82S | SoC MT5820 mit security boot, 10 MB Flash, Empfangsbausteine, Herstellerupdate | wie oben, Systemgröße | fehlender Nachweis (Größe allein nicht) | UNGEPRÜFT / zurückgestellt |
| Vestel 17MB211 | SoC NT72563, Herstellerupdate | wie oben | – | UNGEPRÜFT / offen |
| Vestel 17MB130 | – (nur Foren) | alles | fehlender Nachweis | UNGEPRÜFT / zurückgestellt |
| Sony GN1S_Salvia_FY15 | Kernel- und U-Boot-Quellpaket (MT5880) | Fremdsoftware, Treiber | Treiber im Quellpaket nicht vorhanden; fehlender Nachweis | UNGEPRÜFT / zurückgestellt |
| Philips 43PUS7505/12 | Herstellerupdate, Plattform TPN206E | Signatur | Paket wahrscheinlich verschlüsselt; fehlender Nachweis | UNGEPRÜFT / zurückgestellt |
| Philips/TP Vision (Plattform) | Herstellerupdate | wie oben | fehlender Nachweis | UNGEPRÜFT / zurückgestellt |
| LG webOS | Herstellerupdate, GPL-Portal | alles | fehlender Nachweis | UNGEPRÜFT / zurückgestellt |
| Samsung Tizen | Herstellerupdate, Quellportal | alles | fehlender Nachweis | UNGEPRÜFT / zurückgestellt |
| Android TV | App-Installation über ADB | Systemaustausch | nur App | UNGEPRÜFT / zurückgestellt |
| RCA 55AN3D | Herstellerupdate MBoot | alles | ATSC-Gerät, fehlender Nachweis | UNGEPRÜFT / zurückgestellt |
| ORION CLB32B700 | Modell | Mainboard, Software | – | UNGEPRÜFT / weiter untersuchen (Typenschild, Infomenü) |
| DYON | – | Modell | – | UNGEPRÜFT / weiter untersuchen (Typenschild) |

**Zusammenfassung:**
- 16 Einträge, 0 freigegeben, 0 mit Nachweis A + B + C.
- 16 UNGEPRÜFT, 0 NICHT UNTERSTÜTZT (nach der Neubewertung von 17MB82S).
- 13 zurückgestellt, 1 offen, 2 weiter untersuchen.

## Auslöser für die Wiederaufnahme

1. ~~Herstellerantwort~~ (entfallen 2026-12-03). Stattdessen: Eine unabhängige technische Analyse öffentlich zugänglicher Unterlagen (Servicehandbuch, Quellcode, Updatedatei, Bootloader) zeigt einen USB-Start- oder Installationsweg ohne Schutzumgehung, mit Rückweg ([USB-06](USB-06-BERICHT.md)).
2. Veröffentlichte Treiber oder Dokumentation für SoC, Anzeige, Videoverarbeitung und Empfang einer Familie.
3. Ein von dir freigegebener Gerätetest an einem eigenen Gerät mit belegtem Rückweg, ohne Schutzumgehung.
4. Typenschild- und Infomenüangaben von ORION oder DYON, die auf eine Familie mit offenem Weg führen.
