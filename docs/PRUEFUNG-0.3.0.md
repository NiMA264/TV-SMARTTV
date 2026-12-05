# Phase 1: Prüfung von 0.3.0 auf echte Implementierbarkeit

Sicherung: `sicherung/TV-SMARTTV-0.3.0.zip`, 59 Dateien, gegen das Original per SHA-256 verglichen,
SHA-256 des ZIP `54B4C73B58D158D54B80B2E6DF660E1352887AFFA9DE549309319A9199461CF8`.
Regressionsbasis: 92 von 92 Tests grün vor jeder Änderung.

| Befund in 0.3.0 | Folge | Lösung in 0.4.0 |
|---|---|---|
| Freigabe verlangt einen bestandenen Installationstest | Eine erste Testinstallation war unmöglich | zweite Richtlinie „Testinstallation“, nur Emulatoren. Die Gerätefreigabe bleibt gleich streng |
| Manifest an Modell, Board und Firmware gebunden | Eine App hätte je TV-Modell neu signiert werden müssen | App-Manifest bindet Plattform, App, Version und Prüfsumme, der Plan bindet das Gerät |
| Schreibablauf steckte in der Freigabe-Engine | Zweite Richtlinie hätte ihn kopiert | gemeinsamer Ablauf in `src/installation/ablauf.js` |
| Kein Entfernen | Update- und Deinstallationstest unmöglich | Aktion `entfernen` im selben Ablauf |
| Engine nicht an das Programm angebunden | Nie über den Einstieg testbar | CLI und Menü |
| Keine Geräteklassen | Box, Stick und Monitor wirkten wie Fernseher | fünf Klassen plus Testumgebung |
| Web-Runtime als einzige Runtime | Alte Android-TVs haben teils keinen brauchbaren WebView | native Umsetzung aus derselben Textquelle, per Differenztest verglichen |
| Adapter waren nur Beschreibungen | Keiner konnte installieren | Android TV / Google TV implementiert, alle anderen weiter als NICHT IMPLEMENTIERT gemeldet |
