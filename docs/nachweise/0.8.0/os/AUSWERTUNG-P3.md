# 0.8.0 Phase 3: Emulatornachweise (2026-11-25/26)

Aufbau von Signaturprüfung und Watchdog: `SICHERHEIT-WATCHDOG.md`.

**Ein Emulatorerfolg ist kein Nachweis für einen Fernseher oder TV-SoC.**

## Endstände

| | x86_64 | ARM64 |
|---|---|---|
| Abbild `disk.img` (SHA-256) | `5cddc13f38580fc6c7faa06dc59e645ec2eea9fc8168e92849505711f2b0ba11` | `a96e057a556b4705c7bb34e7638534571fa4d5c3f71f1e84e8480af825a6511c` |
| Kernel | `bzImage` `a480ef0c…` | `Image` `b8df84ca…` |
| Bau | inkrementell in `/opt/tvsmart/bau`, Protokolle `bau/` | erster Bau in `/opt/tvsmart/bau-aarch64` (2 009 s), danach inkrementell; Protokolle `bau-aarch64/` |
| Bauordner | 12,42 GB | 5,99 GB (Schätzung vorab ≈ 6 GB) |
| Abnahme | **`abnahme-06`: 135 PASS, 0 FAIL**, 3 398 s | **`arm64-abnahme-03`: 14 PASS, 0 FAIL** |
| Emulator | QEMU 10.0 x86_64, q35, TCG, 2 vCPU, 512 MB | QEMU 10.0 aarch64, virt, Cortex-A72, TCG, 2 vCPU, 512 MB |

## Ablauf und Läufe

Alle Läufe bleiben mit Protokollen erhalten, auch die gescheiterten.

| Lauf | Abbild | Ergebnis | Bedeutung |
|---|---|---|---|
| `probe-p3-01` | Zwischenstand | 12/10 | parallel zum ARM64-Bau gelaufen (Fehler meinerseits): Rechnerlast; dazu zwei Fehler im Testwerkzeug (Clustergrenze, Lage von `grubenv`) |
| `rauch-x86-01`, `rauch-aarch64-01` | Zwischenstände | – | Rauchtests nach dem Bau |
| `abnahme-03` | `ef5d394e…` | abgebrochen | Fund: Watchdog löste bei Film und Update aus (Oberfläche 10–11 s ohne Puls); Muster für umbrochene GRUB-Zeilen fehlerhaft |
| `probe-p3-02` | `fc38657b…` | 17/0 | Medienteil gezielt wiederholt, bei geringer Last kein Hänger |
| `abnahme-04` | `fc38657b…` | abgebrochen | **Fund: beschädigte Systempartition, GRUB blieb im Menü stehen** (W5) |
| `probe-p3-03` | `8851acc6…` | – | Kernelprüfung in GRUB kurz geprüft |
| `abnahme-05` | `8851acc6…` | 133/2 | **Fund: Stufenrückfall während der Wiedergabe startete den Film neu**; Leerlauffenster im Testskript falsch |
| **`abnahme-06`** | **`5cddc13f…`** | **135/0** | endgültig |
| `arm64-abnahme-01` | ARM64 Zwischenstand | 13/1 | Architekturprüfung im Testskript erwartete Kernelmeldungen, die `loglevel=5` unterdrückt |
| `arm64-abnahme-02` | ARM64 Zwischenstand | 14/0 | |
| **`arm64-abnahme-03`** | **`a96e057a…`** | **14/0** | endgültig, gleicher Oberflächenstand wie x86 |

## Gefundene und behobene Fehler im System

1. **Systempartition beschädigt → kein Rückfall** (`abnahme-04`, W5). Der Kernel liegt auf der Systempartition. GRUB konnte ihn nicht laden und blieb im Menü stehen. Weil nie ein Linux startete, griff auch kein Watchdog.
   - Behoben: GRUB prüft den Kernel vor dem Start und wechselt sofort auf die gültige Partition. Ohne startfähiges System meldet es `kein_system` und hält an.
   - Nachweis: W4 und W5 in `abnahme-06`.
2. **Neustart des Films durch automatischen Stufenrückfall** (`abnahme-05`, X). Während der Wiedergabe misst die Latenz vor allem den Videodekoder. Der Rückfall baute die Ansicht neu auf.
   - Behoben: Im Spieler gibt es keine Proben für die Rückfallregel und keinen Wechsel.
   - Nachweis: X in `abnahme-06` („ohne Neustart der Wiedergabe“).
3. **Oberfläche las das Update-Medium in ihrer Hauptschleife.** Während der Installation liest das Hilfsprogramm dasselbe Gerät in großen Blöcken.
   - Behoben: Während der Installation liest die Oberfläche das Medium nicht, sonst höchstens alle 5 s.
   - Nachweis: K in `abnahme-06` ohne Auslösung.
4. **Watchdog-Fehlalarm, wenn der Emulator keine Rechenzeit bekommt.** Die Uhr des Gastes springt danach vor.
   - Behoben: Lücken, in denen der Dienst selbst nicht lief, zählen nicht.
   - Nachweis: Einheitstest „System angehalten“ und `abnahme-03` Teil G, wo Lücken von 11 s ohne Auslösung blieben.
5. **Ausgabe des Watchdog-Zählers falsch** (Variable `n` überschrieben, gemeldet 69 statt 3); gespeichert war der Wert richtig. Behoben, Einheitstest ergänzt.
6. **Phase „Schreiben“ wurde vor dem Ungültig-Markieren gemeldet** (Einheitstest). Reihenfolge korrigiert.

Offen und nicht vollständig erklärt: In `abnahme-03` stand die Oberfläche während der Filmwiedergabe einmal 10,1 s ohne Puls, unter höherer Rechnerlast. Der Watchdog-Dienst lief in dieser Zeit regelmäßig. In `probe-p3-02`, `abnahme-05` und `abnahme-06` trat das nicht wieder auf. Für einen nächsten Fall hält der Dienst vor jeder Auslösung den Zustand aller Fäden der Oberfläche fest (Ereignis `befund`).

## P0 Update-Sicherheit (`abnahme-06`, Teile K, S, T)

| Prüfung | Ergebnis |
|---|---|
| gültig signiertes Paket (Folge 801) installiert, Probestart, bestätigt, `min_folge` 801 | PASS, 12,4 s bis „fertig“ |
| dasselbe Paket auf dem bestätigten System | PASS: `update_rueckschritt` |
| ohne Signatur (Format 1) | PASS: `update_unsigniert`, Partition B bytegleich zum Abbild |
| Manifest nach dem Signieren verändert | PASS: `update_signatur`, B bytegleich |
| mit nicht zugelassenem Schlüssel | PASS: `update_schluessel`, B bytegleich |
| fremder Schlüssel unter der Kennung des zugelassenen | PASS: `update_signatur`, B bytegleich |
| gültig signiert, ältere Folge (700) | PASS: `update_rueckschritt`, B bytegleich |
| gültig signiert, anderes Gerät | PASS: `update_geraet`, B bytegleich |
| Stromausfall beim Schreiben (L) | PASS: A startet unverändert, erneuter Versuch gelingt |
| Hauptdatei der Bootsteuerung beschädigt | PASS: GRUB `steuer=sicherung`, System repariert, nächster Start `steuer=haupt` |
| beide Dateien beschädigt | PASS: GRUB `steuer=keine`, startet A, System schreibt beide neu |
| ein Byte der Nutzdaten gekippt (M) | PASS: `update_pruefsumme` |
| gescheiterte Updates (N ohne Oberfläche, O ohne init) | PASS: drei Probestarts, Rückfall, Einstellungen erhalten |

„Partition B bytegleich“ bedeutet: Der Bereich wurde durch die Schreibschicht gelesen, sein SHA-256 gleicht dem
Grundabbild (`os/bauhost/schicht.sh gleich`).

## P0 System-Watchdog (`abnahme-06`, Teile W1–W5)

| Fall | Ablauf | Ergebnis |
|---|---|---|
| W1 Oberfläche friert ein | je Start eine Auslösung, Rücksetzen durch die Hardware, Abstände 37/48/48 s; nach drei Starts Wiederherstellung ohne Watchdog; 90 s keine weiteren Starts | PASS |
| W2 Oberfläche startet nicht | Auslösung `kein_bereit` nach 60 s, Abstände 80/91/91 s, dann Wiederherstellung, kein weiterer Start | PASS |
| W3 Startbestätigung bleibt aus | wie W2 | PASS |
| W4 Systempartition A beschädigt, B leer | `kernel_fehlt`, `kein_system`, eine Startentscheidung in 90 s, keine Schleife | PASS |
| W5 aktive Partition B beschädigt nach bestätigtem Update | `kernel_fehlt ziel=B`, sofort A, Rückfall gemeldet, System bereit | PASS |
| wiederholte Neustarts | Zähler 1, 2, 3 in GRUB, Watchdog-Zähler 1, 2, 3, danach Wiederherstellung; Zähler werden in der bereiten Wiederherstellung zurückgesetzt | PASS |

Nie meldete der Dienst `wirkungslos`: Jedes Rücksetzen kam vom Hardware-Watchdog (QEMU i6300esb).

## P1 Messqualität

**CPU-Last des Prüfrechners.** `Win32_Processor.LoadPercentage` lieferte 0 %, gleichzeitig lag die tatsächliche Last bei 73 %. Die WMI-Leistungsklassen fehlen auf diesem Rechner. Neu ist `werkzeuge/rechnerlast.mjs`:

- Gesamtlast aus den Kernzeiten (`os.cpus()`)
- Last je Prozess aus der Prozessorzeit über ein Messfenster (`Get-Process`)
- Fremde Prozesse werden nur gelesen, nie beeinflusst.

Die WSL-VM (`vmmem`) gibt ohne Administratorrechte keine Prozessorzeit preis. Ihr Anteil steckt in „nicht zuordenbar“.

Fremde Last während der Läufe:

- Vor `abnahme-03` liefen fremde Prozesse eines anderen Projekts mit bis zu 18 % (`nima-*`). In `abnahme-03` Teil G gab es Rechenzeitlücken des Gastes bis 11 s.
- Während `abnahme-06` lag die Gesamtlast bei 10–18 %, fremd 1,5–8 % (Chrome).

**Getrennte Latenz** (`abnahme-06`, Teil B, je 24 Fokuswechsel, p95):

| Stufe | Eingang (Kernel bis Programm) | Verarbeitung (bis Zeichenbeginn) | Bildaufbau | Taste bis Bild | gesamt ab Kernel | Ansichtswechsel | gemeldete Fläche (Median) |
|---|---|---|---|---|---|---|---|
| flach | 32 ms | 69 ms | 36 ms | 73 ms | 90 ms | 134 ms | 0,47 Mpx |
| Glas | 29 ms | 64 ms | 33 ms | 70 ms | 75 ms | 116 ms | 0,47 Mpx |
| Milchglas | 39 ms | 67 ms | 43 ms | 80 ms | 88 ms | 147 ms | 0,59 Mpx |
| räumlich | 31 ms | 62 ms | 49 ms | 104 ms | 114 ms | 145 ms | 1,85 Mpx |

Zum Vergleich `abnahme-02` (vor den Änderungen, andere Rechnerlast), Taste bis Bild p95: flach 83, Glas 74, Milchglas 74, räumlich 139 ms.

Die Eingangszeit war vorher nicht messbar. Sie stammt aus dem evdev-Zeitstempel auf `CLOCK_BOOTTIME`.

Die gemeldete Fläche ist die Summe der ungültig gemeldeten Bereiche je Bild, mit Überlappungen. Die räumliche Stufe macht durch Skalierung und Schatten etwa viermal so viel ungültig wie flach.

## P1 Stabilität und Darstellung

| Prüfung (`abnahme-06`) | Ergebnis |
|---|---|
| Leerlauf Startseite, volles 10-s-Fenster | 0 Bilder gezeichnet |
| Leerlauf Aktualisierungsansicht (Takt alle 500 ms) | 0 Bilder; vorher setzte jeder Takt gleiche Texte und erzwang ein neues Bild |
| Film und Bedienung gleichzeitig (8 Sprünge) | 145 Bilder, 17 verworfen, Ton durchgehend (1000 Hz 12,5 s am Ausgang), kein Neustart der Wiedergabe |
| Stufenwahl unter gemessener Last (2 Rechenfäden, Gast-CPU 99,9 %) | Start: Milchglas statt räumlich (räumlich 149 ms, Milchglas 36 ms); im Betrieb ein Rückfall auf Glas nach p95 234 ms; ohne Last räumlich 57 ms |
| 20 Tasten in 211 ms | alle verarbeitet, Ziel erreicht |
| Langzeit 10 min, 81 Runden Wiedergabe und Bedienung | kein Absturz; RSS nach dem Einlauf 11 744 → 11 248 kB; MemAvailable 459 716 → 462 140 kB |
| Film (Teil J) | 101 Bilder, 3 verworfen, CPU 46 %, RSS 17,6 MB |

Optimierungen dieser Phase:

- Die Hauptschleife wartet mit `poll()` auf Tasten statt fest zu schlafen.
- Ein Bild wird direkt nach einer Taste gezeichnet, statt bis zu 33 ms auf den Takt zu warten.
- Texte werden nur bei Änderung gesetzt.

Offen: Die Verarbeitung (≈ 65 ms unter TCG) ist der größte Anteil. Sie umfasst Stil- und Layoutberechnung von LVGL beim Fokuswechsel und ist noch nicht weiter zerlegt.

## P1 ARM64 (`arm64-abnahme-03`)

| Prüfung | Ergebnis |
|---|---|
| Profil qemu-aarch64, alle neun Schnittstellen bereit, Bootlader `kernel-direkt`, ohne A/B | PASS |
| ARM64-Kernel (Image-Kopf `ARM\x64`) in `qemu-system-aarch64`, keine Panik | PASS |
| grafische Oberfläche 1280x720 über virtio-gpu | PASS |
| Eingabe (virtio-Tastatur, evdev): Fokus, OK, Zurück | PASS, Taste bis Bild p95 ≈ 85 ms |
| Einstellungen über Neustart | PASS |
| Netzwerk eth0 per DHCP | PASS |
| Film (MPEG-4/AAC) und FLAC, Ton am Ausgang (1000 Hz, 660 Hz) | PASS |

Gemeinsame Teile:

- dieselben Quellen der Oberfläche und der Hardware-Abstraktion
- dasselbe Overlay mit Skripten, Prüfschlüssel und `tvs-signatur`

Nur im ARM64-Profil eigen sind:

- `profil.conf`
- Kernel-Ergänzung (virtio-gpu, virtio-input)
- Partitionen (System, Daten)
- Bootlader-Umsetzung `kernel-direkt` in `system_linux.c`

Die Testmedien stammen aus dem x86-Bau, weil das Ziel-FFmpeg auf dem x86-Bauhost nicht läuft. Sie sind bytegleich (geprüft). Watchdog und A/B gibt es im ARM64-Profil nicht.

## Einheitstests (Bauhost) und Windows-Tests

- `einheit-p3-2.txt`: 25 Einstellungen, 68 Update-Werkzeug (mit echtem `tvs-signatur` aus dem Zielsystem), 13 Watchdog-Dienst, 24 Syntaxprüfungen: alle bestanden.
- `npm test`: 367/367 (345 aus 0.7.0, 10 aus Phase 2, 12 neu).

## Speicher

| | Wert |
|---|---|
| `ext4.vhdx` vor Phase 3 | 41,81 GB |
| nach ARM64-Bau und allen Läufen | 50,60 GB (Rahmen 55 GB) |
| Downloads | libsodium 1,65 MB, Bootlin-Toolchain aarch64 musl 78 MB, qemu-system-arm 10 MB (apt); alle in der Bau-Distribution auf E: |
