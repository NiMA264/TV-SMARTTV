# webOS-Stabilität 0.7.0: Auswertung

Stand 2026-11-23. Alle Läufe liegen vollständig in diesem Ordner (je Lauf `ausgabe.txt`, `system.jsonl`,
Bildschirmfotos und Protokoll), auch die fehlgeschlagenen. Simulator: webOS TV 6.0 Simulator 1.4.1, in allen
drei Ständen dieselbe Programmdatei (SHA-256 beginnt mit `D5B09802BC43A8AB`). 0.5.0 und 0.6.0 laufen
unverändert aus ihren Klonen (`.toolchain/pruefung-0.5.0` = 1935888, `.toolchain/pruefung-0.6.0` = 4c277c7)
mit ihrem eigenen Prüfskript.

## Prüfumgebung: fremde Last

Während **aller** Serien lief auf dem PC ein fremdes Programm `nima-desktop-longrun-acceptance` (nicht Teil
dieses Projekts, nicht angefasst). Es lag in den meisten Proben im Vordergrund und belastete den PC mit
16 logischen Kernen dauerhaft zu rund 55–80 % (gemessen 10:22–10:23 Uhr mit dem überarbeiteten Beobachter).
Die Läufe sind damit **nicht isoliert** im Sinne des Auftrags. Alle drei Stände liefen aber unter derselben
Bedingung, nacheinander, sodass der Vergleich untereinander gilt.

## Ergebnisse ohne zusätzliche Last

| Serie | Läufe ohne FAIL | FAILs | Einordnung |
|---|---|---|---|
| 0.7.0 | 5 von 5 (je 78 PASS) | – | – |
| 0.6.0, erster Versuch (`0.6.0-sim6.0-infrastruktur-cli-fehlte`) | 0 von 5 | „Ablauf ohne Ausnahme“: webOS CLI fehlt im Klon | **Infrastruktur** (Klon unvollständig eingerichtet, Verweis nachgetragen) |
| 0.6.0 | 4 von 5 (78 PASS) | Lauf 5: „Bild wird wirklich angezeigt“ | offen, siehe unten |
| 0.5.0 | 2 von 5 (63 PASS) | Läufe 1, 2, 5: Zeitüberschreitung `Page.captureScreenshot`; Lauf 1 zusätzlich „OK pausiert“, „Video läuft wirklich“ | **Infrastruktur**, siehe unten |

### 0.5.0: Bildschirmfoto hängt bei verdecktem Fenster

Das Prüfskript 0.5.0 startet den Simulator ohne Schalter gegen das Drosseln verdeckter Fenster. Seit 0.6.0
setzt das Skript `--disable-backgrounding-occluded-windows`, `--disable-renderer-backgrounding` und
`--disable-features=CalculateNativeWinOcclusion` (Diff der Prüfskripte). In den gescheiterten 0.5.0-Läufen
lag das fremde Programm im Vordergrund (Lauf 1: 43 von 48 Proben, Lauf 2: 6 von 10, Lauf 5: 6 von 11).
Chromium zeichnet ein verdecktes Fenster dann nicht mehr; `Page.captureScreenshot` wartet auf ein Bild, das
nicht kommt. `cdp.mjs` ist in allen drei Ständen identisch, die Zeitgrenze wurde nicht verändert.
Einordnung: Fehler der Prüfumgebung von 0.5.0, kein Produktfehler; in 0.6.0 und 0.7.0 behoben.

### 0.6.0 Lauf 5: Bild nicht angezeigt

Die Prüfung wartet fest 1800 ms nach dem Öffnen und prüft einmal `naturalWidth === 320`. Das Prüfskript
0.6.0 hält keinen Zustand fest, daher ist nicht unterscheidbar, ob das Bild zu spät geladen wurde (Last) oder
gar nicht. Einordnung: **ungeklärt**. Maßnahme in 0.7.0: bei FAIL wird jetzt der Zustand des Bildes
(`complete`, `naturalWidth`, Adresse, letzte Medienanfragen) ausgegeben. Die Zeitgrenze bleibt 1800 ms.

## Ergebnisse mit künstlicher Last

`--last K` startet K Rechenschleifen (Worker-Threads) im Serienprozess, zusätzlich zur fremden Last.
CPU gesamt aus dem überarbeiteten Beobachter, Mittel je Lauf.

| Serie | Läufe ohne FAIL | CPU-Mittel je Lauf | FAILs |
|---|---|---|---|
| 0.7.0, Last 8 | 5 von 5 | 59–71 % | – |
| 0.6.0, Last 8 | 4 von 5 | 63–91 % | Lauf 3 (91 %): p95 Taste bis Bild 116,2 ms > 100 ms |
| 0.5.0, Last 8 | 1 von 3 | 58–78 % | Läufe 1, 2: „Bild wird wirklich angezeigt“ |
| 0.7.0, Last 16 | 1 von 5 | 64–86 % | Lauf 2: Bild; Läufe 3, 4: p95 158,3 / 264,0 ms; Lauf 5: „Auflösung 1920x1080“ |
| 0.7.0, Last 16 (b) | 3 von 5 | 53–88 % | Läufe 4, 5: Bild |
| 0.7.0, Last 16 (c) | 1 von 5 | siehe unten | Läufe 1, 5: Bild; Lauf 2: Ton bleibt stehen, danach 8 Folge-FAILs und Zeitüberschreitung `Runtime.evaluate`; Lauf 3: Auflösung |

Eingabelatenz bei 6-fach gedrosselter CPU (Median / p95 in ms):

| Serie | Lauf 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| 0.7.0 ohne Last | 34,2/54,2 | 26,2/39,0 | 15,7/22,5 | 11,8/15,2 | 16,2/23,0 |
| 0.6.0 ohne Last | 20,3/28,4 | 18,6/26,9 | 15,7/21,4 | 24,8/31,7 | 17,7/25,0 |
| 0.7.0, Last 8 | 13,1/17,0 | 29,7/40,7 | 25,5/34,5 | 12,3/15,3 | 22,3/31,2 |
| 0.6.0, Last 8 | 21,5/59,0 | 11,6/15,0 | 25,9/116,2 | 22,5/66,2 | 12,4/15,1 |
| 0.7.0, Last 16 | 14,4/17,9 | 33,7/51,3 | 30,3/158,3 | 65,1/264,0 | 12,9/15,9 |

## Einordnung

Der App-Code ist zwischen 0.6.0 und 0.7.0 bis auf die Versionsnummer unverändert
(`git diff --stat 4c277c7 HEAD -- src`: nur `src/cli.js`). Unterschiede zwischen diesen beiden Ständen
stammen daher nicht vom Produkt.

- **Bild nicht angezeigt** (0.5.0 ×2, 0.6.0 ×1, 0.7.0 ×5 von zusammen 43 auswertbaren Läufen, nur unter
  fremder bzw. künstlicher Last): Der neue Zustandsbericht im 0.7.0-Lauf `last16/lauf-02` zeigt
  `tag IMG, quelle http://127.0.0.1:58895/testbild.png, geladen false, breite 0, fehler null`. Im
  Anfrageprotokoll des Medienservers fehlt die Bildanfrage **ganz**, auch später; die folgende Tonanfrage
  kam 5 s danach regulär an. In den bestandenen Läufen steht die Bildanfrage immer an erster Stelle. Die App
  hat die Adresse also korrekt gesetzt, der Simulator hat die Anfrage innerhalb der 1800 ms nicht abgeschickt.
  Serie (c) hält zusätzlich 5 s nach dem FAIL fest (nur Diagnose, Grenze unverändert): In Lauf 1 kam die
  Anfrage 2,3 s nach der Prüfung an, danach war das Bild mit 320 px geladen (verspätet). In Lauf 5 kam auch
  nach insgesamt 6,8 s keine Anfrage; die Tonanfrage 10 s später kam regulär an.
  Einordnung: **Verzögerung im Simulator unter Überlast**, für Lauf 1 belegt. Für Lauf 5 ist „sehr spät“
  von „gar nicht“ nicht zu unterscheiden; ein Produktfehler ist damit nicht ausgeschlossen, aber nicht
  belegt (die App setzt `src` sofort, `runtime/ansicht.js` Zeile 326). Produkt-Hinweis für reale Geräte:
  bei langsamem Laden bleibt die Fläche leer, eine Ladeanzeige fehlt (Bedienkomfort, kein Fehler).
- **p95 Taste bis Bild > 100 ms**: tritt nur bei CPU-Mittel ≥ 79 % auf (116 ms bei 91 %, 158 ms bei 85 %,
  264 ms bei 79 % mit 16 Schleifen). Ohne Zusatzlast liegt p95 bei 15–54 ms. Einordnung: **lastabhängig,
  Infrastruktur**; die Grenze von 100 ms bleibt unverändert.
- **Auflösung 1920x1080** (0.7.0 last16 Lauf 5, last16-c Lauf 3): Mit der ergänzten Ausgabe zeigt Lauf 3
  `innerWidth x innerHeight = 1280x720` bei `screen 1920x1080`, Pixelverhältnis 1, Dokument geladen.
  Das Simulatorfenster hatte zu diesem Zeitpunkt seine TV-Größe noch nicht; die App selbst legt keine
  Fenstergröße fest. Einordnung: **Infrastruktur** (Fensteraufbau des Simulators unter Last), belegt für
  einen von zwei Fällen.
- **Ton bleibt stehen und Simulator antwortet nicht mehr** (last16-c Lauf 2): Ton angefragt (206), danach
  `readyState 1`, Position 0; anschließend Zeitüberschreitung `Runtime.evaluate`. Der Beobachter zeigt ab
  11:31:43 einen Sprung der Gesamtlast von rund 60 % auf 90–96 % für über eine Minute; in der Prozessliste
  liegen danach das fremde Programm mit zusammen rund 5 Kernen und die 16 Lastschleifen mit 4–5 Kernen
  vorn. Einordnung: **Infrastruktur** (Überlast), wahrscheinlich; der Simulator ist nicht abgestürzt
  (alle Prozesse „antwortet“).
- **Bildschirmfoto hängt** (nur 0.5.0): Infrastruktur, in 0.6.0 behoben (siehe oben).

Bis Last 8 bestand 0.7.0 10 von 10 Läufen (5 ohne Zusatzlast, 5 mit Last 8). Die Abnahme von webOS 6.0
bleibt dennoch **eingeschränkt**: Die Prüfumgebung war nicht isoliert (fremde Last), und der
Auflösungsfehler ist ungeklärt.

## Systembeobachter

Der erste Beobachter hatte drei Mängel, die in den Daten der Serien oben sichtbar sind:

- `cpu` stets 0 bzw. leer: `Win32_Processor.LoadPercentage` liefert auf diesem PC nichts, die
  WMI-Leistungsklassen (`Win32_PerfFormattedData_*`) sind nicht registriert.
- Proben alle 4–7 s statt jede Sekunde, und der Beobachter selbst verbrauchte rund einen Kern: das Abfragen
  der Rechenzeit aller rund 350 Prozesse (auch geschützter) kostet hier 4–6 s Rechenzeit je Durchlauf.
- Negative `ms`-Werte der Simulatorprozesse in der letzten Probe: Prozesse beim Beenden.

Überarbeitet: CPU gesamt aus `GetSystemTimes`, Prozessliste nur alle 30 Proben und nur in der
Benutzersitzung, Simulatorprozesse mit kumulierter Rechenzeit, eigene Rechenzeit des Beobachters in jeder
Zeile. Gemessen: Abstand 1,0 s, Eigenverbrauch rund 0,1 s Rechenzeit je Sekunde (≈ 0,6 % von 16 Kernen).
Die Serien ohne Zusatzlast liefen noch mit dem alten Beobachter, die Lastserien mit dem neuen.

## Serie mit Netzdiagnose (2026-11-24)

`0.7.0-sim6.0-last16-netz`, 5 Läufe, Last 16, `TVS_NETZDIAGNOSE=1` (DevTools `Network.enable`, Mitschnitt
der Medienanfragen). Zeitgrenzen unverändert. Ergebnis: Läufe 2–5 je 78/78, Lauf 1 34/29.
CPU-Mittel des ganzen PCs je Lauf 41–50 % (niedriger als in den früheren Last-16-Serien mit 79 % und mehr).

Lauf 1 zeigt ein **neues Symptom**: Der Eingabedialog öffnete sich, die Bildschirmtastatur schloss
sich mit Zurück wie erwartet, nach OK war der Dialog zu, aber die Adresse `testbild.png` stand nicht in
der Liste („Bildadresse gespeichert“ FAIL, keine Meldung der App). Weil keine Adresse gespeichert
wurde, gab es auch keine Bildanfrage; `anfragen.txt` ist leer und `netz.jsonl` wurde nicht
geschrieben. Die übrigen 28 FAIL sind Folgefehler: die Abnahme stand ab dort im falschen Bildschirm.

Bewertung: Das Symptom liegt vor der Netzebene. Möglich sind ein verlorenes `Input.insertText` oder
ein OK, das vor der Übernahme der Eingabe verarbeitet wurde. Belegt ist keine der beiden Ursachen. Die
Frage aus der früheren Auswertung, ob Chromium die Bildanfrage überhaupt stellt, bleibt damit offen:
in den vier bestandenen Läufen kam die Anfrage jeweils rechtzeitig, ein Bildausfall trat nicht auf.
Einstufung: offene Abweichung unter Last, Ursache unbewiesen. Nächster Diagnoseschritt wäre, den
Feldinhalt nach `insertText` und vor OK mitzuschreiben (nur Diagnose, keine Grenzänderung).
## Eingabefehler: gezielte Untersuchung (2026-11-24)

**Korrektur zur vorigen Serie:** `netz.jsonl` fehlte dort nicht, weil es keine Ereignisse gab. Das
Werkzeug las den Mitschnitt erst nach dem Trennen der Verbindung (`app` war schon `null`). Behoben:
Netz- und Eingabemitschnitt werden jetzt vor jedem Trennen gesichert. Für Lauf 1 der Netzserie liegen
damit keine Netzdaten vor.

**Mitschnitt** (`eingabe.jsonl` je Lauf, passiv, nur Lauscher in der Erfassungsphase). Erfasst werden:
`focusin`/`focusout` mit Ziel, Fensterfokus und -blur, `input` mit Feldlänge, `keydown`/`keyup`
(auch die Tasten der Simulator-Fernbedienung, die als keydown ankommen), das webOS-Ereignis
`keyboardStateChange`, Dialogwechsel an `#ebene` und jeder Schreibzugriff auf `tvs.medien`. Dazu
kommen Markierungen des Werkzeugs vor und nach `insertText` und vor und nach OK. An jedem Eintrag
stehen `activeElement`, Feldlänge und `document.hasFocus()`.

**Code der App** (`runtime/ansicht.js`, `runtime/web-medien.js`): Bei OK liest der Dialog
`feld.value`, schließt sich und ruft `fertig(wert)` auf. Ist die Adresse leer oder ungültig, kehrt
`fertig` **ohne Meldung** zurück; gespeichert wird nichts. Genau dieses Bild zeigte der Fehllauf:
Dialog zu, keine Meldung, Liste unverändert. Für jede Ursache, durch die der Text vor dem OK nicht im
Feld steht, verschwindet die Eingabe damit lautlos. Das ist ein belegter Mangel der App: Sie meldet
eine verworfene Eingabe nicht.

**Serie `0.7.0-sim6.0-last16-eingabe`**, 8 Läufe, Last 16: 8/8 bestanden (78/78). In allen 24
Eingaben hatte das Fenster beim `insertText` den Fokus, `activeElement` war das Feld, und die Adresse
stand nach `insertText` vollständig darin. Gespeichert wurde jeweils sofort beim OK-keydown.
Zusätzlich Probeläufe ohne Last: `eingabe-probe-1-mitschnitt-unvollstaendig` (Mitschnitt der ersten
App-Sitzung ging verloren, Werkzeugfehler, behoben), `eingabe-probe-2` 78/78, `eingabe-probe-3` 77/1:
Der Eingabeteil bestand, durchgefallen ist nur p95 der Tastenlatenz mit 193 ms; das ist die bekannte
Latenzabweichung.

Beobachtet in Probe 2: Nach einem Fernbedienungsklick kam `focusin` am Feld einmal erst 675 ms nach dem
Öffnen des Dialogs, 1 ms vor `insertText`. Deshalb lag die Vermutung nahe, dass ein verspätet
zurückkehrender Fensterfokus die Eingabe verliert. In den 24 Eingaben unter Last trat das **nicht**
auf. Die Vermutung ist damit nicht bestätigt.

**Ergebnis:** Der Fehlermechanismus ist **nicht identifiziert**. Deshalb gibt es noch keinen
Regressionstest für ihn; ein Test auf eine unbestätigte Ursache würde etwas Falsches festschreiben.
Belegt sind nur die Folgekette (Text fehlt beim OK → Eingabe wird lautlos verworfen) und der Mangel
„keine Meldung“. Läuft der Fehler erneut auf, zeigt das Protokoll jetzt ausdrücklich: „Eingabe nicht
vollständig im Feld: X von Y Zeichen, Fensterfokus …“. Fehlt diese Zeile, ging die Eingabe nach dem
Feld verloren (OK oder Speichern), und `eingabe.jsonl` zeigt den genauen Ablauf. Zeitgrenzen
unverändert.

Prozessisolation in diesem Werkzeug: Beendet werden nur noch Simulatorprozesse, deren Programmpfad oder
Befehlszeile im eigenen, frisch erzeugten Arbeitsordner liegt. Vorher war es jeder Prozess mit
passendem Namensanfang. Jeder Lauf protokolliert „beendet …; eigene übrig keine; fremde gleichnamige N
(unberührt)“. In allen 11 Läufen seit der Änderung: 2 eigene beendet, 0 übrig, 0 fremde.