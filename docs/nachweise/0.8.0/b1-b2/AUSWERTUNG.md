# 0.8.0 Phase 1: B1 Eingabeprüfung und B2 Navigationsstabilität (2026-11-24/25)

## B1: sichtbare Fehlermeldung für ungültige Medienadressen

Vorher (0.7.0): `ansicht.js` schloss den Dialog vor der Prüfung, `web-medien.js` verwarf eine
ungültige Adresse mit `if (!erlaubt(a)) return;`. Kein Hinweis, nichts gespeichert.

Jetzt:
- `TVS_WEB_MEDIEN.pruefe()` nennt den ersten Fehlergrund: leer, Protokoll, Leerzeichen, Länge über
  2000, Dateiart, Liste voll (200), Speichern gescheitert.
- `eingabe(key, fertig)` lässt den Dialog offen, wenn `fertig` einen Grund zurückgibt. Der Grund steht
  in `#eingabe_fehler` (`role="alert"`, eigener Rahmen), und der Fokus bleibt im Feld.
- Texte gibt es in allen 8 Sprachen. Sie enthalten bewusst kein `http://`, weil die gebaute Seite keine
  externen Adressen enthalten darf (bestehender Test).

Tests: `test/medienadresse.test.js` (15). Der echte Seitencode läuft dafür im DOM-Nachbau
`test/dom-nachbau.js`, deterministisch und ohne Zeitgrenzen. Gegenprobe am Stand 0.7.0: 14 von 15
scheitern. Nur „Zurück schließt ohne Speichern“ bestand schon vorher.

### Ursache des webOS-Eingabeverlusts gefunden (offener Produktverdacht aus 0.7.0)

Der erste webOS-6.0-Lauf mit dem neuen B1-Abnahmeschritt
(`webos-6.0-b1-lauf1-fremdzeichen/`, 73 PASS, 9 FAIL) zeigte im Eingabemitschnitt:

| ms nach Öffnen des Dialogs | Ereignis |
|---|---|
| 0 | `ebene` → `offen dialog` (OK-keydown öffnet den Dialog, Fokus im selben Druck ins Feld) |
| 6–13 | `tastatur sichtbar` (Bildschirmtastatur öffnet sofort) |
| 33–46 | `input insertText`, Feldlänge **1**, bevor das Werkzeug seinen Text einfügt |
| danach | eigener Text kommt dazu: „36 von 35 Zeichen“, Adresse beginnt nicht mehr mit `http` |

Im Gutfall (Ton gespeichert) öffnete sich die Tastatur erst mit dem eigenen Text, und es kam kein
fremdes Zeichen. Mechanismus: Die Bildschirmtastatur bekommt den Rest des OK-Drucks, der den Dialog
geöffnet hat, und tippt ihre markierte Taste vor die Adresse. In 0.7.0 wurde die Adresse dadurch
ungültig und lautlos verworfen, was als „Eingabe verloren“ erschien. Ob es nur auftritt, wenn die
Tastatur schneller ist als das Loslassen der Taste, entscheidet das Timing. Das erklärt, warum der
Fehler nur gelegentlich auftrat und mit Last häufiger wurde.

Behebung in `ansicht.js`: Wird gerade eine Taste gehalten, bekommt das Feld den Fokus erst beim keyup
dieser Taste. Das ist ein Ereignis, keine Wartezeit; Zeitgrenzen sind unverändert. Ohne Tastendruck
(Klick, native Hülle) bleibt es beim sofortigen Fokus.

Regressionstest `test/eingabefokus.test.js` (4): Eine nachgestellte Tastatur tippt ein `q`, wenn ein
Feld den Fokus bekommt, solange eine Taste gehalten wird. Gegenprobe am alten Stand: 3 von 4 scheitern.

Der Mitschnitt der webOS-Abnahme erfasst jetzt zusätzlich `data` und die ersten 8 Zeichen des Felds je
`input`, damit ein fremdes Zeichen künftig direkt sichtbar ist.

## B2: Fernbedienungsnavigation

Befund: Schnelle Einzeltasten verliert die Web-Seite schon in 0.7.0 nicht. Die Gegenprobe zeigt das:
„20 Tasten in 1 s“ besteht auch am alten Stand. Zwei echte Schwachstellen gab es aber:

1. Android-Hülle (`WebOberflaeche.java`): Tasten vor dem Ende des Seitenladens wurden verworfen. Jetzt
   werden bis zu 20 gepuffert und danach in Reihenfolge nachgereicht.
2. Gehaltene Pfeiltasten (20–30 Wiederholungen/s) stauen sich auf langsamen Geräten, und die Markierung
   läuft nach. Jetzt gilt höchstens eine Wiederholung je 100 ms, gemessen an der Erzeugungszeit des
   Ereignisses. Das ist umgesetzt im Web (`ansicht.js`; für Engines ohne `e.repeat` gilt keydown ohne
   keyup als Wiederholung) und in Android (`MainActivity.java`, `getEventTime`). Gehaltenes OK oder
   Zurück löst wie bisher nur einmal aus. Einzelne Tastendrücke werden nie verworfen.

Tests: `test/navigation.test.js` (6). Gegenprobe am alten Stand: 2 scheitern (die beiden
Wiederholungstests), 4 bestehen (Verhalten war schon richtig). webOS-Abnahme neu: 20 Tasten direkt in
die App, Ziel aus dem Modell der gemeinsamen Runtime. Gemessen waren es 1 267 ms statt 1 s, weil jede
Taste ein CDP-Aufruf ist.

## Plattformläufe

| Lauf | Stand | Ergebnis |
|---|---|---|
| `webos-6.0-b1-lauf1-fremdzeichen` | B1 ohne Fokus-Fix | 73 PASS, 9 FAIL (B1-Schritt selbst bestanden; Folgefehler durch fremdes Zeichen, s. o.) |
| `webos-6.0-b1` | B1 mit Fokus-Fix | 83 PASS, 0 FAIL |
| `webos-26-b1` | B1 mit Fokus-Fix | 83 PASS, 0 FAIL |
| `webos-6.0-b1b2` | B1 + B2 | 85 PASS, 0 FAIL |
| `webos-26-b1b2` | B1 + B2 | 85 PASS, 0 FAIL |
| `android-erststart/34-b1b2` | B1 + B2, APK neu gebaut (Puffer, Wiederholungsgrenze), signiert über den neuen Passwortweg (noch Datei, siehe Schlüssel-Auswertung) | 118 PASS, 0 FAIL; Fokus nach 8,2 s, keine uiautomator-Abfrage ohne Baum |
| `android-erststart/23-b1b2` | wie oben, Android 6 | 118 PASS, 0 FAIL; Fokus nach 2,5 s |

Für Android gibt es keinen eigenen Test des Tastenpuffers beim Laden: Die Abnahme drückt erst nach dem
Laden. Belegt ist nur, dass die geänderte Hülle alle bestehenden Navigationsprüfungen besteht.

`webos-6.0-b1` lief noch mit einem Kommentar „(webOS)“ in `ansicht.js`. Dieser verstieß gegen
„gemeinsame Runtime nennt keine Plattform“ und ist danach entfernt worden. Der Lauf ist funktional
gleich, sein IPK-Hash weicht aber ab. Maßgeblich sind die `b1b2`-Läufe.

Auf dem Rechner lief währenddessen fremde Last (sechs `cc1plus`, Chrome). Sie blieb unberührt.
