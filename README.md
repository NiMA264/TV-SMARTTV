# TV-SMARTTV: Universal Smart TV Platform

Eine erweiterbare Plattform, die Fernseher beliebiger Hersteller erkennt, ihre Möglichkeiten
bewertet und den passenden Installationsweg wählt. Ziel ist größtmögliche Abdeckung, keine
Garantie für jedes Gerät.

> **Aktueller Stand, Praxistest an echten Geräten und offener Bedarf:**
> [docs/STAND-2026-12-04.md](docs/STAND-2026-12-04.md) — fasst zusammen, was fertig ist, was der
> erste Test an realen Fernsehern (ORION CLB32B700, DYON/HKC) ergeben hat und **welche Informationen
> fehlen, um weiterzuentwickeln**.

## Community & Feedback (Discord)

Entwicklung, Tests, Support und Ankündigungen laufen über unseren Discord.
**Wer TV-SMARTTV nutzt oder testet, tritt bitte unserem Discord bei** — so erreicht uns dein
Feedback, und wir können bei Problemen direkt helfen und gemeinsam weiterentwickeln.

👉 **Discord: https://discord.gg/nimaium**

## Ausrichtung seit 2026-12-02: USB-Nachrüstung vorhandener Fernseher

**Ziel:** Ein kompatibler Fernseher installiert TV-SMARTTV per USB-Stick und nutzt danach seinen eigenen Tuner, sein Panel, seinen Ton und seine Fernbedienung, ohne Zusatzhardware.

**Stand:**
- Kompatibilitätsdatenbank mit zwölf Pflichtfeldern, getrennter Hardware- und Softwareprüfung, und USB-Installationsablauf.
- Empfangsschicht DVB-S/S2, DVB-C und DVB-T/T2 mit Suchlauf, Senderliste und EPG in der Oberfläche, geprüft gegen eine simulierte Empfangsanlage.
- **Kein echter Fernseher ist bisher unterstützt.**
- **Entscheidung USB-05 (2026-12-02):** Für keine untersuchte Gerätefamilie ist ein vom Hersteller dokumentierter USB-Weg für ein eigenes System nachgewiesen. Der vollständige Betriebssystem-Installer für echte Fernseher ist deshalb vorläufig zurückgestellt (fehlender Nachweis, keine Unmöglichkeit); siehe [USB-05](docs/nachruestung/USB-05-ENTSCHEIDUNG.md).
- **Einstufung der 16 Einträge (2026-12-03):** 0 technisch nachgewiesen kompatibel, 15 ungeprüft, 1 für das aktuelle Systemprofil nachweislich ungeeignet (Vestel 17MB82S). Ein Herstellerupdate ergibt nie eine Freigabe. Alle bisherigen Funktionen und Testergebnisse sind gesichert, siehe [Bestandssicherung](docs/nachruestung/BESTAND-USB05.md).
- **Technischer Referenzpunkt USB-08 (2026-12-03, abgenommen):** Entwicklungsstand `fc11dee`, 430/430 Tests, 16 Profile, 0 Freigaben; Installation auf realen Fernsehern bleibt gesperrt. Keine weiteren allgemeinen Hersteller-/Bootloaderrecherchen ohne konkrete neue Hinweise. Einzelheiten und die verbindlichen Vorgaben: [Referenzpunkt USB-08](docs/nachruestung/REFERENZPUNKT-USB08.md).
- **Ziel Autostart-Menü auf dem Fernseher (2026-12-04):** Das Installationsmenü soll per USB direkt am Fernseher erscheinen (kein PC-Browser, kein Terminal). Bestandsaufnahme der nutzbaren Komponenten und der fehlenden Voraussetzungen, nur lesend, ohne Neubau: [Menü auf dem TV](docs/nachruestung/MENUE-AUF-TV-BESTAND.md). Schritte 3–7 (Erkennung, Bewertung, Bestätigung, Oberfläche, DVB-Suchlauf) sind als Software vorhanden und in Simulation/auf Dev-Hardware getestet; offen bleiben Schritte 1–2 (USB-Autostart/Boot und reales TV-Menü) sowie reale Treiber, Signatur und Recovery.

Einzelheiten: [USB-Nachrüstung](docs/nachruestung/USB-NACHRUESTUNG.md), [Phase USB-01](docs/nachruestung/USB-01-BERICHT.md) (Gerätedatenbank, Installationsadapter, Fernsehempfang, Abnahme 0.10.0), [USB-02](docs/nachruestung/USB-02-BERICHT.md) (reale Installierbarkeit: kein Gerät nachgewiesen, Bewertungen A/B/C, Download-Freigabeliste), [USB-03](docs/nachruestung/USB-03-BERICHT.md) (Philips-Befund, Sony-Quellcodeangebot, priorisierte Zielgeräte), [USB-04](docs/nachruestung/USB-04-BERICHT.md) (Nachweisprüfung, Vestel-Handbücher, Entscheidungsmatrix), [USB-06](docs/nachruestung/USB-06-BERICHT.md) (unabhängige USB-Boot-Analyse ohne Herstelleranfragen), [USB-07](docs/nachruestung/USB-07-BERICHT.md) (Bootfähigkeitsmatrix mit zwölf Punkten, Implementierung getrennt von Gerätekonfiguration, sechs Installer-Ergebnisklassen, priorisierte Übersicht), [USB-08](docs/nachruestung/USB-08-BERICHT.md) (gleichzeitige Merkmale ohne Verdeckung, Entscheidungslogik je Gerät, kompakte Entscheidungsmatrix, Nachweislücken), `node src/cli.js nachruestung`.

## Stand 0.6.0

| Plattform | Stand |
|---|---|
| Android TV / Google TV | App, im Emulator installierbar (Android 6 und 14) |
| LG webOS | App, ausführbarer Prototyp im Simulator (6.0 und 26), Installation nicht implementiert |
| alle anderen | beschrieben, **nicht unterstützt** |

| eigenständiges Legacy-System | [spezifiziert](docs/LEGACY-OS.md), **nicht implementiert** |

**Reale Geräte sind gesperrt.** Eine App ist kein Launcher und kein Betriebssystem. Beides gibt es hier nicht.

## Benutzen

`ASSISTENT.cmd` öffnet den Installationsassistenten im Browser, `START.cmd` das Textmenü.
Benötigt wird Node.js ab 22.

    node src/cli.js --help
    node src/cli.js analyse DATEI     Firmware nur lesend untersuchen
    npm test
    npm run texte                     Übersetzungen übernehmen
    npm run android:bauen             APK
    npm run android:abnahme           Abnahme im laufenden Emulator
    npm run webos:bauen               IPK
    npm run webos:abnahme             Abnahme in beiden Simulatoren
    npm run pipeline:test             APK und IPK, Kanal Test
    npm run rechte                    prüft nur lesend, wer das Projekt ändern darf
    npm run hardwarematrix            Matrix aus den Daten erzeugen
    npm run paket                     verteilbares Paket ohne Schlüssel

## Rechtliches

**Impressum:** NIMAIUM – TV-SMARTTV. Impressums- und Kontaktangaben werden lokal gepflegt und sind nicht Teil des öffentlichen Quellcodes.

**Datenschutz:** Keine Übertragung an Server von TV-SMARTTV. Einstellungen, Medienadressen und Protokolle bleiben auf diesem Gerät.

Vollständiger Text: [Impressum und Datenschutz](docs/RECHTLICHES.md). In der App unter Einstellungen, im System unter System, im Installer mit `node src/cli.js impressum`.

## Dokumentation

- [Abnahme 0.6](docs/ABNAHME-0.6.md), [P0-Prüfung](docs/P0-0.6.md), [Gerätetests, vorbereitet](docs/GERAETETESTS.md)
- [Legacy-System](docs/LEGACY-OS.md), [BSP](docs/BSP.md), [Recovery](docs/RECOVERY.md), [Hardwarematrix](docs/HARDWAREMATRIX.md)
- [Abnahme 0.5](docs/ABNAHME-0.5.md) mit den nicht erreichten Zielen, [Testprotokoll](docs/TESTPROTOKOLL-0.5.txt)
- [Plattformprüfung](docs/PLATTFORMPRUEFUNG-0.5.md) und [Roadmap](docs/ROADMAP.md)
- [Oberfläche](docs/OBERFLAECHE.md), [Legacy-TV und Analysator](docs/LEGACY-TV.md)
- [Architektur](docs/ARCHITEKTUR.md), [Erweitern](docs/ERWEITERN.md)
- [Installation](docs/INSTALLATION.md), [USB](docs/USB.md), [Toolchain](docs/TOOLCHAIN.md), [Schlüssel](docs/SCHLUESSEL.md)
- [Referenzgeräte](docs/referenz/REFERENZGERAETE.md)
- Früher: [Abnahme 0.4](docs/ABNAHME-0.4.md), [Prüfung 0.3](docs/PRUEFUNG-0.3.0.md), [Abnahme 0.3](docs/ABNAHME-0.3.md), [Analyse 0.2](docs/ANALYSE-0.2.0.md)

Versionen: Git (lokal) und vollständige Archive mit Prüfsummen in `sicherung/`.
