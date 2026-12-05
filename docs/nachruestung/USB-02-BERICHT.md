# USB-02: Reale Installierbarkeit, Stand 2026-12-02

> **Ergebnis: Kein Fernseher ist nachweislich mit TV-SMARTTV per USB nachrüstbar.**
> Für kein untersuchtes Gerät ist ein Weg belegt, auf dem die vorhandene Firmware ein fremdes System oder eine eigene Anwendung von USB annimmt.
> Alle zehn Einträge bleiben **UNGEPRÜFT**, keine Installation ist freigegeben.
> An keinem Fernseher wurde etwas verändert und keine Signaturprüfung umgangen.
> Heruntergeladen wurden nur die zwei freigegebenen Philips-Dateien. Die Firmware von 43PUS7505/12 ist nach der nur lesenden Analyse vollständig verschlüsselt.

Der Abnahmemaßstab „nachgewiesene Installationsfähigkeit auf konkreter TV-Hardware“ ist damit **nicht erreicht**. Aus zwei Gründen ist er unter den geltenden Grenzen auch nicht erreichbar:
- Ein Nachweis braucht einen Gerätetest an einem echten Fernseher. Änderungen an echten Fernsehern sind ausgeschlossen.
- Alle dokumentierten USB-Wege sind **Herstellerupdates**. Die nehmen nur Originalfirmware an.

## Phase 1: USB-Firmwareplattformen (nur öffentlich lesbar)

Gefragt waren je Plattform sieben Punkte (1 USB-Erkennung, 2 automatisches Menü, 3 Paketformat, 4 Signatur, 5 eigene Software zulässig, 6 Wiederherstellung ohne Hardwareeingriff, 7 Hardware unter eigenem System ansteuerbar).

Quellengüte:
- A: Herstellerdokument;
- C: Community oder Quellcode;
- D: Forum.

Nur A und B zählen als Beleg.

### Vestel 17MB211 (Novatek NT72563)

| Punkt | Ergebnis |
|---|---|
| 1 USB-Erkennung | **Belegt (A):** Servicehandbuch und Vestel-Updateanleitung beschreiben ein Update im Bootvorgang, gestartet mit gehaltener OK-Taste. |
| 2 Automatisches Menü | Nein, der Start ist manuell. |
| 3 Paketformat | Herstellerformat, öffentlich nicht beschrieben. Foren nennen `upgrade_mb211.bin` (D). |
| 4 Signatur | Nicht dokumentiert. Ein Forum meldet Secure Boot bei neueren Boards (D). |
| 5 Eigene Software | Nicht dokumentiert, nicht zulässig belegt. |
| 6 Wiederherstellung | Nicht dokumentiert. |
| 7 Hardware | Unbekannt: Treiber für Anzeige, Ton, Tuner und Fernbedienung sind nicht offengelegt. |

### Vestel 17MB130

| Punkt | Ergebnis |
|---|---|
| 1 USB-Erkennung | Nur Forenangaben (D): `upgrade_mb130.bin`, OK-Taste beim Einschalten. |
| 2–7 | Nicht belegt. |

### MStar/MBoot (Beispiel RCA 55AN3D)

| Punkt | Ergebnis |
|---|---|
| 1 USB-Erkennung | **Belegt (A):** Das Handbuch beschreibt das MBoot-Update mit einer Taste beim Einschalten. |
| 2 Automatisches Menü | Nein, der Start ist manuell. |
| 3 Paketformat | `MstarUpgrade.bin`; Aufbau nur aus der Community bekannt (C). |
| 4 Signatur | Neuere Builds signiert, nur laut Community (C). |
| 5–7 | Nicht belegt. |

### Philips/TP Vision (Linux, ohne Android) – Priorität 1

| Punkt | Ergebnis |
|---|---|
| 1 USB-Erkennung | **Belegt (A):** `autorun.upg` im Stammordner eines FAT-Sticks. Laut Herstellerseiten bieten manche Modelle das Update beim Einstecken bzw. Einschalten an. |
| 2 Automatisches Menü | **Ja, für das Herstellerupdate.** Das ist der einzige dokumentierte automatische USB-Start. Er gilt nur für Philips-Pakete. |
| 3 Paketformat | `autorun.upg`, Aufbau nicht öffentlich. |
| 4 Signatur | Nicht öffentlich dokumentiert; ohne Firmwareanalyse offen. |
| 5 Eigene Software | Nicht dokumentiert. |
| 6 Wiederherstellung | Herstellerangabe: Nach einem Stromausfall setzt das Gerät das Update mit eingestecktem Stick fort. Das gilt nur für Originalfirmware. |
| 7 Hardware | Unbekannt. GPL-Quellcode gibt es laut Handbuch nur auf schriftliche Anfrage beim Hersteller. |

### LG webOS – Priorität 2

| Punkt | Ergebnis |
|---|---|
| 1 USB-Erkennung | **Belegt (A):** `.epk` vom Stick über das Menü. |
| 2 Automatisches Menü | Nein, der Start ist manuell. |
| 3 Paketformat | `.epk`; ab Version 2 signiert und verschlüsselt, nur laut Community (C). |
| 4 Signatur | Siehe 3, nicht belastbar belegt. |
| 5 Eigene Software | Für Systeme nicht dokumentiert. Community-Rooting ist ausgeschlossen, weil es Schutz umgeht. |
| 6 Wiederherstellung | Nicht dokumentiert. |
| 7 Hardware | GPL-Pakete liegen auf opensource.lge.com. Laut Software Freedom Conservancy (C) fehlen im Paket eines webOS-22-Modells die Kernelquellen. |

### Samsung Tizen – Priorität 3

| Punkt | Ergebnis |
|---|---|
| 1 USB-Erkennung | **Belegt (A):** `upgrade.msd`, nur Originalfirmware. |
| 2–6 | Nicht für fremde Software dokumentiert. |
| 7 Hardware | Quellpakete werden auf opensource.samsung.com nach Modellcode angeboten. Für kein konkretes Fernsehmodell gefunden. |

### Android TV

- App-Installation über ADB ist dokumentiert (A).
- Das ist kein Systemaustausch: Tuner, Panel und Bootablauf bleiben beim Herstellersystem.

## Phase 2: Firmwareanalyse

### Philips 43PUS7505/12 (Download Nr. 1 und 2 freigegeben und durchgeführt)

**Dateien:** Beide liegen nur unter `E:\DevTools\tvsmart-arbeit\firmware\philips\`, nicht im Repository.
- `43pus7505_12_fhi_aen.pdf`: 59 396 Bytes, SHA-256 `E2FB7485…47FF25`.
- `43pus7505_12_fus_aen.zip`: 359 089 836 Bytes, SHA-256 `49884DB9…25683B`.

**Nachweis:** `docs/nachweise/0.10.0/firmware-philips-43pus7505/` mit dem Analyseprotokoll und den beiden Leseskripten.

**Vorgehen:** nur lesend. Das Archiv wurde als Datenstrom gelesen und nicht entpackt. Nichts wurde ausgeführt oder entschlüsselt.

| Frage | Ergebnis |
|---|---|
| Plattform und Version | Firmware-Historie: **TPN206E**, „Philips 2K20 75x5/76x5 ranges“, neueste Version 203.002.225.011 vom 20.06.2022; Erstfirmware 203.002.009.041 vom 07.05.2020. |
| Firmwarestruktur | Das ZIP enthält genau eine Datei, `autorun.upg` (359 089 680 Bytes). Container mit Kennung `FWVR`, Version 2. Nur die ersten 512 Bytes sind Klartext: 225 Zeichen Kopf, dann Nullen. |
| Kopf | `model:TPN206E_203,rev:011,ChipID:671D,SWType:secure,upgrade_xboot:yes` |
| Inhalt ab Byte 512 | **Vollständig verschlüsselt:** Entropie 8,00 Bit/Byte in allen 343 MiB. Es gibt keine erkennbaren Dateisysteme, Abbilder oder Skripte; einzelne Treffer bekannter Kennungen sind Zufall in Zufallsdaten. |
| Partitionen, Dateisysteme, Bootloader, Installationsskripte, Kernel, Treiber, Tuner- und Demodulatoranbindung, Startreihenfolge | **Nicht ermittelbar.** Dazu müsste das Paket entschlüsselt werden, und Schutzmechanismen werden nicht umgangen. |
| Signatur und Integrität | Das Paket ist als `SWType:secure` gekennzeichnet und verschlüsselt. Ohne Herstellerschlüssel lässt sich kein eigenes Paket bauen, das die Firmware annimmt. Ob zusätzlich eine Signatur geprüft wird, ist ohne Entschlüsselung nicht feststellbar. |
| Recovery | `upgrade_xboot:yes`: Laut Feldname aktualisiert das Paket auch den Bootlader. Für Originalfirmware ist eine Fortsetzung nach Stromausfall dokumentiert, ein Rückweg nach einem fremden System nicht. |
| Chip | `ChipID:671D` steht im Kopf. Hersteller und Typ des SoC sind damit nicht belegt; ich ordne sie nicht zu. |

**Folgerung:** Der dokumentierte automatische USB-Weg von Philips ist für TV-SMARTTV praktisch gesperrt. Er nimmt nur verschlüsselte Herstellerpakete an. In der Datenbank bleibt das Signaturfeld trotzdem UNGEPRÜFT, weil eine eigene Analyse nach den Regeln kein belastbarer Beleg ist (Güte E). Der neue Eintrag `philips-43pus7505` (Rolle Modell) hält den Befund fest.

### Übrige Plattformen

**Nicht durchgeführt.** Es gibt keine freigegebene, rechtmäßig verfügbare Firmwaredatei:
- Vestel/MStar: Firmware geht nur an Servicepartner. Forenkopien werden nicht verwendet.
- Philips (Nachtrag nach Freigabe des Portals):
  - Das alte Downloadportal (`p4c.philips.com`, `download.p4c.philips.com`) ist abgeschaltet (Fehler 530).
  - Das TP-Vision-Supportportal `tv-sound-monitors.philips.com` lädt nur ohne „www“. Es ist eine skriptgesteuerte Seite ohne lesbare Firmwareliste; der eingebaute Browser blockiert die Domain.
  - Die Firmware-Historie auf philips.de verlinkt den aktuellen Dateiserver `firmware.nettvservices.com`. Dort liegen die Firmwarearchive nach dem Schema `<modell>_<region>_fus_aen.zip`.
  - Existenz, Größe und Datum sind nur per HEAD-Abfrage geprüft, ohne Inhalt zu übertragen (siehe Freigabeliste).
- LG: Downloads auf opensource.lge.com sind durch ein reCAPTCHA geschützt. Das darf ich nicht lösen. Die LG-Supportseite des Modells 55UR73006LA lieferte 404.
- Samsung: Kein Quellpaket für ein konkretes Fernsehmodell gefunden.

Das Analysewerkzeug für Updatedateien (`node src/cli.js analyse DATEI`, nur lesend) ist vorhanden. Ein Lauf ist erst nach Freigabe einer Datei möglich.

### Download-Freigabeliste (Vorschlag, nichts davon heruntergeladen)

| Nr. | Hersteller | Modell | Datei | Quelle | Version | Größe | Lizenz | Erwarteter Erkenntnisgewinn | Stand |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Philips | 43PUS7505/12 („4K UHD LED Smart TV“, kein Android) | `43pus7505_12_fhi_aen.pdf` (Firmware-Historie) | https://firmware.nettvservices.com/files/4/43pus7505_12/43pus7505_12_fhi_aen.pdf (von philips.de verlinkt) | 203.002.225.011 laut philips.de | 59 396 Bytes (Stand 22.02.2023) | Herstellerdokument | Versionsfolge, Plattformbezeichnung (TPM-Kennung) | **heruntergeladen und ausgewertet** |
| 2 | Philips | 43PUS7505/12 | `43pus7505_12_fus_aen.zip` (Firmware mit `autorun.upg`) | https://firmware.nettvservices.com/files/4/43pus7505_12/43pus7505_12_fus_aen.zip (TP-Vision-Dateiserver, gleiches Verzeichnis wie Nr. 1) | vermutlich 203.002.225.011 (gleiches Änderungsdatum wie die Historie); prüfe ich nach dem Download | 359 089 836 Bytes (≈ 359 MB, Stand 22.02.2023) | Philips/TP-Vision-Nutzungsbedingungen, nicht eingesehen; Archiv kann Lizenztexte enthalten | Aufbau von `autorun.upg`, Verschlüsselung und Signatur, Partitionen und Dateisysteme, Bootloader, Updateablauf, Kernel und Treiber (soweit unverschlüsselt) | **heruntergeladen und ausgewertet**: Version 203.002.225.011 laut Historie, Inhalt verschlüsselt |
| 2b | Philips | 43PUS7805/12 (optional, zum Vergleich) | `43pus7805_12_fus_aen.zip` | https://firmware.nettvservices.com/files/4/43pus7805_12/43pus7805_12_fus_aen.zip | offen | 631 937 035 Bytes (≈ 632 MB) | wie Nr. 2 | Zeigt, ob zwei Modellreihen dasselbe Paketformat und dieselbe Signatur nutzen | freigabefähig, nur bei Bedarf |
| 3 | LG | webOS-Plattform passend zu 55UR73006LA | GPL-Quellpaket (`.tar.gz`) | opensource.lge.com | offen | offen | GPL/LGPL | Kernel, Treiber, Hinweise auf Tuner und Demodulator, Bootablauf | **nicht freigabefähig**: Download nur mit reCAPTCHA, also nur durch dich |
| 4 | LG | 55UR73006LA | Firmware `.epk` | lg.com/de Support | offen | offen | LG-Bedingungen | Signatur und Verschlüsselung des Pakets | **nicht freigabefähig**: Modellseite lieferte 404 |
| 5 | Samsung | konkretes Tizen-Modell (offen) | Open-Source-Paket | opensource.samsung.com | offen | offen | GPL/LGPL | Kernel und Treiber | **nicht freigabefähig**: kein Modell zugeordnet |

Eine Firmwareanalyse kann nur zeigen, **ob** ein Weg gesperrt ist. Belegen kann sie die Nachrüstbarkeit nicht. Dafür bleibt ein Gerätetest nötig.

## Phase 3: Kompatibilitätsdatenbank mit drei Bewertungen

Jedes Gerät hat drei getrennte Bewertungen (`src/nachruestung/felder.js`, `BEWERTUNGEN`):

| | Bewertung | Felder | Besonderheit |
|---|---|---|---|
| **A** | USB-Erkennung des TV-SMARTTV-Mediums | offizielles USB-Update | Erfüllt nur mit einem Gerätetest des TV-SMARTTV-Mediums. Ein belegtes Herstellerupdate allein ergibt UNGEPRÜFT mit Hinweis. |
| **B** | Installationsfähigkeit (eigenes System) | Betriebssystem, Installationsweg, Signatur, Recovery | |
| **C** | Funktionsfähigkeit | Modell, Mainboard/SoC, Speicher, Anzeige/Ton, **Netzwerk** (neues 13. Pflichtfeld), Fernbedienung/CEC, Tuner, Tunertreiber | |

Freigabe nur, wenn A, B und C erfüllt sind.

| Eintrag | Rolle | A | B | C | Gesamt |
|---|---|---|---|---|---|
| ORION CLB32B700 | Testgerät | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT |
| DYON (Modell unbekannt) | Testgerät | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT |
| RCA 55AN3D | Modell | UNGEPRÜFT (Update belegt, Medium nicht) | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT |
| Vestel 17MB211 | Familie | UNGEPRÜFT (Update belegt, Medium nicht) | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT |
| Vestel 17MB130 | Familie | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT |
| Philips 43PUS7505/12 | Modell | UNGEPRÜFT (Update belegt, Medium nicht) | UNGEPRÜFT (Paket verschlüsselt, eigene Analyse) | UNGEPRÜFT | UNGEPRÜFT |
| Philips (TP Vision) | Plattform | UNGEPRÜFT (Update belegt, Medium nicht) | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT |
| LG webOS | Plattform | UNGEPRÜFT (Update belegt, Medium nicht) | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT |
| Samsung Tizen | Plattform | UNGEPRÜFT (Update belegt, Medium nicht) | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT |
| Android TV | Plattform | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT | UNGEPRÜFT |

Anzeigen mit `node src/cli.js nachruestung liste` bzw. `nachruestung pruefen ID`.

## Phase 4: Installer

`src/nachruestung/installer.js`; Kommandozeile `node src/cli.js nachruestung …`:

| Baustein | Umsetzung |
|---|---|
| Automatische Profilwahl | `erkennen --modell M` oder `--board B`. Nur bei exakter Modellnummer (Modell oder Testgerät) oder exaktem Mainboard-Code (Familie). Schreibweise wird normalisiert. Ähnliche Namen (z. B. `CLB32B701`, `17MB211S`) ergeben kein Profil, Mehrdeutigkeit auch nicht. Plattformen werden nie automatisch gewählt. |
| Prüfung des Mediums | Ordner eines USB-Sticks (`--medium ORDNER`): `tvs-installation.json` mit Abbild, Prüfsumme, Gerät, Ed25519-Signatur und Größenbegrenzung. |
| Anzeige der Kompatibilität | A/B/C in `liste`, `pruefen`, `erkennen`, `installieren`. |
| Prüfung der Wiederherstellbarkeit | Vor dem Bestätigungsdialog. Ohne belegte Recovery des Geräts und ohne Herstellerbeleg für den Rückweg des Verfahrens wird nicht einmal gefragt. |
| Bestätigungsdialog | Nennt Gerät, Verfahren, Ersetzen der Firmware, Rückweg und den einzutippenden Text. Er erscheint nur, wenn alles davor nachgewiesen ist; bei allen echten Geräten erscheint er daher nicht. |
| Sperren | Jede fehlende Voraussetzung sperrt. Für echte Geräte gibt es keinen Schreibadapter. Ein USB-Menü wird nur beim automatischen Start mit Gerätetest erwartet. |

Geprüft mit 15 Einheitstests in `test/nachruestung.test.js`.

## Phase 5: Fernsehempfang

> Alle Empfangsprüfungen laufen gegen die **simulierte Empfangsanlage**. Das ist kein realer Satelliten-, Kabel- oder Antennenempfang.

**Prüfstand** (echte Oberfläche, `os/oberflaeche/test/pruefstand/`): 7 von 7 Abläufen bestanden, 22 Bildschirmfotos in `docs/nachweise/0.10.0/pruefstand-usb02/`.

| Ablauf | Prüft |
|---|---|
| kein-signal | Gespeicherte Liste, Antenne abgezogen (jeder Transponder 0 % Signal): „Kein Empfang“ mit Prüfanleitung auf dem Bildschirm, kein Bild vorgetäuscht. Bild 20. |
| nur-antenne | Tuner kann nur DVB-T/T2: Die Ersteinrichtung bietet nur den Antennensuchlauf an. Bild 21. |
| tuner-defekt | Empfangsteil vorhanden, aber nicht nutzbar: Grund im Klartext, kein Suchlauf. Bild 22. Korrigiert: Vorher stand dort der interne Schlüssel. |
| ohne-tuner | Gerät ohne Tuner: ehrliche Meldung. |
| fernsehen, neustart, beschaedigt | Wie bisher, u. a. verschlüsselter Sender abgelehnt und Sicherung der Senderliste. |

**Regression:** Die großen Regressionsläufe (x86 145 Prüfungen, ARM64 130) wurden für x86-010f und arm64-010c nicht wiederholt. Geändert haben sich seit dem letzten Lauf nur ein Feld im Wiedergabe-Messereignis und die Anzeige von Tuner-Fehlergründen. Beides decken die Fernsehabnahme und der Prüfstand ab.

**Verschlüsselte Sender:** Die Prüfung läuft über SDT und Scrambling-Bits; abgelehnt mit Begründung, im Prüfstand und im Emulator geprüft (T3).

**RAM und Ressourcen des Gesamtsystems:** im Emulator gemessen (Gast mit 1024 MB; belegt = MemTotal − MemAvailable, also Kernel und alle Prozesse):

| Phase | x86_64: System belegt | x86_64: RSS Oberfläche | ARM64: System belegt | ARM64: RSS Oberfläche |
|---|---|---|---|---|
| Suchlauf (DVB-C/T, 10 Proben) | 44 MB | 5 MB | 80 MB | 6 MB |
| Bedienung (Startseite, Listen, Programmführer) | 56 MB | 15 MB | 107 MB | 23 MB |
| Radio (MP2) | 46 MB | 16 MB | 102 MB | 24 MB |
| SD-Wiedergabe 720×576 | 56 MB | 24 MB | 108 MB | 34 MB |
| HD-Wiedergabe 1920×1080 mit Untertiteln | **62 MB** | 30 MB | **121 MB** | 41 MB |

Höchstwerte je Phase. Die Läufe heißen `fernsehen-x86-usb02` und `fernsehen-aarch64-usb02`, beide 29/29 bestanden. Sie laufen auf den Abbildern x86-010f und arm64-010c, die die Änderungen dieser Phase enthalten.

**Einordnung:**
- Das Gesamtsystem braucht unter 130 MB RAM. Fernseher haben typischerweise 512 MB bis 2 GB, belegt ist das für kein Modell.
- Bei ARM64 liegen die Werte höher: größerer Kernel und andere Speicherverwaltung im Gast.
- HD in Software ruckelt im Emulator weiterhin. Auf einem Fernseher wäre der Hardware-Dekoder des SoC nötig.
- Speicherrahmen: Die VHDX ist auf 103,43 GB gewachsen, bei einem nutzbaren Rahmen von 113 GB (115 GB minus 2 GB Reserve).

**Simuliert und real getrennt:**
- Jedes Protokoll trägt `empfang: simuliert`, `geraeteerfolg: false` und einen Hinweis.
- Die Empfangsdiagnose zeigt „Testanlage (simuliert)“, die Ersteinrichtung „Tuner: Testanlage“. Fehlermeldungen der Testanlage sagen „simulierte Testanlage“.
- Ein Linux-DVB-Adapter für echte Tuner ist vorhanden, an Hardware aber **ungetestet**.

## Phase 6: Abschluss

| Thema | Stand |
|---|---|
| Tatsächlich untersuchte TV-Modelle und Mainboards | 4 Modelle (ORION CLB32B700, DYON ohne Modellangabe, RCA 55AN3D, **Philips 43PUS7505/12 mit Firmwareanalyse**), 2 Mainboards (Vestel 17MB211, 17MB130), 4 Plattformen (Philips/TP Vision Linux, LG webOS, Samsung Tizen, Android TV). Online geprüfte Supportseiten: Philips 43PUS7505/12 und 43PUS7009/12, LG 55UR73006LA. |
| Bestätigte USB-Installationswege für TV-SMARTTV | **Keine.** |
| Bestätigte USB-Wege für Herstellerupdates | Vestel 17MB211 (manuell), MStar/MBoot RCA 55AN3D (manuell), Philips `autorun.upg` (automatisch), LG `.epk` (manuell), Samsung `upgrade.msd` (manuell). Nur Originalfirmware. |
| Nicht bestätigte Installationswege | Installation eines fremden Systems auf allen Plattformen; Philips `autorun.upg` ist nach eigener Analyse verschlüsselt (`SWType:secure`), ein eigenes Paket ist ohne Herstellerschlüssel nicht herstellbar; Paketformate von Vestel, MStar und LG; Vestel 17MB130 (nur Foren). |
| Unterstützte Tuner und Treiber | Auf echter Hardware: keine. Simulierte Anlage: DVB-S/S2, DVB-C, DVB-T/T2. Linux-DVB-Adapter (DVBv5) ungetestet. Tunertreiber der Fernseher nicht offengelegt. |
| Recovery-Möglichkeiten | Nur für Herstellerupdates teilweise beschrieben (Philips: Fortsetzung nach Stromausfall). Für fremde Systeme nirgends. |
| Belegquellen | Je Eintrag in `data/nachruestung/geraete/*.json` mit Güte A–E. Neu: Philips „Linux TV“-USB-Seite und GPL-Angebot im Handbuch (A), philips.de-Supportseite (A), opensource.lge.com (A), SFC-Prüfung (C), opensource.samsung.com (A), Forenhinweise zu Vestel (D). |
| Noch fehlende Voraussetzungen | (1) Ein Gerät, dessen Firmware nachweislich ein eigenes System oder eine eigene Anwendung von USB annimmt, belegt mit Herstellerdokument. (2) Klärung der Signatur je Gerät. (3) Ein freigegebener Gerätetest mit belegtem Rückweg. (4) Offengelegte oder ermittelte Treiber für Anzeige, Ton, Videodekoder, Tuner, Netzwerk und Fernbedienung. (5) Für die Firmwareanalyse eine freigegebene Datei (siehe Download-Freigabeliste). |

**Weiterhin UNGEPRÜFT sind alle zehn Einträge.** Davon sind die echten Fernseher und Familien: ORION CLB32B700, DYON, RCA 55AN3D, Philips 43PUS7505/12, Vestel 17MB211 und 17MB130. Dazu kommen die Plattformen Philips (TP Vision), LG webOS, Samsung Tizen und Android TV.
