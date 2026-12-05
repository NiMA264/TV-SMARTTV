# Architektur 0.5

```text
A Erkennung            B Datenbank          C Adapter
src/erkennung/         data/                plattformen/<id>/
       | Beobachtung        |                    |
       +--------------------+--------------------+
                            |
                  Kompatibilitäts-Engine
                  src/kern/kompatibilitaet.js
                            |
            +---------------+----------------+
   D Installations-Engine            E Smart-TV-Runtime
   src/installation/engine.js        runtime/ + plattformen/<id>/runtime.js
```

Der Programmcode kennt keine Marke, keine Plattform und keinen Transportweg. Ein Test erzwingt das.

## Fünf getrennte Achsen

| Achse | Werte | Entsteht aus |
|---|---|---|
| Erkennung | UNBEKANNT, FAMILIE, MODELL, VARIANTE | Beobachtung und Datenbank |
| Technische Möglichkeit | DOKUMENTIERT, NICHT VERIFIZIERT, UNGEKLÄRT, NICHT VORGESEHEN, ANSCHLUSS PRÜFEN, KEIN ANSCHLUSS | Adapter und Anschluss |
| Implementierung | VORHANDEN, NICHT IMPLEMENTIERT | Installer im Adapterordner |
| Test | NICHT GETESTET, BESTANDEN, GESCHEITERT | Geräteprofil, je Methode und Transport |
| Freigabe | JA, NEIN | alle Bedingungen unten |

## Freigabe eines Weges

Alle Bedingungen müssen gelten:

1. Modell, Mainboard und Firmware stimmen exakt mit einem Profil überein.
2. Die Plattform ist belastbar belegt und widerspruchsfrei.
3. Das Verfahren ist vom Hersteller dokumentiert.
4. Der Anschluss ist belastbar belegt.
5. Ein Installer ist implementiert.
6. T1 bis T5 sind bestanden, T2, T3 und T5 mit Gerätetest.
7. Genau dieser Weg ist an diesem Gerät erfolgreich getestet.
8. Firmware nur mit Herstellerfreigabe.
9. Die Hardwareanforderungen der Methode sind belegt.

Eigene Angaben, Erkennungshinweise, Familien und Modellähnlichkeit geben nie frei.

## Installationsmodi

| Modus | Bedeutung |
|---|---|
| app | App, das Original-System bleibt |
| app-befristet | Entwickler-App, die ablaufen oder entfernt werden kann |
| launcher | Startoberfläche, nur wo die Plattform den Ersatz zulässt |
| firmware | Änderung des Betriebssystems |

Jede Methode nennt zusätzlich, was mit dem Original-Startbildschirm geschieht.

## Installationsablauf

Freigabe neu berechnen, signiertes Manifest und SHA-256 prüfen, Gerät live identifizieren,
wörtliche Zustimmung, verifizierte Sicherung, Gerät erneut identifizieren, schreiben, nachprüfen.
Jeder Fehler ab dem Schreiben führt in die Wiederherstellung, deren Ergebnis geprüft wird.

Seit 0.4 teilen sich zwei Richtlinien diesen Ablauf (`src/installation/ablauf.js`):

- `engine.js`, Gerätefreigabe: die neun Bedingungen oben. Kein Profil erfüllt sie.
- `testinstallation.js`, Testinstallation: nur nachgewiesene Emulatoren, siehe [Installation](INSTALLATION.md).

## Geräteklassen und generische Profile

Fernseher, externe TV-Box, Streaming-Stick, PC-Monitor, unbekannt, dazu Emulator als Testumgebung.
Die Plattform bestimmt nie die Klasse. Für unbekannte Hersteller liefert `src/kern/generisch.js`
nur erkannte Fähigkeiten und sichere Diagnose, beides aus `data/diagnose.json`.

## Seit 0.5

- **Assistent** (`src/assistent/`, `assistent/`): nur 127.0.0.1, Sitzungstoken, geprüfter Host und
  Herkunft. Er schreibt ausschließlich über `testinstallation.js`.
- **Firmwareanalysator** (`src/firmware/`): nur lesend, Formatwissen in `formate/`.
- **Runtime:** eine Web-Oberfläche je Plattform über `window.TVS_PLATTFORM`, siehe [Oberfläche](OBERFLAECHE.md).
- **Unterstützt** heißt: erprobt in einer Testumgebung. Ein Adapterordner allein zählt nicht.

## USB-Installer als Langziel

Der Ablauf „USB anschließen, Menü auf dem TV“ setzt eine Plattform voraus, die Programme von USB
startet. Das wird nie angenommen. Ein Adapter kann einen solchen Weg deklarieren, sobald er belegt
ist. Bis dahin ist der PC die Installationszentrale.

## Datenschutz und Sicherheit der Erkennung

- Nur Abfragen, kein Koppeln und kein Schreiben.
- Seriennummern, Geräte-IDs und Gerätenamen wie „Wohnzimmer von ...“ werden nicht übernommen.
- IP-Adressen erscheinen in der Suche, nicht im Entwicklungsauftrag.
- UPnP-Beschreibungen nur von der antwortenden lokalen Adresse, ohne Umleitung, höchstens 256 KB.
- Aus Dateien werden nur Kennungen übernommen. Nichts wird ausgeführt oder entpackt.
