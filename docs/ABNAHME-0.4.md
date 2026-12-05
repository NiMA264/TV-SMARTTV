# Abnahme 0.4.0 (22.11.2026)

**Ergebnis: funktionsfähig im Sinne des Auftrags, für Emulatoren.** Eine selbst erstellte App wurde
auf zwei Android-TV-Emulatoren installiert, gestartet und mit Fernbedienungstasten bedient.
Auf realer Hardware ist nichts installiert und nichts getestet.

## Abnahmebedingung

| Nachweis | Android TV 6 (API 23) | Android TV 14 (API 34) |
|---|---|---|
| Vollständige Abnahme, letzter Stand | 49 PASS, 0 FAIL, zweimal | 49 PASS, 0 FAIL, dreimal |
| Protokoll | [API 23](nachweise/0.4.0/android-api23/protokoll.txt) | [API 34](nachweise/0.4.0/android-api34/protokoll.txt) |
| Installation, Start, Bedienung, Schließen, Wiederöffnen | PASS | PASS |
| Update, Deinstallation, Neuinstallation | PASS | PASS |
| Start aus dem Original-Launcher per Tasten | [PASS](nachweise/0.4.0/android-api23/08-aus-launcher-gestartet.png) | [PASS](nachweise/0.4.0/android-api34/08-aus-launcher-gestartet.png) |
| Update-Rückweg | automatisch | nur manuell, Android verweigert Downgrade |

Regression und neue Tests: [Testprotokoll](TESTPROTOKOLL-0.4.txt).

## Auftrag

| Phase | Punkt | Ergebnis |
|---|---|---|
| 1 | Lesend prüfen, sichern, Regressionsbasis | PASS, [Prüfung](PRUEFUNG-0.3.0.md) |
| 2 | App, Runtime, Fernbedienung | PASS |
| 2 | Reproduzierbarer Bau | PASS, zweiter Bau bytegleich auf diesem PC. Zweiter PC NOT TESTED |
| 2 | Android-Version und Architektur prüfen | PASS |
| 2 | ADB-Verbindungen erkennen | Emulator PASS, USB, Netzwerk und WLAN-Debugging nur simuliert |
| 3 | Acht Phasen, Status und Grenzen je Adapter | PASS |
| 4 | Generische Profile, Geräteklassen, HKC getrennt von DYON | PASS |
| 4 | Datenbank und Adapter erweitert | 10 Adapter, 23 Hersteller, weiterhin 1 Geräteprofil |
| 4 | Roadmap | [fertig](ROADMAP.md) |
| 5 | Vier USB-Arten, kein unbelegtes TV-Menü | PASS in der Logik, echte Datenträger NOT TESTED |
| - | Reale Hardware gesperrt | PASS, dreifach geprüft, ohne Schalter |

## Geänderte Regression

Von den 92 Tests aus 0.3.0 ist genau eine Zusicherung geändert: „kein Weg hat einen Installer“
heißt jetzt „genau die zwei ADB-Wege haben einen, sonst keiner“. Test und Freigabe müssen dort
weiterhin NICHT GETESTET und NEIN sein.

## Während der Abnahme gefunden

| Fund | Art | Behandlung |
|---|---|---|
| Kacheln in kurzen Zeilen 9 px breiter | App-Fehler | behoben, Breite wird geprüft |
| Launcher-Abfrage auf beiden Versionen unzuverlässig | Testfehler | Funktionsprüfung mit Gegenprobe |
| Android 6 hängt beim ersten Emulatorstart | Testumgebung | Neustart, dokumentiert |
| Test startete „Play Games“, dessen Google-Anmeldung erhielt Navigationstasten | Testfehler | Tasten nur noch an die eigene App. Nachgeprüft: kein Konto angelegt |

## NOT TESTED oder nicht vorhanden

- Jeder echte Fernseher, jede Box, jeder Stick. Echte Fernbedienung und HDMI-CEC.
- arm und arm64 (die App hat keinen nativen Code, ein Nachweis fehlt trotzdem).
- Android 5, 7 bis 13, 15 und neuer. Google-TV-Oberfläche.
- Medienbibliothek: wird in der App als nicht verfügbar angezeigt.
- Selbst-Update der App, Releaseschlüssel, AAB, Store.
- Installer für alle anderen neun Plattformen.
- Geräteklassen aus Modellnamen sind Hinweise. Die Monitorregel ist nicht belegt.
