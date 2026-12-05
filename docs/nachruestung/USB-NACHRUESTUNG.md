# USB-Nachrüstung vorhandener Fernseher: Stand 2026-12-02

## Ziel und Abgrenzung

**Ziel:** Ein kompatibler Fernseher installiert TV-SMARTTV von einem USB-Stick. Danach arbeitet er ohne zusätzliche Hardware als Smart-TV und nutzt weiter seinen eigenen Tuner, sein Panel, seinen Ton und seine Fernbedienung.

**Nicht unterstützte Geräte:** Sie bekommen die Meldung „Dieser Fernseher wird von TV-SMARTTV derzeit nicht unterstützt.“ mit Begründung.

**Ausgeschlossen:**
- Entwicklungsplatinen;
- TV-Boxen und Sticks;
- USB-Tuner;
- Umbauten;
- RockPro64 und ODROID-C4 als Hauptprojekt.

Deren Stände bleiben erhalten. Gelöscht wurde nichts.

> **Ehrlicher Gesamtstand:** Kein echter Fernseher ist unterstützt. Für keinen ist ein USB-Installationsweg nachgewiesen.
> Die Empfangsfunktionen laufen gegen eine simulierte Empfangsanlage. Kein Fernseher wurde verändert.

## 1. Aufbau

**Am PC (Node.js, nur lesend):**
- Erkennung und Kompatibilitätsdatenbank (`src/nachruestung/`, `data/nachruestung/geraete/`).
- Getrennte Hardware- und Softwareprüfung.
- USB-Wege je Plattform.
- Installationsablauf: `node src/cli.js nachruestung …`.

**Auf dem Fernseher (eigenes System, C):**
- Hardwareabstraktion mit dem neuen Modul `empfang`.
- Empfangsschicht `os/oberflaeche/empfang/` mit den Adaptern:
  - `linux-dvb`: Linux-DVB-API des Fernsehers;
  - `simuliert`: Testanlage.
- Oberfläche mit Fernsehen, Radio, Suchlauf, Senderliste, Programmführer und Empfangsdiagnose (`app/fernsehen.c`).

**Herstellerneutralität:** Marken, Modelle und Geräteangaben stehen nur in `data/`. Tests prüfen, dass der Kern, die Empfangsschicht und die Bewertung keine Herstellernamen enthalten.

## 2. Kompatibilitätsprüfung (Priorität B)

**Zwölf Pflichtfelder je Gerät** (`src/nachruestung/felder.js`), getrennt geprüft:

| Hardware | Software |
|---|---|
| Hersteller und genaue Modellbezeichnung | Installiertes Betriebssystem |
| Mainboard und SoC | Bootloader und Installationsweg |
| Arbeitsspeicher und interner Flash | USB-Updatefähigkeit |
| Display- und Audiotreiber | Signaturanforderungen |
| Fernbedienung | Recovery-Möglichkeit |
| Vorhandene DVB-Tuner | |
| Verfügbare Treiber für diese Tuner | |

**Regeln:**
- Ein Feld ist nur erfüllt, wenn ein **belastbarer Beleg** es trägt: Datenblatt, Handbuch, Herstellerdokument, Foto, Export oder Gerätetest.
- Suchauszug, Vermutung und eigene Angabe zählen nicht.
- Fehlt etwas, ist es **UNGEPRÜFT**, nie automatisch kompatibel.
- Ein belegter Gegenbefund ergibt **NICHT UNTERSTÜTZT**.
- **UNTERSTÜTZT** gilt nur, wenn alle zwölf Felder belegt erfüllt sind.

**Begründungen** bei fehlender Unterstützung: kein unterstützter Installationsweg, Signatur verhindert die Installation, Hardware oder Treiber unbekannt, Speicher reicht nicht, Wiederherstellung nicht gewährleistet.

**Empfehlung:** Für jedes ungeprüfte Feld nennt die Prüfung nur lesende Wege zur Klärung: Typenschild, Datenblatt, Servicemenü nur ansehen, EDID, Analyse der offiziellen Updatedatei, Bootloader-Analyse, GPL-Quellcode. Herstelleranfragen entfallen (2026-12-03). Zusatzhardware wird nie empfohlen; ein Test prüft das.

**Datenbank heute:**

| Gerät | Rolle | Hardware | Software | Gesamt |
|---|---|---|---|---|
| ORION CLB32B700 | Testgerät | UNGEPRÜFT (nur Modell belegt) | UNGEPRÜFT | UNGEPRÜFT, nicht unterstützt |
| DYON, Modell unbekannt | Testgerät | UNGEPRÜFT (Modell fehlt) | UNGEPRÜFT | UNGEPRÜFT, nicht unterstützt |

## 3. USB-Installationsmanager (Prioritäten A und E)

`src/nachruestung/installer.js` bildet den gewünschten Ablauf ab. Jeder Schritt braucht einen Nachweis:

| Nr. | Schritt | Voraussetzung |
|---|---|---|
| 1 | USB-Stick eingesteckt | Manifest `tvs-installation`, SHA-256 des Abbilds, Ed25519-Signatur, Gerät im Manifest |
| 2 | Fernseher erkennt das Medium | Installationsweg belegt **und** am Gerät getestet |
| 3 | Installationsmenü erscheint | nur mit Gerätetest-Nachweis; sonst „nicht nachgewiesen“. **Kein Autostart wird behauptet** |
| 4 | Kompatibilität geprüft | Gesamtstatus UNTERSTÜTZT |
| 5 | Bestätigung | wörtlich `INSTALLIEREN <id>` |
| 6 | Installation | Recovery belegt; **für echte Geräte gibt es keinen Schreibadapter**, der Schritt bleibt gesperrt |
| 7, 8 | Neustart, eigene Oberfläche | nur Simulation |

**Simulation:** Alle acht Schritte durchläuft nur ein Prüfeintrag mit `simulation: true`. Die Datenbank lehnt solche Einträge ab. Echte Einträge enden immer bei „GESPERRT“, mit der Meldung und Begründung.

## 4. USB-Wege je Plattform (Priorität A)

Die Übersicht entsteht aus den Plattformadaptern und ihren Quellen (`node src/cli.js nachruestung usb-wege`):

| Plattform | Herstellerupdate per USB | App per USB-Stick | Installationsweg über USB | Eigenes System per USB |
|---|---|---|---|---|
| Android TV / Google TV | möglich, nicht verifiziert | möglich, nicht verifiziert | dokumentiert (ADB, installiert eine **App**) | nicht belegt |
| Samsung Tizen | dokumentiert (nur Originalfirmware) | nicht vorgesehen | nicht vorgesehen | nicht belegt |
| LG webOS | ungeklärt | ungeklärt | ungeklärt | nicht belegt |
| Fire OS, Roku, Titan OS, VIDAA, Linux-TV | ungeklärt | ungeklärt | ungeklärt | nicht belegt |
| Legacy-TV, proprietäre Systeme | ungeklärt | nicht vorgesehen | ungeklärt | nicht belegt |

Ergänzend aus `docs/LEGACY-TV.md` (Phase 0.6):

**Vestel 17MB211:**
- Das Herstellerverfahren startet ein Software-Update von USB beim Einschalten, mit gehaltener OK-Taste (Herstellerdokument).
- Ob es unsignierte Software annimmt und wie die Wiederherstellung geht, ist nicht belegt.

**MStar-Plattformen:**
- Der Bootloader führt Update-Skripte von USB aus (Community-Quellen).
- Ein beschädigter Bootloaderbereich braucht laut Reparaturforen externes Programmieren. Das wäre ein Hardwareeingriff und ist ausgeschlossen.

**Folgerung:**
- Die aussichtsreichsten Kandidaten für eine echte USB-Nachrüstung sind ältere Linux-Fernseher, deren Bootloader dokumentierte USB-Updates ausführt (MStar, Vestel).
- Vor jeder Freigabe müssen drei Punkte am konkreten Gerät belegt sein: keine Signaturpflicht oder eine Herstellerfreigabe, ein Rückweg ohne Hardwareeingriff, und Treiber für Panel, Ton, Infrarot und Tuner.
- Bei Android TV ist nur die App-Stufe belegt (ADB), nicht der Austausch des Systems.

## 5. Empfangsschicht und Oberfläche (Prioritäten C und D)

| Funktion | Stand |
|---|---|
| DVB-S/S2 | Abstimmung mit Universal- und Einband-LNB, ZF, 13/18 V, 22 kHz, DiSEqC 1.0 (Eingänge A–D); Netzsuche ab Starttransponder; manuell |
| DVB-C | automatischer Suchlauf 114–858 MHz (8-MHz-Raster, 6900/6875 kSym/s); Netzsuche über NIT; manuell mit Symbolrate und Modulation |
| DVB-T/T2 | automatischer Suchlauf VHF K5–12 und UHF K21–69, je T2 und T; PLP; logische Kanalnummern |
| DAB/DAB+ | **nicht umgesetzt**: Die Linux-DVB-API bietet dafür keinen nutzbaren Weg. Die Oberfläche sagt das, statt etwas vorzutäuschen |
| SI-Tabellen | PAT, PMT (Video, Ton, DVB-Untertitel, Videotext-Untertitel, Sprachen), SDT, NIT, EIT jetzt/danach und Zeitplan, TDT/TOT; Texte in ISO 6937, ISO 8859-1/-5/-15, UTF-8 und UCS-2 |
| Senderliste | TV, Radio, Favoriten; Sortierung nach logischer Kanalnummer; gespeichert mit Prüfsumme (eine beschädigte Datei wird abgewiesen) |
| Programmführer | jetzt/danach und Zeitplan, Uhrzeit aus der TDT des Senders |
| Ton- und Untertitelwahl | Auswahl je Sender, gespeichert. Bei echtem Tuner gibt der Datenstrom nur die gewählte Tonspur weiter. Die Darstellung von Untertiteln im Spieler fehlt noch |
| Empfangsdiagnose | Sperre, Signal, SNR, Bitfehlerrate, Fehlerblöcke, verworfene Tabellen, Hinweis bei fehlendem Empfang |
| Fehlerbehandlung | kein Signal, falsche Symbolrate oder Modulation, falscher DiSEqC-Eingang, Frequenz außerhalb des LNB-Fensters, CRC-Fehler, Abbruch, Gerät ohne Tuner |
| Bild und Ton im Fernsehbetrieb | `linux-dvb`: PES-Filter auf `dvr0` an den vorhandenen Videoadapter, **nicht erprobt**. Simulation: ohne Bild, die Oberfläche sagt das ausdrücklich |

**Profile:**
- Die Emulatorprofile nutzen `empfang=simuliert`.
- RockPro64 und ODROID-C4 melden `empfang=keins`.
- Ein Fernseherprofil würde `empfang=linux-dvb` und `empfang.ort=/dev/dvb/adapter0` nennen.

**Startseite:** „Fernsehen“ und „Radio“ sind hinten angefügt, damit die bisherigen Kacheln für die Emulator-Abnahmen ihre Plätze behalten.

## 6. Nachweise (`docs/nachruestung/nachweise/`)

**Einheitstests Empfang** (`empfang_test.txt`, 77/77):
- Erwartungswerte aus den Normen: CRC-Prüfwert, MJD-Beispiel aus EN 300 468, DiSEqC-Bytes.
- Alle Suchlaufwege und Sonderfälle.

**Testdaten:**
- `medien/erzeuge-dvb.py`, unabhängig vom C-Leser geschrieben und zweimal bytegleich erzeugt.
- Netze und Namen sind frei erfunden.
- Gegenprobe mit FFmpeg aus dem Zielsystem (`dvb-gegenprobe.txt`): Programme, Codecs, Sprachen und Untertitelarten stimmen. FFmpeg dekodiert keine DVB-Zeichensätze; diese prüfen die handgeprüften Bytefolgen der C-Tests.

**Prüfstand der Oberfläche** (`pruefstand/`):
- Echter Oberflächencode, echtes LVGL 9.6 und die echte Empfangsschicht, mit Speicherbild und gescripteten Tasten.
- Drei Abläufe bestanden:
  - Suchlauf Satellit, Kabel und Antenne, Senderliste, Sender, Ton und Untertitel, Favorit, Programmführer, Diagnose, Programm +, Radio und Favoriten;
  - Neustart mit gespeicherter Liste, manueller Suchlauf ohne Empfang;
  - Gerät ohne Tuner.
- 17 Bildschirmfotos.

**Weitere Prüfungen:**
- `npm test` mit neuen Prüfungen in `test/nachruestung.test.js`: Datenbank, getrennte Prüfung, Belege, Installationsablauf, keine Zusatzhardware, Herstellerneutralität.
- Neue C-Dateien übersetzen ohne Warnung. Der Linux-DVB-Adapter ist gegen die Kernel-Kopfdateien übersetzt.

**Nicht gelaufen:**
- Neuer Abbildbau.
- QEMU-Abnahme der Emulatorprofile, weil der Speicher es nicht zulässt (VHDX 93,45 GiB, Abbruchschwelle 100 GB).
- Test auf einem echten Fernseher.

## 7. Abschlussbericht

1. **Welche echten Fernseher und Plattformen können wir nachweislich unterstützen?** Keine. Kein Gerät und keine Plattform erfüllt die zwölf Felder belegt.
2. **Welche Geräte bleiben ungeprüft?**
   - ORION CLB32B700: nur das Modell ist belegt.
   - DYON: das Modell fehlt.
   - Alle Plattformen in Abschnitt 4: das eigene System per USB ist nirgends belegt.
3. **Welche lassen eine direkte USB-Installation zu?**
   - Für TV-SMARTTV als System: keine nachgewiesen.
   - Belegt sind nur Herstellerupdates mit Originalfirmware (Samsung) und, bei Android TV, die App-Installation über ADB.
   - Vestel und MStar haben dokumentierte USB-Updatewege. Ihre Signatur- und Recovery-Lage ist offen.
4. **Welche Tuner- und Suchlauffunktionen sind implementiert?** DVB-S/S2 mit LNB und DiSEqC, DVB-C und DVB-T/T2 mit automatischem und manuellem Suchlauf sowie Netzsuche, Senderliste, Favoriten, EPG, TV/Radio, Ton- und Untertitelwahl, Empfangsdiagnose und Fehlerbehandlung. DAB ist nicht umgesetzt.
5. **Welche Funktionen sind nur simuliert?**
   - Der gesamte Empfang: die Testanlage statt eines Tuners.
   - Schritte 2 bis 8 des Installers: nur mit einem Prüfeintrag.
   - Der Linux-DVB-Adapter und die Bildwiedergabe aus dem Tuner sind übersetzt, aber nie gelaufen.
6. **Was fehlt bis zur ersten echten USB-Nachrüstung?**
   1. Ein konkreter Fernseher mit vollständig belegten zwölf Feldern, zuerst Modell, Mainboard und SoC, ermittelt nur lesend: Typenschild, Servicemenü ansehen, offizielle Updatedatei analysieren.
   2. Ein belegter USB-Installationsweg, den der Bootloader ohne Umgehung von Schutzmechanismen annimmt (unsigniert oder vom Hersteller freigegeben).
   3. Ein Rückweg ohne Hardwareeingriff, am Gerät erprobt, mit vollständiger Sicherung.
   4. Treiber für Panel, Ton, Infrarot, Standby und Tuner. Sie müssen aus dem GPL-Quellcode des Herstellers stammen oder als Linux-DVB-Treiber nutzbar sein, mit geklärten Nutzungsrechten.
   5. Ein Board-Support-Paket und ein Schreibadapter für genau dieses Gerät.
   6. Ein Gerätetest mit gesonderter Freigabe des Besitzers. Jede Änderung an einem echten Fernseher braucht diese Zustimmung.
