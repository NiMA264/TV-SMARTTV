# Planung TV-SMARTTV 0.8.0

Stand 2026-11-24. **Nur Planung.** 0.7.0 ist als Teilabnahme eingefroren (`docs/ABNAHME-0.7.md`); mit
der Umsetzung von 0.8.0 wird erst nach Freigabe begonnen. Leitlinien: Vorhandenes wiederverwenden,
keine gerätespezifischen Sonderlösungen im Kern, keine Firmwareänderung an realen Fernsehern, keine
produktive Installation, kein Merge nach `main`, kein Tag ohne gesonderte Freigabe.

## Gestaltungsleitbild: modernes 3D-Glasdesign mit Stufen

Gewünscht ist eine moderne Oberfläche im 3D-Glasdesign. Damit alte TV-Engines und schwache SoCs
nicht ausgeschlossen werden (heutige Regel in `runtime/stil.css`: keine Flexbox, keine Variablen,
keine Animationen, keine Schatten), kommt das Glas als **Stufe über der vorhandenen flachen
Darstellung**. Die flache Darstellung bleibt der Rückfall.

| Stufe | Wirkung | Web (webOS, Android-WebView) | eigenes System (LVGL 9.6) |
|---|---|---|---|
| 0 flach | heutige Darstellung | unverändert | unverändert |
| 1 Glas ohne Unschärfe | durchscheinende Flächen, Lichtkante, Verlaufshintergrund, Tiefe durch Größe | Klasse `glas1` am `body`, nur `rgba`, Verläufe, `border-radius` | `bg_opa`, `bg_grad`, `border_opa` |
| 2 Glas mit Unschärfe | echte Milchglas-Wirkung | `@supports (backdrop-filter: blur(1px))`, Chromium ≥ 76; webOS 6.0 hat Chromium 79 | `blur_backdrop`, `blur_radius`, `blur_quality` |
| 3 räumlich | fokussierte Kachel hebt sich in die Tiefe (Perspektive, Skalierung, weicher Schatten) | `transform: perspective() translateZ()`, kurze Übergänge | `transform_scale`, `shadow_*` |

Die Stufe wird **gemessen, nicht geraten**. Beim ersten Start misst die Oberfläche die Zeit von Taste
bis Bild. Gewählt wird die höchste Stufe, bei der p95 unter 100 ms bleibt; das ist dieselbe Grenze wie
in der heutigen Abnahme. Profilschlüssel im eigenen System: `anzeige.effekte=auto|flach|glas|raum`.
Ein Entwurf liegt als Seite vor (siehe unten). Schrift bleibt mindestens 24 px bei 1080p, der Kontrast
mindestens 4,5:1 auch auf Glas.

## Prioritäten

| Prio | Bedeutung |
|---|---|
| P0 | Voraussetzung, blockiert andere Arbeit oder ist ein offener Sicherheits- oder Nachweispunkt |
| P1 | Kernfunktion von 0.8.0 |
| P2 | wichtig, darf auf 0.8.x verschoben werden |
| P3 | Pflege |

## P0 – Voraussetzungen

| Nr. | Aufgabe | wiederverwendet | Abnahme | Freigabe nötig |
|---|---|---|---|---|
| 0.1 | Rechteplan ausführen und Prüfliste bestätigen | `werkzeuge/rechte-absichern.cmd`, `rechte-zurueck.cmd` | `npm run rechte` ohne „andere Konten dürfen ändern“; Git, WSL und Tests laufen | ja (Rechte) |
| 0.2 | zweiter Vollbau 0.7.0 im selben Pfad | `bauen.sh` mit `TVS_PRUEFBAU=1`, `vergleiche.sh` | „VOLLSTAENDIG GLEICH“, sonst offen dokumentiert | ja (+11,9 GB) |
| 0.3 | pfadunabhängiger Bau: FFmpeg ohne eingebettete configure-Zeile, alsa-lib-RPATH ohne Füllzeichen | Paket-Patches in `br2-external` | `bau` gegen `bau-2`: 0 abweichende Dateien | nein (nach 0.2) |
| 0.4 | Prüfumgebung ohne fremde Dauerlast (Zeitfenster) | Systembeobachter | jeder Abnahmelauf mit CPU-Mittel ohne Fremdlast < 20 % dokumentiert | nein |
| 0.5 | Testnamen bei jeder Abnahme mitschreiben | Testliste 0.7.0 (306) | Abweichungen in Zahl und Namen erklärbar | nein |

## P1 – A. eigenes TV-Betriebssystem

| Nr. | Aufgabe | wiederverwendet | konkrete Umsetzung | Abnahme |
|---|---|---|---|---|
| A1 | Oberfläche im Glasdesign | `os/oberflaeche/app/ansichten.c`, LVGL 9.6 | Stilsatz je Stufe in `ansichten.c`; Profilschlüssel `anzeige.effekte`; Messung der Stufe beim Start | QEMU-Abnahme 40/40 weiterhin bestanden; Stufe und p95 im Protokoll; Bildschirmfotos je Stufe |
| A2 | echte Medienwiedergabe | `hal/video_ffmpeg.c`, `hal/audio_alsa.c`, Testmedien aus `medien/erzeuge.py` | Medienliste aus `/daten/medien`; Video mit Ton, Pause, Suchen, Fortschritt; Fehler sichtbar | Video läuft ≥ 30 s mit Ton (RMS am Ausgang), Pause/Weiter per Fernbedienung, defekte Datei zeigt Meldung |
| A3 | Netzwerkeinstellungen | `hal/netz_linux.c`, BusyBox `udhcpc`, `ip` | DHCP/statisch, Anzeige von Adresse, Gateway, DNS; Speicherung in `/daten` | in QEMU: Umschalten DHCP→statisch→DHCP, Verbindung jeweils per Ping nachgewiesen; überlebt Neustart |
| A4 | persistente Benutzerkonfiguration | `app/einstellungen.c`, `hal/speicher_linux.c`, `S05daten` | eine versionierte Konfigurationsdatei, atomar geschrieben (Schreiben + `rename`), Prüfsumme, Rückfall auf Vorgabe | Sprache, Schrift, Lautstärke, Netz überleben Neustart und hartes Ausschalten (QMP `quit` mitten im Schreiben) |

## P1 – B. bestehende TV-Plattformen

| Nr. | Aufgabe | wiederverwendet | konkrete Umsetzung | Abnahme |
|---|---|---|---|---|
| B1 | Eingabevalidierung mit sichtbarer Fehlermeldung (offener Produktverdacht aus 0.7.0) | `runtime/ansicht.js` (`eingabe`), `runtime/web-medien.js` (`erlaubt`), `texte.json` | bei OK: ungültige oder leere Adresse lässt den Dialog offen und zeigt den Grund; `fertig` liefert Erfolg/Fehler zurück; 8 Sprachen | neuer deterministischer Test: leer, ohne Protokoll, Leerzeichen, falsche Endung, Grenze 200 → jeweils Meldung, Dialog offen, nichts gespeichert; webOS- und Android-Abnahme bestehen |
| B2 | Stabilität der Fernbedienungsnavigation | `kern.js` (Tastenzuordnung), Abnahmen | Tasten während Ansichtswechsel puffern statt verwerfen; Wiederholungen begrenzen | Abnahmen: alle Navigationsprüfungen; neuer Test „schnelle Tastenfolge“ (20 Tasten in 1 s) endet auf dem erwarteten Ziel |
| B3 | gemeinsame Bedienoberfläche im Glasdesign | `runtime/stil.css`, `ansicht.js` | Klassen `glas1`/`glas2`/`raum` mit Funktionsprüfung; Grundstufe bleibt unverändert | webOS 6.0, webOS 26, Android TV 6 und 14 bestehen; Kontrast ≥ 4,5:1; p95 Taste bis Bild < 100 ms in der gewählten Stufe |
| B4 | Android-TV-App pflegen | `apps/androidtv`, `android-bauen.mjs` | aktuelles Ziel-API prüfen, WebView- und nativer Rückfall unverändert | API 23 und 34: 118/118, Update von 0.7.0 besteht |

## P2 – A. eigenes System, Erweiterung

| Nr. | Aufgabe | wiederverwendet | konkrete Umsetzung | Abnahme |
|---|---|---|---|---|
| A5 | ARM64-QEMU-Profil | Buildroot-Vorlage `qemu_aarch64_virt`, gesamte HAL, `profil.conf` | neue Defconfig `tvsmart_qemu_aarch64_defconfig`, Board-Ordner `tvsmart-qemu-arm64`, Profil `qemu-arm64` (virtio-gpu, virtio-input); Start direkt mit Kernel ohne Firmware | QEMU `virt`: Oberfläche bereit, Fernbedienung, Ton, Video; Kern unverändert (Test „keine Geräte- und Treibernamen“) |
| A6 | Systemupdates und Recovery auf virtuellen Datenträgern | Signaturkanal und Paketprüfung aus `src/installation` (ed25519), `genimage` | Abbild mit A/B-Systempartition und Recovery; Update schreibt in die inaktive Partition, prüft Signatur, schaltet per Boot-Variable um, fällt nach 3 Fehlstarts zurück; `update=ab-signiert` im Profil | in QEMU: gültiges Update aktiv; manipuliertes abgewiesen; absichtlich kaputtes fällt automatisch zurück; Recovery stellt Werkseinstellung her, Daten optional erhalten |

## P2 – C. universelle Nachrüstung

| Nr. | Aufgabe | wiederverwendet | konkrete Umsetzung | Abnahme |
|---|---|---|---|---|
| C1 | Hardwarekompatibilität und BSP-Pakete | `werkzeuge/hardwarematrix.mjs`, Einordnungs-Datenbank, `docs/HARDWAREFORSCHUNG-0.7.md` | BSP als Datensatz (SoC, Kernel, Anzeige, Eingabe, Ton, Video, Bootweg, Belege); HAL-Profil wird daraus erzeugt | jede Angabe mit Quelle; ein BSP ohne Beleg bleibt „ungeprüft und gesperrt“; Tests für Ableitung |
| C2 | Boot- und Installationswege bewerten | Stufenmodell und Wegebewertung der Erkennung | Bewertung je Weg (USB-Start, Netzboot, Recovery-Modus, Herstellerupdate) nach Umkehrbarkeit, Risiko, Belegen | Bericht je Familie; kein Weg wird ohne Beleg als nutzbar geführt |
| C3 | kein Gerätecode im Kern | bestehender Test für den Kern des eigenen Systems | Test auf `runtime/`, `src/kern` und `apps/` ausweiten | Test schlägt bei Marken- oder Modellnamen im Kern fehl |

## P3 – Pflege und Sicherheit

| Nr. | Aufgabe | Abnahme |
|---|---|---|
| S1 | eingefrorene Prüfstände 0.5.0/0.6.0 über einen eigenen Starter mit zuordnender Beendigung ausführen (heute nur mit `--alte-namensbeendigung`) | Serie alter Stände ohne Namensbeendigung |
| S2 | Passwort des Testschlüssels per DPAPI an das Konto binden | Signieren funktioniert, `test.pass` liegt nicht mehr im Klartext vor |
| S3 | eigenes Windows-Konto für Testläufe (trennt die adb-Kennung) | Testlauf unter diesem Konto; persönlicher `adbkey` wird nicht gelesen |
| S4 | Android-Erststart: Häufigkeit von `kein-wurzelknoten` messen, erst dann eine Wartestrategie | Messbericht, Grenzänderung nur mit Begründung |

## Reihenfolge

1. P0.4, P0.5, B1, B2 sind klein und sofort möglich. B1 schließt den offenen Produktverdacht.
2. A4 vor A3, weil die Netzeinstellungen die persistente Konfiguration brauchen; dann A2.
3. A1 und B3 gemeinsam, mit denselben Stilwerten im Web und in LVGL.
4. P0.1 bis P0.3 sobald freigegeben; sie laufen unabhängig.
5. A5 und A6 erst nach der Speicherfreigabe; A6 vor C2, weil der eigene Update-Weg Vorbild ist.

## Speicherbedarf

| Posten | zusätzlich | Ort | Freigabe |
|---|---|---|---|
| zweiter Vollbau 0.7.0 (P0.2) | 11,9 GB | WSL-vhdx auf E: | ja |
| Bauordner 0.8.0 x86_64 (inkrementell auf `bau`) | 0,5–1 GB | E: | nein, im Rahmen |
| Bauordner ARM64 (A5) | 12–13 GB (eigene Toolchain, Kernel) | E: | ja |
| QEMU für ARM (`qemu-system-arm`, Debian) | rund 50–100 MB Download, 0,3 GB installiert | E: | ja (Download) |
| A/B-Abbilder (A6) | 0,3–0,5 GB je Abbild | F: `dist`, WSL | nein |
| Nachweise 0.8.0 | 0,1–0,3 GB | F: `docs` | nein |

Ergebnis: Mit P0.2 und A5 wächst die vhdx von 26 auf etwa 51 GB. Vorschlag für einen neuen Rahmen:
**55 GB auf E:**. Dabei bleibt die Möglichkeit, `bau-2` nach bestandenem Vollbauvergleich und
ausdrücklicher Freigabe zu entfernen (−11,9 GB). Eine sparsame vhdx (`wsl --manage … --set-sparse`)
ist eine WSL-Einstellung und braucht ebenfalls eine Freigabe.

## Technische Risiken

| Risiko | Wirkung | Gegenmaßnahme |
|---|---|---|
| Unschärfe in LVGL unter Software-Rendering (QEMU TCG, schwache SoCs) zu teuer | ruckelnde Oberfläche | gemessene Stufenwahl, Rückfall flach; Unschärfe nur auf statischen Hintergrund, nicht pro Bild |
| `backdrop-filter` fehlt in alten WebViews (Android TV 6) oder ist langsam | Glas unleserlich oder träge | Funktionsprüfung, Stufe 1 ohne Unschärfe mit dunklerer Fläche; Kontrastprüfung |
| Bewegung im Glasdesign widerspricht der Regel „keine Animationen“ | Latenz über 100 ms | Übergänge ≤ 120 ms, nur `transform` und `opacity`, abschaltbar |
| Reproduzierbarkeit scheitert auch im selben Pfad | Kriterium bleibt offen | Vergleich nennt Dateien; gezielte Patches (P0.3) |
| ARM64-Toolchain oder -Kernel brauchen andere Pakete | Downloads, Bauzeit, Speicher | vorher Liste mit Größen und Freigabe; nur Vorlage `qemu_aarch64_virt` |
| A/B-Umschaltung macht das Abbild unstartbar | Recovery nötig | nur virtuelle Datenträger; Fehlstartzähler; Test mit absichtlich kaputtem Update |
| webOS-Eingabeverlust hat eine andere Ursache als die App | B1 behebt nur die Sichtbarkeit | Mitschnitt aus 0.7.0 bleibt aktiv; Ursache weiter offen geführt |
| fremde Dauerlast auf dem PC | Zeitprüfungen nicht aussagekräftig | P0.4, Beobachter, keine fremden Prozesse antasten |
| persönliche adb-Kennung | Missbrauch bei verändertem Code | P0.1 und S3 |

## Nicht Teil von 0.8.0

Firmwareänderungen an realen Fernsehern, Installation auf realen Geräten, gerätespezifische Treiber im
Kern, Herstellerschlüssel, Releases.
