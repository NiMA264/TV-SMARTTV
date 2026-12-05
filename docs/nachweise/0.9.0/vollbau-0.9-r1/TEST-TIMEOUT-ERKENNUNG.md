# Untersuchung: Timeout in `test/erkennung.test.js:74` (2026-11-29)

**Fehllauf** (`npm-test-1.txt`):
- Gesamtlauf 386/387 am 2026-11-29 um 16:47–16:49 Ortszeit, drei bis fünf Minuten nach der vhdx-Kompaktierung (Ende 16:43:44).
- Kurz vorher liefen der Neustart von TVSMART-Bau und die Nachprüfung `nach-kompakt-r1.sh`, die mit `find` und SHA-256 über `/opt` und `dl` stark auf E: liest.
- Fehlgeschlagen ist der Test „Beschreibung: echte HTTP-Abfrage …“. Dauer 4.070 ms, `holeBeschreibung` lieferte `null`.
- Der Lauf bleibt als Fehllauf dokumentiert.

**Code:** `src/erkennung/ssdp.js:64` bricht die Abfrage nach festen 1.500 ms ab (`AbortSignal.timeout`) und verschluckt jeden Fehler (`catch { return null }`). Der Test ruft die Funktion mit dieser Produktionsgrenze gegen einen lokalen Server auf 127.0.0.1 auf.

## Messungen

Messwerkzeug: `messung-erkennung/lauf.mjs` und `serie.ps1` sowie `waehrend-suite.ps1`. Der Testablauf wird in frischen Prozessen nachgebildet:
- Das Modul wird importiert, der Server gestartet und der echte Aufruf ausgeführt.
- Dazu kommt ein identischer `fetch`, der den Fehlernamen meldet.
- Gemessen wird außerdem die Verzögerung der Event-Loop.

Test und Zeitgrenze sind unverändert.

| Bedingung | Proben | Fehlschläge | erster Aufruf | Event-Loop max |
|---|---|---|---|---|
| CPU-Last: Archivlauf mit `xz -T16` in WSL, 16 logische Kerne; Prozesse einzeln | 20 | 0 | Mittel 53,5 ms, max 233 ms | 139 ms |
| dieselbe Last, 16 Prozesse gleichzeitig | 48 | 0 | Mittel 59,2 ms, max 69 ms | 34 ms |
| während eines unveränderten Gesamtlaufs `npm test` (387/387, 31,5 s), Probe alle 2 s | 15 | 0 | Median 36 ms, max 275 ms | 126 ms |

**Test 74 im selben Gesamtlauf:** bestanden in 197 ms.

## Vergleich Fehllauf und Wiederholung (`npm-test-1.txt` und `npm-test-2.txt`)

**Gesamtdauer:**

| Lauf | Dauer |
|---|---|
| Fehllauf | **110,5 s** |
| Wiederholung | 25,7 s |
| Messlauf | 31,5 s |

**Einzeltests:**
- Verglichen wurden 25 Tests, die in der Wiederholung mindestens 200 ms brauchten.
- Im Fehllauf waren sie im Median um den Faktor 1,3 langsamer, im Höchstfall um 6,7 (Kriterium 1 und 2: 4.086 ms statt 610 ms).
- Weitere Faktoren: USB-Manager 3,5, Programmlauf 2,8, ES3-Engine 2,1.
- Die Verzögerung betraf also viele Testdateien gleichzeitig, nicht nur die HTTP-Abfrage.

## Bewertung

**Ausgeschlossen:**
- Reine CPU-Last, gemessen bis 16 Threads.
- Konkurrenz der parallelen Testdateien in einem normalen Gesamtlauf, gemessen.
- Ein dauerhafter Fehler im HTTP-Pfad: In 83 Proben gab es 0 Fehlschläge. Der zweite `fetch` meldete nie einen Fehler.

**Wahrscheinlichste Ursache:**
- Eine kurzzeitige Verzögerung des ganzen Systems im Zeitfenster direkt nach Kompaktierung, WSL-Start und intensivem Lesen auf E:.
- Der Fehllauf ist dafür insgesamt um den Faktor 4,3 länger.
- **Nicht bewiesen:** Die Bedingung wurde nicht gezielt nachgestellt. Dafür wäre eine weitere Kompaktierung mit anschließendem Testlauf nötig.

**Schwachstelle im Testaufbau:**
- Der Test prüft Verhalten (Umleitung, Größengrenze, keine Seriennummer), nutzt dafür aber die Produktions-Zeitgrenze von 1,5 s für eine Loopback-Abfrage.
- Eine Verzögerung des ganzen Rechners über 1,5 s lässt ihn deshalb fehlschlagen, ohne dass das Verhalten falsch ist.
- **Zeitgrenze unverändert:** Messungen ergaben im Normalfall höchstens 275 ms. Ein Wert, der den Fehllauf abdecken würde, ließe sich nur mit der ungemessenen Systemverzögerung begründen.
- **Vorschlag, nicht umgesetzt:** Der Test könnte die Zeitgrenze über die vorhandene Option `{ timeout }` ausdrücklich setzen und im Fehlerfall den Fehlernamen ausgeben, statt `null` zu erhalten. Das braucht eine eigene Entscheidung.

## Nachtrag: zweiter Fehllauf und Prüfung des WSL-Zyklus (2026-11-29, 19:15–19:20)

**Zweiter Fehllauf (`npm-test-3-nach-kompakt-b4.txt`):**
- Der Gesamtlauf direkt nach der zweiten Kompaktierung und der Nachprüfung `nach-kompakt-b4.sh` ergab erneut **386/387**.
- Wieder ist Test 74 fehlgeschlagen, mit 3.792 ms und `null`.
- Diesmal war der Gesamtlauf aber **nicht** langsam: 33,8 s.
- Die Erklärung „Verzögerung des ganzen Systems“ reicht damit nicht aus.

**Proben unmittelbar danach:** 5 frische Prozesse, 32 bis 43 ms, alle in Ordnung.

**Hypothese „Start oder Abbau der WSL-VM stört Loopback“** (`messung-erkennung/wsl-zyklus.ps1`):
- Fortlaufende Proben über 150 s, insgesamt 832.
- Nach 10 s startete die VM mit einem einzelnen `wsl … true`. Bei 93 s beendete sie sich von selbst.
- Ergebnis: **0 Fehlschläge, höchstens 61 ms.**
- **Widerlegt.** Kein Test startet WSL; geprüft mit `grep` in `test/`.

**Was bleibt:**
- Beide Fehlläufe vom 2026-11-29 lagen innerhalb von fünf Minuten nach `Optimize-VHD`. Dabei wurde eine 60 bis 107 GB große VHDX auf E: neu geschrieben.
- Alle übrigen Läufe des Tages ergaben 387/387, ebenso alle Messungen ohne vorherige Kompaktierung.
- **Vermutung, nicht geprüft:** Folgeaktivität auf dem Host nach der Kompaktierung, zum Beispiel eine Virenprüfung der neu geschriebenen Datei.
- Ungeklärt bleibt, warum diese Aktivität gezielt die Loopback-Abfrage im Testprozess trifft.
- Den Fehlernamen liefert der Test wegen `catch { return null }` nicht, er wird nur durch die Messung sichtbar. Sie hat den Fehler aber nicht nachgestellt.

**Folge für Abnahmen:** Gesamtläufe, die als Nachweis dienen, laufen nicht unmittelbar nach einer Kompaktierung. Der Fehllauf bleibt dokumentiert und wird nicht durch einen späteren Lauf ersetzt.

**Status:** offener Mangel (lastabhängiger Testfehler). Er ist wahrscheinlich identisch mit dem ungeklärten 383/384-Fall vom 2026-11-28.
