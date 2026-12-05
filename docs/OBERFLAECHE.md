# Gemeinsame Smart-TV-Oberfläche 0.5

```text
runtime/kern.js        Zustand, Navigation, Texte (ES3)
runtime/ansicht.js     Darstellung, Dialoge, Spieler (ES3)
runtime/stil.css       Gestaltung für 1080p, skaliert
runtime/web-medien.js  Medienadressen für Web-Plattformen
        |
        | window.TVS_PLATTFORM
        |
plattformen/<id>/runtime.js
```

Android lädt dieselbe Seite aus den App-Assets. Ohne WebView, bei `isLowRamDevice` oder nach einem
Absturz des Renderers übernimmt die native Oberfläche mit `Kern.java`. Ein Differenztest mit 5.000
Tasten hält beide Bedienlogiken gleich.

## Schnittstelle `window.TVS_PLATTFORM`

Alles ist optional. Was fehlt, zeigt die Oberfläche als nicht verfügbar.

| Funktion | Rückgabe |
|---|---|
| `apps(sprache)`, `medien(sprache)`, `netzwerk(sprache)`, `updates(sprache)` | Liste aus `{id, titel oder key, detail oder detailKey}`, wirft bei Fehler |
| `starte(seite, eintrag)` | wirft bei Fehler |
| `verbindung()` | `verbunden`, `getrennt` oder `unbekannt` |
| `beobachte(fertig)` | ruft `fertig()` bei geänderten Daten |
| `beenden()` | verlässt die App |
| `speicher` | `{lies(key), schreibe(key, wert)}`, sonst localStorage |

Dialoge für Module: `TVS_OBERFLAECHE.frage`, `eingabe`, `spiele`, `aktualisiere`.

## Funktionsstand

| Funktion | Android TV | webOS | Tizen |
|---|---|---|---|
| Startbildschirm, Navigation, acht Sprachen, zwei Schriftgrößen | getestet | getestet | nur Vorschau |
| App-Übersicht | getestet | **nicht möglich**, keine dokumentierte Schnittstelle | nein |
| Medienbibliothek | lokale Dateien, getestet | nur Adressen, getestet | nur Vorschau |
| Netzwerkstatus | getestet | getestet | nein |
| Einstellungen bleiben nach Neustart | getestet | getestet | nein |

## TV-Regeln

- 5 % Sicherheitsrand, kleinste Schrift 24 px bei 1080p.
- Fokus über Fläche, weißen Rand und Textfarbe.
- Höchstens neun Kacheln im DOM, keine Animationen, Schatten, Flexbox oder Grid.
- Auf webOS übernimmt die Bildschirmtastatur die Fernbedienung: Zurück schließt sie, OK speichert.

## Sprachen

Deutsch, Englisch, Französisch, Spanisch, Italienisch, Portugiesisch, Türkisch, Polnisch. Änderungen
in `runtime/texte.json`, dann `npm run texte`. Die sechs neuen Übersetzungen hat kein Muttersprachler
geprüft. Schriften von rechts nach links und CJK fehlen.

## Seit 0.6

- Programm runter und hoch blättern um ein Blatt. Android 166 und 167, auch Bild auf und ab.
  webOS 33 und 34: von LG nicht belegt, im Simulator nur eingespeist.
- Einstellungen zeigen „Art: App“: weder Launcher noch Betriebssystem.
- Zurück am Start legt die Android-App in den Hintergrund, statt sie zu zerstören. Grund: Ein neuer WebView
  im selben Prozess lieferte oft einen leeren Barrierefreiheitsbaum, auch schon in 0.5.0. Der Preis ist
  Speicher im Hintergrund, bis Android den Prozess räumt. Zerstört das System nur die Activity,
  kann der Fehler wieder auftreten. Mit einem Screenreader ist nichts getestet.
