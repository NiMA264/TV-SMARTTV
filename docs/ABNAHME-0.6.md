# Abnahme 0.6.0 (22.11.2026)

Alle Prüfungen liefen am PC, in Emulatoren und in LGs Simulatoren. **Kein echtes Gerät wurde verändert oder getestet.**

## 1. Entwicklungsstand

| Bereich | Stand | Grad |
|---|---|---|
| Test- und Releasesignaturen | getrennte Kanäle, fail-closed, derselbe Schlüssel in beiden sperrt beide | implementiert, getestet |
| Releasebau | Pipeline mit sieben Sperren, Passwort nur im Terminal | implementiert, **nie mit echtem Releaseschlüssel gelaufen** |
| Testbau | APK und IPK aus einer Pipeline, Manifest beider Pakete signiert | implementiert, getestet |
| adb | kein USB-Gerät, Server ohne Sperre wird abgelehnt | implementiert, getestet |
| Installieren, Aktualisieren, Entfernen | drei getrennte Fähigkeiten, Zustand vor dem Schreiben erneut geprüft | Android im Emulator |
| Simulation | jedes Ergebnis trägt den Vermerk SIMULATION | implementiert |
| Assistent | Identifikation je Merkmal, Hardware, App/Launcher/Betriebssystem mit Voraussetzungen, Risiko, Sicherung, Rückweg und vier Nachweisstufen | implementiert, im Browser geprüft |
| TV-Oberfläche | Programmtasten blättern, Kachel „Art: App“, Barrierefreiheitsbaum repariert | Android und webOS |
| Analysator | SoC-Familien, GPT, Partitionslisten, Ton, Decoder, Panel, Standby, 16 Bereiche | an selbst erzeugten Dateien |
| Hardwarematrix | 8 SoC-Familien, 5 Funktionen, 11 Bausteine | **0 von 8 unterstützbar** |
| Legacy-System | [Spezifikation](LEGACY-OS.md), [BSP](BSP.md), [Recovery](RECOVERY.md) | spezifiziert, nicht implementiert |
| Gerätetests | [vorbereitet](GERAETETESTS.md) | nicht ausgeführt |

## 2. Testergebnisse

Getrennt abgelegt je Plattform unter `docs/nachweise/0.6.0/`. Die Ordner `android-api23`, `android-api34`,
`webos-6.0` und `webos-26` enthalten den jeweils letzten Lauf, `laeufe/` und `stabilitaet-webos/` alle anderen.

| Prüfung | Ergebnis |
|---|---|
| Regressionen | 288 Tests, 0 Fehler (0.5.0: 175) |
| Bestand 0.5.0 | Tests im frischen Klon, APK bytegleich, IPK inhaltsgleich, Abnahmen 88/88/63/63 |
| Android TV 6 Emulator | 115 PASS, zweimal |
| Android TV 14 Emulator | 115 PASS, zweimal |
| webOS 6.0 Simulator | 78 PASS in den letzten 2 Läufen allein. Gesamtbild unten |
| webOS 26 Simulator | 78 PASS in den letzten 2 Läufen allein. Gesamtbild unten |
| Kontrast, Wege zur Funktion | 4,5:1 und höchstens 4 Tasten erfüllt |

### Abnahmekriterien

| Nr. | Kriterium | Ergebnis |
|---|---|---|
| 1 | Bestand reproduzierbar | **erreicht** |
| 2 | Schlüsselverwaltung abgesichert | **teilweise.** Kanäle getrennt, adb gesperrt, Releasebau verriegelt. Das Projekt ist weiter für alle Konten änderbar (`npm run rechte`), die Rechte setzt der Besitzer |
| 3 | Android TV und webOS bestehen ihre Prüfungen | **erreicht, mit Einschränkung**: bisherige Prüfungen unverändert enthalten, webOS mit gelegentlichen Ausfällen der Umgebung |
| 4 | Assistent unterscheidet App, Launcher, Betriebssystem | **erreicht** |
| 5 | Analysator an echter TV-Firmware geprüft | **nicht erreicht**, auf Entscheidung des Besitzers offen ausgewiesen |
| 6 | Architektur des Legacy-Systems spezifiziert | **erreicht** als Spezifikation |
| 7 | keine Änderung an echten Fernsehern | **erreicht** |

### Gefunden und behoben

| Fund | Wirkung | Behandlung |
|---|---|---|
| `kanal` im Manifest nie geprüft | ein Testschlüssel hätte Releases signieren können | Kanaltrennung |
| adb nutzt den persönlichen Schlüssel, Doku sagte anderes | jedes damit gekoppelte Gerät hätte unser adb angenommen | USB gesperrt, Doku korrigiert |
| Kachelreihen fehlten im Barrierefreiheitsbaum des WebView | Screenreader hätten Kacheln verschwiegen | leere Reihen nicht mehr im DOM, 24 von 24 Auszügen vollständig |
| Wiederöffnen lieferte leeren Baum, **auch in 0.5.0** (6 von 16) | dasselbe nach jedem Neustart der Oberfläche | WebView bleibt erhalten: 0 von 16, je achtfach in der Abnahme |
| Titel „Installé comme application“ abgeschnitten | unleserlich bei großer Schrift | kürzere Titel, neue Prüfung in acht Sprachen |
| grünes Etikett „Installierbar“ bei unbekanntem Gerät | wirkte wie ein Geräteerfolg | „Nur Simulation“, gelb |
| eingetippte Quelle galt als Selbstauskunft | Vertrauen wäre fälschbar gewesen | Feld wird verworfen |

### Gescheiterte Läufe, nicht verschwiegen

- Android 14: 99/2 und 100/1 vor den zwei Barrierefreiheitskorrekturen (`gescheitert-lauf-0`, `-1`).
- webOS 6.0: Bildschirmfoto, Ton und Video hingen zeitweise. **Dasselbe unveränderte 0.5.0 scheiterte genauso**
  (2 von 3 Läufen). Nach der Korrektur am Prüfstand scheiterten 2 von 15 unverfälschten Läufen, beide
  gleichzeitig um 21:49 auf beiden Simulatoren. **Ursache nicht geklärt.**
- Runde 2 webOS (28/9 und 9/1) ist ungültig: Eine Gegenprobe von mir lief gleichzeitig.
- Keine Prüfung wurde gelockert. Neu sind 27 Prüfungen in den Abnahmen.

## 3. Technische Grenzen

- Ein Emulator- oder Simulatorerfolg ist kein Geräteerfolg. Fernbedienungen, arm und arm64 sind ungetestet.
- adb kann den persönlichen Schlüssel nicht ersetzen. Echte Trennung braucht ein eigenes Windows-Konto.
- Test- und Releasepakete tragen verschiedene Schlüssel und aktualisieren einander nicht.
- Die Android-App bleibt nach „Zurück“ im Hintergrund, bis Android sie räumt. Zerstört das System nur die
  Activity, kann der leere Baum wieder auftreten. Mit einem Screenreader ist nichts getestet.
- webOS: Programmtasten 33 und 34 sind von LG nicht belegt und nur eingespeist. Kein Installer.
- Vega OS braucht einen eigenen Adapter und lässt sich auf diesem Windows-PC nicht bauen.
- Für keinen Fernseher ohne App-System ist ein sicherer Weg zu einem eigenen System belegt. Bootloader,
  Treiber, Lizenzen und Recovery fehlen für jede untersuchte SoC-Familie.
- Speicherbedarf des Legacy-Systems ist Entwurf, nicht gemessen.

## 4. Offene Arbeiten

1. **Projektrechte setzen**, dann `npm run rechte`. Erst danach ist Kriterium 2 erreicht.
2. Releaseschlüssel durch den Besitzer erzeugen, ersten Releasebau begleiten.
3. TV-Firmware mit klaren Rechten, etwa eine Datei des Besitzers für sein eigenes Gerät.
4. Ursache der webOS-6.0-Ausfälle klären.
5. Freigabeprozess und Entwicklung für Gerätetests, zuerst Android TV mit getrenntem Konto.
6. webOS-Installer über LGs CLI, Developer Mode durch den Besitzer.
7. Fire OS als nächster Adapter, Tizen danach.
8. Legacy-System: Stufe O1 (Abbild in QEMU), Entwicklerboard einer SoC-Familie für O2.
9. Screenreader-Test, RTL- und CJK-Sprachen, arm-Nachweis.
10. Speicher: `pruefung-0.5.0` (428 MB), Schnappschüsse und Downloads sind entbehrlich, gelöscht wird nur nach Freigabe.
