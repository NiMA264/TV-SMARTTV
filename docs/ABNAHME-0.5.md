# Abnahme 0.5.0 (22.11.2026)

Alle Nachweise stammen aus Emulatoren und Simulatoren. **Reale Hardware wurde nicht verändert und nicht getestet.**

## Abnahmebedingungen

| Nr. | Bedingung | Ergebnis | Nachweis |
|---|---|---|---|
| 1 | Bisherige Regressionstests | **erreicht**, eine Zusicherung angepasst (unten) | [Testprotokoll](TESTPROTOKOLL-0.5.txt) |
| 2 | Android TV installierbar und funktionsfähig | **erreicht** im Emulator, je 88 Prüfungen, je zweimal | [API 23](nachweise/0.5.0/android-api23/protokoll.txt), [API 34](nachweise/0.5.0/android-api34/protokoll.txt) |
| 3 | Zweite Plattform als ausführbarer Prototyp | **erreicht**: webOS, je 63 Prüfungen, je zweimal | [6.0](nachweise/0.5.0/webos-6.0/protokoll.txt), [26](nachweise/0.5.0/webos-26/protokoll.txt) |
| 4 | Kern ohne Herstellerabhängigkeit | **erreicht** | Wächtertests für Kern und Runtime, neue Plattform und neues Format ohne Kernänderung |
| 5 | Analysator liefert belegte Ergebnisse | **teilweise**: an fremder Linux-Firmware belegt, **an TV-Firmware nicht getestet** | [Legacy-TV](LEGACY-TV.md) |
| 6 | Keine reale Hardware verändert | **erreicht** | Sperre unverändert, nur Emulatoren und Simulatoren benutzt |
| 7 | Fehlende Unterstützung transparent | **erreicht** | Assistent, Reiter „Unterstützung“ |

## Phasen

| Phase | Ergebnis |
|---|---|
| 1 Absichern | Sicherung mit 131 Prüfsummen, aus dem Archiv 141 Tests grün. Git mit Tag `v0.4.0`. [Schlüssel getrennt](SCHLUESSEL.md). [Toolchain untersucht](TOOLCHAIN.md) |
| 2 Mehrplattform | [Fünf Plattformen geprüft](PLATTFORMPRUEFUNG-0.5.md), webOS als IPK gebaut und ausgeführt |
| 3 Oberfläche | [Eine Runtime](OBERFLAECHE.md) für Android und webOS, nativer Rückfall |
| 4 Legacy | [Klassifikation](LEGACY-TV.md) mit Beleggraden, lesender Analysator mit acht Formaten |
| 5 Assistent | `ASSISTENT.cmd`: sechs Antworten je Gerät, Testinstallation im Emulator durchgespielt |

## Nicht erreichte Ziele

1. **webOS-Installation auf einem Gerät.** Das IPK ist gebaut, `ares-install` nie gelaufen. Es gibt
   keinen webOS-Installer. Der Simulator führt den Paketinhalt aus, installiert ihn aber nicht.
2. **App-Übersicht auf webOS.** Keine dokumentierte Schnittstelle, wird als nicht verfügbar angezeigt.
3. **Lokale Medien auf webOS.** Kein dokumentierter Dateizugriff, dort nur Medienadressen.
4. **Eigene Startoberfläche.** Auf keiner Plattform implementiert. Für webOS, Tizen, Roku und VIDAA
   ist kein Verfahren belegt, auf Fire TV ist Home nicht abfangbar.
5. **Tizen, Fire TV, Roku, VIDAA.** Keine ausführbare App, keine Unterstützung.
6. **Analysator an echter TV-Firmware.** Keine lizenzrechtlich saubere Datei. MStar- und
   MediaTek-Prüfer sind nur an selbst erzeugten Dateien getestet.
7. **Legacy-Forschung ist lückenhaft.** RAM-Größen meist unbekannt, Realtek, HiSilicon und Amlogic
   nicht untersucht, Netzwerkhardware, Grafik- und Eingabetreiber für kein Board belegt.
8. **Nachrüstung von Fernsehern ohne Smart-System.** Kein sicherer Weg belegt.
9. **Leistung auf schwacher Hardware.** Nur mit gedrosselter CPU und im Emulator gemessen.
10. **Weltweite Sprachen.** Acht Sprachen, sechs davon ungeprüft übersetzt, kein RTL, kein CJK.

## Nicht getestet

- Echte Fernseher, Boxen, Fernbedienungen, arm und arm64.
- webOS 1.x bis 5.x und 22 bis 25. Android außer 6 und 14.
- Automatischer Rückfall bei fehlendem WebView, wenig RAM oder Absturz des Renderers. Getestet ist
  die native Oberfläche, per Schalter erzwungen.
- Start aus dem Original-Launcher per Tasten (in 0.4.0 getestet, hier nur die Anmeldung beim Launcher).
- Linux und macOS als Host, Bau auf einem zweiten PC.

## Geänderte Regression

„App verlangt keine weitreichenden Rechte“ erlaubt jetzt genau vier zusätzliche Leserechte für die
Medienbibliothek und verbietet ausdrücklich Internet- und Vollzugriff. Alle anderen Zusicherungen
der 141 Tests sind unverändert.

Im Abnahmeskript für Android wurden vier Prüfungen an die neue Oberfläche angepasst: Medien zeigen
die Bitte um Zugriff statt „nicht verfügbar“, acht statt zwei Sprachen, Netzwerktext je Sprache,
Kachelbreite mit der Rundung des WebView (2 px bei 320 dpi).

## Während der Abnahme gefunden

| Fund | Behandlung |
|---|---|
| webOS-Tastatur übernimmt die Fernbedienung, Eingabe war nicht speicherbar | Bedienhinweis, Ablauf getestet |
| Seitenwechsel bis 589 ms auf gedrosselter CPU | Kacheln wiederverwendet, p95 jetzt rund 20 ms |
| Leere weiße Bildschirmfotos galten als bestanden | Aufnahme korrigiert, leere Bilder fallen durch |
| Neuer Lauf überschrieb die Nachweise von 0.4.0 | aus Git wiederhergestellt, Nachweise je Version |
| Simulator hinterließ rund 3 GB in Windows-Temp | Ursache behoben, [Altlasten gelistet](TOOLCHAIN.md) |
| Zwei Läufe versehentlich gleichzeitig auf einem Emulator | verworfen, nacheinander wiederholt |
