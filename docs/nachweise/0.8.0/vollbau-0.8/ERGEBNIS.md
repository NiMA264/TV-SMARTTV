# Reproduzierbarkeitsnachweis 0.8.0 – Ergebnis (2026-11-27)

**Ergebnis: NICHT BESTANDEN.** Beide Architekturen zeigen Abweichungen. Keine Ausnahme wurde eingetragen; das Ergebnis wird nicht als Erfolg gewertet.

## Durchführung

- **Quelle:** `git archive` von Commit `8f446bd` (Inhalt gleich `530841e`, nur die Dateimodi sind korrigiert). Export nach `/opt/tvsmart/quelle-0.8.0-8f446bd`, ein Export für alle Bauten.
- **Vier saubere Vollbauten** nacheinander, jeweils über `werkzeuge/bau.mjs --pruefbau --quelle` mit Speicherwächter. Kein Bau war inkrementell.
  - `x86-a`
  - `x86-b`
  - `arm-a`, mit Medien aus `x86-a`
  - `arm-b`, mit Medien aus `x86-a`
  - Ausgaben unter `/opt/tvsmart/vollbau-0.8/<name>`.
- **Vergleich:** `os/bauhost/vergleiche.sh` aus dem Export. Verglichen werden:
  - Abbilder
  - Partitionen von `disk.img`
  - Startdateien
  - Inhalt und Metadaten des Zielsystems
  - Lizenzmanifeste (`manifest.csv`, `host-manifest.csv`)
- **Zeiten:**

  | Bau | Dauer |
  |---|---|
  | x86-a | 40 min |
  | x86-b | 41 min |
  | arm-a | 26 min |
  | arm-b | 26 min |

  Alle Bauten liefen von 07:07 bis 09:21 und endeten mit Exitcode 0. Konsole: `konsole.txt`.
- **Speicher** (GB = 10⁹ Byte, wie Wächter und Rahmen):

  | Bau | Zuwachs der vhdx |
  |---|---|
  | x86-a | 12,28 GB |
  | x86-b | 12,38 GB |
  | arm-a | 6,11 GB |
  | arm-b | 6,17 GB |

  Die vhdx wuchs von 66,46 GB vor x86-a auf **103,47 GB** am Ende; das war zugleich die Spitze. Der Rahmen liegt bei 115 GB. Auf E: blieben 262,4 GB frei. Verlauf je Bau: `*-speicher.json`.
- Der vorherige fehlgeschlagene Versuch `x86-1` ist in `x86-1-speicher.json` festgehalten. Er schlug fehl wegen fehlender Ausführungsrechte in Git, die durch `0736b00`/`8f446bd` behoben sind. Sein Bauordner bleibt erhalten.

## Befund

| Bereich | x86-a ↔ x86-b | arm-a ↔ arm-b |
|---|---|---|
| Kernel (`bzImage` / `Image`) | gleich | gleich |
| Startdateien (`boot.img`, `grub*.img`, `u-boot.bin`, `tvs-start-schluessel.dtb`, `steuerung.*`) | gleich | gleich |
| FIT im Zielsystem (`/boot/tvs.itb`) | — | gleich |
| Steuerpartition, System B (leer), Daten | gleich | gleich |
| **System A / `rootfs.ext2` / `disk.img`** | **verschieden** | **verschieden** |
| Zielsystem: Dateien gesamt | 178 / 178 | 179 / 179 |
| **Zielsystem: abweichende Dateien** | **8** (`ffmpeg`, `libav*`, `libsw*`) | **9** (dieselben und `libstdc++.so.6.0.33-gdb.py`) |
| Zielsystem: Metadaten (Art, Rechte, Besitzer, Größe, Linkziel) | gleich | gleich |
| Lizenzmanifeste | gleich | gleich |

### Ursache (`ursache.txt`)

Die Abweichungen sind pfadabhängig: Der absolute Pfad des Bauordners wird in Dateien des Zielsystems geschrieben.

- **ffmpeg:**
  - Der Konfigurationstext `FFMPEG_CONFIGURATION` enthält `--cross-prefix=/opt/tvsmart/vollbau-0.8/x86-a/host/...` und `--sysroot=...`.
  - Er wird in `ffmpeg` und in jede `libav*`/`libsw*` eingebaut, zum Beispiel für `av*_configuration()`.
  - Je Datei unterscheiden sich 3 bis 6 Bytes, genau die Zeichen `a`/`b` im Pfad. Die Dateigrößen sind gleich.
- **`libstdc++.so.6.0.33-gdb.py`** (nur ARM, aus der externen Bootlin-Toolchain):
  - Das gdb-Hilfsskript enthält `pythondir` und `libdir` mit dem Bauordner.
  - Es gehört nicht ins Zielsystem.

Andere Ursachen wurden nicht gefunden:

- keine Zeitstempel
- keine zufällige Reihenfolge
- keine abweichenden Metadaten

Dass ein Bau im selben Ordner bitgleich wäre, ist damit wahrscheinlich, **aber nicht nachgewiesen**. Es gilt nicht als Ersatz für den Nachweis.

### Zusatzbefund (kein Reproduzierbarkeitsnachweis)

Verglichen wurden die Vollbauten `x86-a`/`arm-a` mit den abgenommenen inkrementellen Bauten `/opt/tvsmart/bau` und `/opt/tvsmart/bau-aarch64` (`zusatz-*.txt`, `zusatz-manifest-diff.txt`). Es gibt drei Unterschiede:

1. Dieselben pfadabhängigen ffmpeg-Dateien.
2. Die inkrementellen Bauten aus dem Arbeitsordner auf F: (drvfs) übernehmen drei Overlay-Dateien mit Modus 755 statt 644: `etc/inittab`, `etc/tvs/profil.conf`, `etc/tvs/update-schluessel`.
   - Ursache: drvfs meldet alle Dateien als ausführbar.
   - Der Git-Export setzt die richtigen Modi.
3. `manifest.csv` nennt den Quellpfad des Pakets `tvs-oberflaeche`: `/mnt/f/...` gegen `/opt/tvsmart/quelle-...`.

Außerdem unterscheiden sich `aserver` und `libatopology` (alsa-lib) zwischen Voll- und inkrementellem Bau. Das stammt vermutlich aus einem anderen Bauordnerpfad im inkrementellen Bau und ist nicht weiter untersucht.

Der Kernel und alle Startdateien sind auch hier gleich.

## Folgerung für 0.9.0 (Paket R1)

1. **ffmpeg pfadunabhängig machen:** Nach dem Konfigurieren in `config.h` den Bauordner aus `FFMPEG_CONFIGURATION` entfernen. Das geht über einen Paket-Hook im eigenen `br2-external`, ohne Eingriff in Buildroot selbst.
2. **`*-gdb.py`** in `post-build.sh` aus dem Zielsystem entfernen.
3. **Inkrementelle Bauten** nur noch aus einem Git-Export oder mit korrigierten Modi. Abnahmeabbilder sollten aus einem Export stammen.
4. **Wiederholung von R1** mit zwei Vollbauten je Architektur in **verschiedenen** Ordnern. Bestanden ist sie nur mit „VOLLSTÄNDIG GLEICH“.
   - Speicherbedarf etwa 37 GB. Mit dem jetzigen Stand (103,5 GB) überschreitet das den Rahmen von 115 GB.
   - Nötig ist deshalb vorher eine Freigabe: entweder die Archivierung der vier Vollbauten und von `x86-1` (zusammen etwa 43 GB) auf F:, oder ein größerer Rahmen.
