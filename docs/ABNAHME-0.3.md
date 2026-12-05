# Abnahme 0.3 (22.11.2026)

Umgebung: Windows 10, Node 24.14. Reproduzieren mit `npm test` und `node src/cli.js validieren`.
Ergebnis: [Testprotokoll](TESTPROTOKOLL-0.3.txt).

## Kriterien

| Kriterium | Ergebnis | Nachweis |
|---|---|---|
| Neue Hersteller ohne Kernänderung | PASS | Test „Kriterium 1 und 2“, Programmeinstieg |
| Plattformadapter unabhängig | PASS | derselbe Test, „ein entfernter Adapter bricht die übrigen nicht“ |
| Unbekannte Geräte ohne Absturz | PASS für die getesteten Eingaben | „Kriterium 3“, 20.000 verfälschte Netzwerkpakete |
| Keine unbewiesene Freigabe | PASS | „Kriterium 4“, Tests der Engine |
| USB, LAN, WLAN nur Transportwege | PASS | „Kriterium 5“ |
| Mehrere Plattformen | PASS, nur Bewertungslogik | „Kriterium 6“ für acht Plattformen |
| Echter Programmeinstieg | PASS | CLI-Tests, Läufe über `START.cmd` |
| Bisherige Sicherheitsprüfungen | PASS | 22 von 22 in `test/bestand.test.js` |

## Komponenten

| Komponente | Implementiert | Echt getestet | Nicht vorhanden oder NOT TESTED |
|---|---|---|---|
| A Erkennung | EDID, USB-Debug, SSDP/UPnP, mDNS, Dateien, manuell | drei Bildschirme inkl. ORION, zwei Streaminggeräte im LAN | Smart-TV, USB-Debug-Gerät, echte Firmwaredatei, Linux |
| B Datenbank | alle geforderten Felder | ein Referenzprofil | Familien und Hardwareprofile sind noch leer |
| C Adapter | acht Plattformen als Profile | Bewertungslogik | Roku und VIDAA ohne lesbare Herstellerquelle |
| D Engine | Signatur, Zustimmung, Sicherung, Abbruch, Wiederherstellung | nur mit simuliertem Installer | Installer, Schlüssel, jede echte Installation |
| E Runtime | Start, Navigation, Sprache, Schriftgröße, Adapter für zwei Web-Plattformen | Browser 1920x1080, ES3-Engine | App-Pakete, echte Fernbedienung, TV-Browser, Inhalte für Apps, Medien, Netzwerk, Updates, Speichern der Einstellungen |

## Bekannte Grenzen

- SSDP-Muster für Tizen, webOS, VIDAA und Roku sind an keinem Gerät bestätigt.
- Eine Box oder ein Stick mit Android TV sieht im Netz aus wie ein Fernseher mit Android TV.
- EDID unterscheidet Monitor und Fernseher nicht.
- Samsung-Test-Apps und LG-Entwickler-Apps sind befristet. Dauerhaft führt der Weg über die Stores.
- Firmwaredateien werden nicht entpackt, komprimierte Inhalte bleiben unsichtbar.
- Suchmuster decken nur einige Chip- und Boardfamilien ab.
- Node 22 ist angegeben, getestet wurde nur Node 24.
