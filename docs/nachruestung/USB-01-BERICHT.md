# Phase USB-01: Reale Gerätekompatibilität und Fernsehempfang, Stand 2026-12-02

> **Kein Fernseher ist bisher unterstützt.** Jede Empfangsprüfung lief gegen die simulierte Empfangsanlage im Abbild.
> Das ist kein realer Satelliten-, Kabel- oder Antennenempfang. An keinem Fernseher wurde etwas verändert.

## Phase 1: Kompatibilitätsdatenbank

Neu erfasst wurden neben den Pflichtfeldern:
- Herkunft und **Güte jeder Quelle**:
  - A: Herstellerdokument;
  - B: Datenblatt;
  - C: Community oder Quellcode;
  - D: Forum oder automatisch erzeugte Antwort;
  - E: eigene Angabe.

  Nur A und B zählen als Beleg.
- Die ausdrückliche Trennung zwischen **offizieller Firmwareaktualisierung per USB** und **Installation eines fremden Systems**.
- Fernbedienung zusammen mit HDMI-CEC.
- Tuner- und Demodulatortreiber.

**Rollen:**

| Rolle | Bedeutung |
|---|---|
| Modell | ein reales Fernsehmodell aus Herstellerunterlagen |
| Familie | nachweislich gleiches Mainboard bzw. gleiche Firmwarefamilie; gilt **nie** automatisch für ähnlich benannte Modelle |
| Plattform | nur, was für die ganze Plattform eines Herstellers dokumentiert ist |
| Testgerät | eigene Testgeräte |

| Eintrag | Rolle | Offizielles USB-Update | Fremdes System per USB | Signatur | Gesamt |
|---|---|---|---|---|---|
| ORION CLB32B700 | Testgerät | nicht belegt (nur USB-Cloning im Hotelmodus) | nicht belegt | unbekannt | UNGEPRÜFT |
| DYON (Modell unbekannt) | Testgerät | nicht belegt | nicht belegt | unbekannt | UNGEPRÜFT |
| RCA 55AN3D | Modell | **belegt** (Handbuch: MBoot-Update, Taste beim Einschalten) | nicht belegt | neuere MStar-Builds signiert (nur Community, C) | UNGEPRÜFT |
| Vestel 17MB211 (Novatek NT72563) | Familie | **belegt** (Servicehandbuch: Update im Bootvorgang, OK-Taste) | nicht belegt | nicht dokumentiert | UNGEPRÜFT |
| Vestel 17MB130 | Familie | nur Forenangaben (D) | nicht belegt | nicht dokumentiert | UNGEPRÜFT |
| Samsung Tizen | Plattform | **belegt** (upgrade.msd, nur Originalfirmware) | nicht dokumentiert | Sicherheitsleitfaden: signiert (nicht belastbar) | UNGEPRÜFT |
| LG webOS | Plattform | **belegt** (.epk über das Menü) | nicht belegt | epk ab v2 signiert und verschlüsselt (C) | UNGEPRÜFT |
| Philips (TP Vision, ohne Android) | Plattform | **belegt** (autorun.upg, Angebot beim Einschalten) | nicht belegt | nicht dokumentiert | UNGEPRÜFT |
| Android TV / Google TV | Plattform | je Hersteller | nur App über ADB dokumentiert | – | UNGEPRÜFT |

**Bewusst nicht als „nicht erfüllt“ gewertet:** Dass ein Weg für fremde Systeme nicht dokumentiert ist, beweist nicht, dass er unmöglich ist. Solche Felder bleiben UNGEPRÜFT. Die Meldung an den Benutzer ist in beiden Fällen dieselbe: „Dieser Fernseher wird von TV-SMARTTV derzeit nicht unterstützt.“ mit Begründung.

**Ausgeschlossen:** Community-Rooting-Wege (z. B. für webOS) umgehen Schutzmechanismen und kommen nicht in Frage.

## Phase 2: USB-Installationsadapter

`data/nachruestung/adapter.json` (Daten) und `src/nachruestung/adapter.js` (Prüfung):

| Adapter | Art | Start | Aufruf belegt | Paket belegt | Wiederherstellung belegt | Aktivierbar |
|---|---|---|---|---|---|---|
| Vestel: Update im Bootvorgang | Herstellerupdate | manuell (OK-Taste) | A | nein | nein | nein |
| MStar/MBoot: MstarUpgrade.bin | Herstellerupdate | manuell | A | nur C | nein | nein |
| Philips: autorun.upg | Herstellerupdate | automatisch | A | nein | nein | nein |
| Samsung: upgrade.msd | Herstellerupdate | manuell | A | A (nur Originalfirmware) | nein | nein |
| LG: .epk | Herstellerupdate | manuell | A | nur C | nein | nein |
| Android TV: App über ADB | App | manuell | A | A | A | nein (kein Systemaustausch) |
| TV-SMARTTV-Installationsmedium | fremdes System | unbekannt | nein | nein | nein | nein |

**Bedingungen für „aktivierbar“:**
- Der Adapter installiert ein **fremdes System**. Ein Herstellerupdate nimmt nur Originalfirmware an und bleibt deshalb immer gesperrt, auch vollständig belegt.
- Aufruf, Paketanforderungen und Wiederherstellung sind **belastbar** belegt (Güte A).
- Ein **Gerätetest** bestätigt den Weg.

**Ablauf ohne aktivierbaren Adapter:** Der Installationsablauf (acht Schritte) sperrt bei Schritt 2 mit den Gründen des Adapters. Schritt 3 unterscheidet zwei Startarten:
- **Manueller Start:** Der Ablauf nennt das belegte Verfahren.
- **Automatischer Start:** Er gilt nur mit Gerätetest. Kein Autostart wird behauptet.

Geprüft mit `npm test`: Sperren, Startarten, Rollen und Quellengüte. Die Kommandozeile bietet dafür `node src/cli-nachruestung.js usb-wege|adapter|pruefen`. Ein Simulationsadapter wird nur in den Tests übergeben und ist im Produkt nicht erreichbar.

## Phase 3: Fernsehempfang

**Empfangsschicht** (`os/oberflaeche/empfang/`, herstellerneutral):
- Empfangswege DVB-S/S2 (LNB, 22 kHz, DiSEqC 1.0), DVB-C und DVB-T/T2.
- Suchlauf automatisch, manuell und als Netzsuche über die NIT.
- SI-Tabellen PAT, PMT, SDT, NIT, EIT und TDT/TOT.

**Übergabe an den Spieler:**
- Der Adapter schreibt nur die PIDs des gewählten Programms (PAT, PMT, Bild, Ton, Untertitel) als Transportstrom.
- Der Spieler wählt das Programm per PMT. Er erhält dazu `#tvs:prog=SID,ton=PID,ut=PID`.

**Ton- und Untertitelwahl:**
- Die Tonspur wird nach PID dekodiert. Am Tonausgang des Emulators ist die richtige Spur nachgewiesen: Deutsch 1000 Hz, Englisch 500 Hz.
- DVB-Untertitel (EN 300 743) werden dekodiert und in das Bild eingeblendet. Eine Warteschlange fasst vier Anzeigesätze.
- Die Testdaten-Untertitel bestätigt zusätzlich ein unabhängiger Dekoder: der dvbsub-Dekoder von FFmpeg in `test/dvbsub_pruefung.c`.

**Programmführer:**
- Er ist mit der echten Senderliste verknüpft.
- Es gibt zwei Ansichten: die Übersicht aller Sender (jetzt/danach) und die Sendungen ab jetzt je Sender.

**Senderliste:**
- Gespeichert in `senderliste.conf` und `senderliste.sicherung`.
- Ist die Hauptdatei beschädigt, wird aus der Sicherung geladen und die Hauptdatei wiederhergestellt (Prüfstandsablauf „beschaedigt“).

**Fehlermeldungen:**

| Fall | Meldung | Geprüft |
|---|---|---|
| Verschlüsselter Sender | „verschlüsselt – nicht unterstützt“ | Prüfung gegen SDT und Scrambling-Bits im Strom, im Emulator geprüft |
| Kein Signal beim Abstimmen | Hinweis „kein Empfang“ | Empfangsschicht in Einheitstests geprüft; der Bildschirmtext in der Oberfläche ist im Emulator **nicht** eigens geprüft |
| Kein Tuner | ehrliche Meldung, kein Suchlauf | im Emulator geprüft |

**HD-Leistung** (gemessen, nicht geschönt):
- Testfall: MPEG-2 1920×1080 mit Software-Dekodierung unter QEMU ohne Beschleunigung (TCG), 2 vCPU.
- In 5 s wurden 20–30 Bilder angezeigt und 74–85 verworfen.
- Last: CPU 110–120 %, Speicher (RSS) etwa 30 MB.

Der Emulator schafft HD in Software also **nicht** flüssig. Auf einem Fernseher müsste der Hardware-Dekoder des SoC genutzt werden. Dafür fehlt jeder Gerätenachweis.

**DAB/DAB+:** nicht umgesetzt. Kein geeigneter Empfänger ist nachgewiesen. Die Ersteinrichtung bietet DAB deshalb nicht an.

## Phase 4: Oberfläche

**Startseite:**
- Reihenfolge: 1 Fernsehen, 2 Sender und Favoriten, 3 Programmführer, 4 Radio, 5 Smart-Apps, 6 Medien, 7 Einstellungen.
- Danach folgen Netzwerk, System, Neustart und Ausschalten.
- Raster mit 4 Spalten.

**Smart-Apps:** Die Ansicht zeigt ehrlich den Stand: nur die eingebauten Funktionen, keine App-Plattform.

**Ersteinrichtung nach dem ersten Start:**
- Sie erkennt vorhandene Empfangsteile und bietet nur deren Suchläufe an.
- Ohne Tuner gibt es keinen Suchlauf, sondern einen Hinweis.
- „Später“ verschiebt die Einrichtung.

**Navigation:** Die bisherigen Funktionen sind über die x86-Regression mit 145 Prüfungen abgesichert (Phase 5).

## Phase 5: Emulatorabnahme (Abbild 0.10.0)

> Alle Empfangsprüfungen laufen gegen die **simulierte Empfangsanlage** im Abbild, mit deterministischen Testdaten. Das ist kein realer Satelliten-, Kabel- oder Antennenempfang.

| Prüfung | x86_64 | ARM64 |
|---|---|---|
| Einheitstests Empfangsschicht (`empfang_test.sh`) | 84/84 und FFmpeg-Gegenprobe der Untertitel | – (hostseitig) |
| Prüfstand der echten Oberfläche (4 Abläufe, 19 Bildschirmfotos) | bestanden | – (hostseitig) |
| Nachrüstung, Adapter, Installationssperren (`npm test`) | 423/423 | – (plattformunabhängig) |
| Fernsehabnahme `os-abnahme-fernsehen.mjs` | **28/28** (`fernsehen-x86-4`) | **28/28** (`fernsehen-aarch64-1796187735807`; HD 36 Bilder, 79 verworfen, CPU 113 %) |
| Regression `os-abnahme-08.mjs` / `os-abnahme-arm64.mjs` | **145/145** (`regression-x86-010`, 61 min) | **130/130** (`arm64-1796187960570`, 51 min; u. a. U-Boot verweigert fremd signierte Kernel) |

**Fernsehabnahme x86_64 im Einzelnen:**
- Ersteinrichtung bietet Satellit, Kabel und Antenne an, kein DAB.
- DVB-S/S2-Netzsuche mit DiSEqC: 3 Transponder, 6 TV- und 3 Radiosender.
- DVB-C: 4 TV, 1 Radio; ein Transponder mit fehlerhaften Daten wurde erkannt; 59 s.
- DVB-T/T2: 5 TV, 1 Radio; 37 s.
- Senderliste mit 15 Fernsehsendern; Taste bis Bild p95 174 ms.
- Programmführer: 20 Sender, davon 16 mit EPG.
- HD-Bild mit 1920×1080, Programmwechsel, Radio nur mit Ton.
- Der verschlüsselte Sender wird abgelehnt.
- Liste und Favoriten bleiben nach dem Neustart erhalten.
- Ohne Tuner: kein Suchlauf und eine ehrliche Meldung.

Die Nachweise liegen unter `docs/nachweise/0.10.0/os/`.

## Installationsgröße

Gemessen mit `dumpe2fs` an den gebauten Dateien in `dist/os/0.10.0`. Die Angaben sind in MB (10^6) und gerundet.

**Belegt im Systemdateisystem** (Oberfläche, FFmpeg, Kernelmodule ohne Kernel, simulierte Testdaten von etwa 4,8 MB):

| | x86_64 | ARM64 |
|---|---|---|
| Belegt | 61,0 MB | 52,3 MB |
| Dateisystem gesamt | 100,7 MB | 83,9 MB |

**Kernel:** x86_64 6,6 MB (bzImage); ARM64 13,7 MB (Image) bzw. 6,0 MB als FIT (`tvs.itb`).

**Speicherbedarf zur Laufzeit:**
- Oberfläche im Leerlauf: etwa 5 MB RSS.
- HD-Wiedergabe: 30–41 MB RSS.
- Die Abnahme lief mit 512 MB RAM (Regression) und 1024 MB RAM (Fernsehen).

**Gesamte Medien** (Teilungen mit Leerraum für A/B-Aktualisierung, Daten und Wiederherstellung):

| Datei | Größe |
|---|---|
| x86_64 `disk.img` | 226,6 MB |
| ARM64 `disk.img` | 247,5 MB |
| ARM64 `installation.img` | 155,2 MB |

Die Installationsmedien passen auf jeden USB-Stick ab 1 GB.

**Speicherrahmen auf dem Entwicklungsrechner:**
- Die VHDX hat nach beiden Bauten 100,88 GB, bei einem Rahmen von 115 GB mit 2 GB Reserve.
- Berichtigung: Früher war die Größe in GiB angegeben. Der Rahmen gilt in GB (10^9).

## Was für die erste reale Nachrüstung fehlt

1. **Ein belegter Installationsweg für ein fremdes System** an mindestens einem konkreten Modell. Er muss Aufruf, Paketformat und Wiederherstellung umfassen, belegt mit Herstellerunterlagen (Güte A). Bisher sind nur offizielle Firmwareaktualisierungen dokumentiert, und die nehmen ausschließlich Originalfirmware an.
2. **Die Signaturfrage je Gerät**, belastbar geklärt. Signatursperren werden nicht umgangen.
3. **Ein Gerätetest mit Wiederherstellung** an einem Gerät, dessen Veränderung freigegeben ist. Zurzeit sind Änderungen an echten Fernsehern ausgeschlossen.
4. **Treiber des konkreten SoC:**
   - Anzeige;
   - Ton;
   - Hardware-Videodekoder für HD;
   - Tuner und Demodulator (Linux-DVB-Adapter vorhanden, an Hardware **ungetestet**);
   - Fernbedienung (IR) und HDMI-CEC.
5. **Ein Abbild für die Zielarchitektur** im Flash- und RAM-Rahmen des Geräts.
