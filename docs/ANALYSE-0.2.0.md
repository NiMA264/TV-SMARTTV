# Analyse von 0.2.0

| Fund in 0.2.0 | Problem | Lösung in 0.3 |
|---|---|---|
| `src/wege.js`: Plattformen, Regeln, Quellen im Code | Neue Plattform verlangt Codeänderung | `plattformen/<id>/` |
| `src/wege.js`: vier feste Transportwege | Nicht erweiterbar | `data/transporte.json` |
| `src/wege.js`: HDMI-Sonderfall im Code | Plattformwissen im Kern | Standard je Transport in den Daten |
| `src/export-analyse.js`: Chip- und Boardmuster im Code | Auf wenige Familien festgelegt | `data/kennungen.json` |
| `src/export-analyse.js`: Grenze 32 MB | Firmwaredateien sind größer | blockweise bis 1 GB |
| `normalisiere`: nur A-Z und 0-9 | Andere Schriften wurden zum leeren Text, Modell und Modell+ waren gleich | Unicode, Plus bleibt |
| Freigabe nur über Board und Tore | Firmware, Installer und Wegtest fehlten | neun Bedingungen |
| Eine Datenbankdatei, ein Fehler stoppt alles | Skaliert nicht | eine Datei je Eintrag, defekte ausgeschlossen |
| Erkennung nur aus Eingaben | Nicht automatisch | EDID, USB, SSDP/UPnP, mDNS, Dateien |
| Kommentar, Tests und Zielbild um zwei Geräte gebaut | Falscher Projektumfang | Referenzgeräte nur als Testdatensätze |

Im Entscheidungscode gab es keine Abfrage auf ORION oder DYON. Die Bindung lag in den Daten, Tests
und Dokumenten, die Herstellerbindung in `wege.js` und den Suchmustern.

Alle 22 Tests aus 0.2.0 bestehen unter gleichem Namen in `test/bestand.test.js`. Angepasst sind
Aufrufe und Feldnamen. Die Plattform `ohne-smart` heißt jetzt `legacy`. Die Freigabe ist strenger.
