# Abnahmebericht 0.8.0 (Abschluss, 2026-11-27)

**Status: Entwicklungsmeilenstein mit dokumentierten Restfehlern. Kein produktives Release.**

Eingehalten wurde:

- Kein Merge nach `main`, kein Push, kein Tag.
- Kein produktiver Schlüssel.
- Kein Fernseher verändert oder geflasht, keine Hardware bestellt.
- Keine fremden Prozesse beendet oder pausiert.
- Keine Bauordner, Buildartefakte oder Sicherungen gelöscht oder verschoben.

Vorläufer:

- Phase 2: `ABNAHME-0.8-ZWISCHEN.md`
- Phase 3: `ABNAHME-0.8-PHASE3.md`
- Phase 4: `ABNAHME-0.8-PHASE4.md`
- Gesamtstand: `STAND-0.8.md`

## Ergebnis auf einen Blick

| Bereich | Ergebnis | Nachweis |
|---|---|---|
| x86_64 Gesamtabnahme (QEMU) | **145 PASS, 0 FAIL**, Abbild `2a202400…` | `docs/nachweise/0.8.0/os/abnahme-p5-02/` |
| ARM64 Gesamtabnahme (QEMU) | **90 PASS, 0 FAIL**, Abbild `76a8adc8…` (Stand `530841e`) | `docs/nachweise/0.8.0/os/arm64-abnahme-p5-03/` |
| Watchdog-Restfenster | **behoben**, Regressionstest W6 auf beiden Architekturen bestanden | `abnahme-p5-01`, `arm64-abnahme-p5-01` |
| Reproduzierbarkeit (vier Vollbauten) | **NICHT BESTANDEN**; Ursache gefunden: Bauordnerpfad in ffmpeg und gdb.py | `docs/nachweise/0.8.0/vollbau-0.8/ERGEBNIS.md` |
| Speicherrahmen | 115 GB mit Wächter, eingehalten (Spitze 103,5 GB) | `*-speicher.json`, `os/bauhost/speicherrahmen.conf` |
| Hardware 0.9.0 | Empfehlung ODROID-C4 (Amlogic S905X3), Vergleich Orange Pi 3 LTS | `docs/HARDWARE-EMPFEHLUNG-0.9.md` |
| webOS 6.0 Regression | 85 PASS, 0 FAIL | `docs/nachweise/0.8.0/webos-6.0-os08p5-regression/` |
| Android TV 14 Regression | erster Lauf **36 PASS, 2 FAIL** (Systemeinstellung im Vordergrund), Kontrolllauf mit 60 s Ruhe nach dem Start 118 PASS, 0 FAIL | `docs/nachweise/0.8.0/android-erststart/34-os08p5-regression*/` |
| ARM64-Härtung 0.9.0 (Emulator) | 109 PASS, 0 FAIL, einschließlich H1–H6 | `docs/nachweise/0.9.0/os/arm64-h-02/` |

## 1. Speicherstrategie (Option B)

Vor der Erhöhung wurde gemessen:

- E: 311 GB frei.
- vhdx-Datei 53,7 GB. Die innere ext4 ist virtuell 1081 GB groß; maßgeblich ist die Dateigröße der vhdx.

Umsetzung:

- `os/bauhost/speicherrahmen.conf`:
  - `RAHMEN_GB=115`
  - `RESERVE_GB=2`
  - `LAUFWERK_MIN_FREI_GB=50`
- Umgebungsvariablen dürfen die Grenzen nur verschärfen.
- Bauwächter `werkzeuge/bau.mjs`:
  - startet `bauen.sh` in einer eigenen Prozessgruppe
  - misst alle 30 s die vhdx und den freien Platz
  - beendet bei Überschreitung **nur diese Gruppe**
- Abnahmewächter in `werkzeuge/os-abnahme.mjs`: gleiche Grenzen vor jeder neuen Schreibschicht.

Verlauf:

| Zeitpunkt | vhdx |
|---|---|
| vor x86-1 | 53,78 GB |
| nach dem gescheiterten x86-1 | 66,33 GB |
| nach x86-a / x86-b / arm-a | 78,74 / 91,12 / 97,23 GB |
| nach arm-b (Spitze) | 103,47 GB |

Alle Werte in GB = 10⁹ Byte. Auf E: blieben am Ende 262,4 GB frei. Keine Abbrüche durch den Wächter. Andere Projekte und bestehende Bauordner sind unverändert.

## 2. Watchdog-Restfehler

- **Fehler:** Die Pulsfrist von 10 s begann mit der Bereitmarke. Die Messung der Glasstufen läuft danach und pulste nicht. Eine lange, aber normale Messung, etwa bei Pausen des Wirts, galt deshalb als Einfrieren.
- **Korrektur:** in `os/oberflaeche/dienste/wache.c` und `app/main.c`, `ansichten.c`.
  - „Gestartet“ gilt erst mit Bereitmarke **und** erstem Puls. Bis dahin gilt nur die Startfrist von 60 s, mit dem neuen Grund `kein_puls`.
  - Die Startmessung pulst nach jedem gezeichneten Bild (`tvs_puls()`). Damit bezieht sich die Frist auf den tatsächlich überwachten Zustand.
  - Die Grenze von 10 s ist **unverändert**; das prüft der Test in beiden Profilen.
- **Deterministischer Regressionstest W6:**
  - Der Testeingriff `messung-langsam` verlängert jedes Messbild um 1,5 s, also 12 s je Stufe.
  - Erwartet: kein Watchdog-Neustart und die Oberfläche bereit.
  - Ergebnis: bestanden auf x86 (25,6 s Messung) und ARM64 (12,8 s).
- **Einheitstest `wache_test.sh`:** 19 Prüfungen, darunter Restfenster, Einfrieren nach dem Start und `kein_puls`.
- **Gegenprobe:** Der alte Stand `be1ced7` scheitert an 3 Prüfungen, `cb2425b` an 2, der neue Stand an 0.
- **10-s-Ereignis aus `abnahme-03`:** Formal bleibt es ungeklärt, weil es sich nicht wiederholen ließ. Der vermutete Mechanismus, eine Fehlauslösung im Startfenster, ist behoben und durch W6 abgedeckt.
- **H1** (synchrones Öffnen blockiert): wird nur noch als Diagnosehypothese (`HYPO`) geführt. In `abnahme-p5-02` nicht bestätigt; das zählt nicht als Produktfehler.

## 3. Reproduzierbarkeit

Durchführung:

- Vier saubere Vollbauten aus dem Git-Export von `8f446bd`: x86-a, x86-b, arm-a, arm-b.
- Jeder lief in einem eigenen Ordner.
- Verglichen wurden Abbilder, Partitionen, Startdateien, Inhalt und Metadaten des Zielsystems sowie Lizenzmanifeste.

Ergebnis:

| Gleich | Verschieden |
|---|---|
| Kernel, alle Startdateien (GRUB bzw. U-Boot, Prüfschlüssel, Bootsteuerung), FIT, Daten- und Steuerpartition, Metadaten des Zielsystems, Lizenzmanifeste | System A: x86 8 Dateien, ARM 9 Dateien |

Ursache:

- `ffmpeg` und `libav*`/`libsw*` bauen die Konfigurationszeile mit dem absoluten Bauordner ein; je Datei unterscheiden sich 3 bis 6 Bytes.
- Unter ARM kommt `libstdc++…-gdb.py` aus der Toolchain hinzu.

Das Ergebnis lautet **nicht bestanden**; es wurde keine Ausnahme eingetragen.

Korrektur für 0.9.0 (im Arbeitsordner, Wiederholung von R1 steht aus):

- Hook in `os/br2-external/external.mk`
- Entfernen von `*-gdb.py`
- feste Modi der Overlay-Dateien
- Wächter in `post-build.sh` gegen Bauordnerpfade im Zielsystem

Der erste Versuch `x86-1` scheiterte, weil in Git die Ausführungsrechte fehlten; behoben durch `0736b00`/`8f446bd`. Er ist festgehalten und sein Ordner bleibt erhalten.

## 4. ARM64-Sicherheit

Die Härtung S1/S2 läuft als **0.9.0-Entwicklung im Emulator**:

- dm-verity
- signierter Kernel und Devicetree im FIT
- signierte Angaben
- Anti-Rollback-Zähler
- Negativtests

Stand und Nachweis stehen in `docs/ARM64-VERTRAUENSMODELL-0.8.md` (Abschnitt Umsetzung) und `docs/PLANUNG-0.9.md`.

Für 0.8.0 selbst gelten weiter die Grenzen aus Phase 4:

- nur Kernel im FIT signiert
- Rollback-Schutz nur im laufenden System
- Testschlüssel

## 5. Hardware für 0.9.0

Empfehlung (`docs/HARDWARE-EMPFEHLUNG-0.9.md`):

- **ODROID-C4 (S905X3):** offener Startweg im Hauptzweig (nur die FIP ist proprietär), Recovery über USB, HDMI mit CEC, meson-vdec, eMMC-Modul, Platine etwa 60–70 USD, Satz etwa 110–130 USD.
- **Orange Pi 3 LTS (Allwinner H6):** zum Vergleich, weil der Startweg vollständig quelloffen ist. Dafür ist die Hardware schwächer.
- **Nicht empfohlen:**
  - Raspberry Pi: geschlossene Firmware, kein Hauptzweig-Dekoder
  - RK3566: kein HEVC/VP9 im Hauptzweig
  - Banana Pi M5: teurer bei gleichem SoC

Es wurde nichts bestellt und nichts geflasht.

## Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `npm test` | 378/378, darin 4 neue Quelltests der Härtung |
| Einheitstests Bauhost (`einheit-p5-1.txt` für 0.8.0, `0.9.0/os/einheit-h1.txt` für den Stand 0.9) | jeweils 25 + 80 + 19 sowie Syntax, alle bestanden |
| webOS 6.0 `webos-6.0-os08p5-regression` | 85 PASS, 0 FAIL |
| Android TV 14 `34-os08p5-regression` | **36 PASS, 2 FAIL** (siehe unten) |
| Android TV 14 `34-os08p5-regression-warten60` | 118 PASS, 0 FAIL |
| ARM64 0.9.0 `arm64-h-01`, nur `grund` | **0 PASS, 6 FAIL**: Kernel stürzte vor der Konsole ab (Devicetree ohne Firmware erzeugt, behoben) |
| ARM64 0.9.0 `arm64-h-02`, vollständig | **109 PASS, 0 FAIL** |
| x86_64 `abnahme-p5-01` (wache, haenger) | 23 PASS, 0 FAIL |
| x86_64 `abnahme-p5-02`, vollständig | **145 PASS, 0 FAIL** |
| ARM64 `arm64-abnahme-p5-01` (wache) | 15 PASS, 0 FAIL |
| ARM64 `arm64-abnahme-p5-02` | **abgebrochen, ungültig**: Werkzeuge im Arbeitsordner waren schon auf 0.9 umgebaut (siehe eigene Fehler) |
| ARM64 `arm64-abnahme-p5-03`, vollständig, Worktree `530841e` | **90 PASS, 0 FAIL** |

### Einordnung der Android-Regression

- **Erster Lauf:** Beim Umschalten auf „pl“ stand plötzlich die Android-Systemeinstellung im Vordergrund („Set your device name“). Das Werkzeug sendet dann absichtlich keine Tasten mehr; danach brach der Lauf ab.
- **Kein Produktfehler aus diesem Abschnitt:** Seit `be1ced7` haben sich `src/`, `plattformen/` und die Android-Werkzeuge nicht geändert.
- **Hypothese:**
  - Kurz nach einem schnellen Kaltstart des Emulators (66 s, in Phase 4 190 s) öffnet das System selbst die Einstellungen.
  - Geprüft mit genau einem Kontrolllauf mit 60 s Ruhe nach dem Start: 118/0.
  - Das stützt die Hypothese, beweist sie aber nicht.
- Der erste Lauf bleibt als FAIL stehen und wird nicht umgewertet.
- Folge für 0.9.0: Das Werkzeug sollte vor der Abnahme warten, bis das System ruht, statt fest 0 s zu warten.

## Eigene Fehler in diesem Abschnitt

1. **ARM-Abnahme mit vorzeitig umgebauten Werkzeugen** (`arm64-abnahme-p5-02`, zweimal):
   - Zuerst fehlte `system.img`; dann trat `@DTB@` aus dem 0.9-Update-Paket auf.
   - Behoben, indem die Abnahme in einem Git-Worktree des abgenommenen Stands lief, mit Kopien der Abbilder.
   - Die Konsole ist als `konsole-abgebrochen.txt` aufbewahrt.
2. **Dateimodi in Git:** Skripte, die Buildroot direkt ausführt, standen auf 100644. Auf drvfs fällt das nicht auf; der erste Vollbau `x86-1` scheiterte daran.
3. **Korrektur der Modi mit `git update-index --chmod`:** Dabei wurde auch Inhalt aus dem Arbeitsordner (0.9) in `0736b00` übernommen. `8f446bd` stellte den Inhalt von `530841e` wieder her (`--cacheinfo`); der Vollbau lief aus `8f446bd`.
4. **Eigener Test erwartete Zwischencode:** angepasst.
5. **Speicher zunächst in GiB statt GB angegeben** (96,37 statt 103,47 GB). Korrigiert; maßgeblich sind die Werte des Wächters.
6. **Härtung 0.9:** vier Fehler bis zum ersten erfolgreichen Start, alle vor der Abnahme behoben. Aufgeführt in `ARM64-VERTRAUENSMODELL-0.8.md`, Abschnitt 3a.

## Restfehler und Grenzen 0.8.0

1. **Reproduzierbarkeit nicht nachgewiesen.** Die Korrektur liegt vor, die Wiederholung braucht etwa 37 GB. Das geht nur mit Archivierung nach F: oder einem größeren Rahmen, also mit Freigabe.
2. **ARM64-Vertrauenskette** wie in Phase 4: nur Testschlüssel, keine Hardwareverankerung. Die Härtung ist Teil von 0.9.0.
3. Unverändert:
   - Stufe „räumlich“ liegt unter TCG über der Latenzgrenze.
   - Kein WLAN und kein IPv6.
   - Nur Software-Dekodierung.
   - Testmedien für ARM64 stammen aus dem x86-Bau.
   - Emulation ist kein Nachweis für Fernsehgeräte.
4. Der Projektschlüssel für Android ist noch nicht auf DPAPI umgestellt.
5. **Speicher:** vhdx 111,8 GB von 115 GB. Ohne Freigabe (Archivierung oder größerer Rahmen) sind keine weiteren Bauten oder WSL-Abnahmen möglich. Auch eine x86-Abnahme mit dem geänderten gemeinsamen Werkzeug (`ZIEL.version`) steht deshalb aus.
6. Die Oberfläche meldet ihre Komponentenversion `tvs-oberflaeche` 0.8.0, auch im Stand 0.9.

## Git-Stand

| Commit | Inhalt |
|---|---|
| `530841e` | Endstand 0.8.0 |
| `0736b00` | Dateimodi |
| `8f446bd` | Korrektur zu `0736b00` |
| `c93aea7` | Reproduzierbarkeitsnachweis |

Alle Commits liegen auf `entwicklung/0.7.0`; es gibt keinen Push, keinen Merge und keinen Tag. Der Worktree `F:\Projekte\TV-SMARTTV-abnahme-530841e` stammt aus dieser Sitzung und dient der Abnahme. Er bleibt bis zu deiner Entscheidung erhalten.
