# R1 0.9.0: Reproduzierbarer Vollbau (Ergebnis 2026-11-28)

**Ergebnis: bestanden.** Beide Architekturen sind bitgleich reproduziert. `vergleiche.sh` meldet für beide Paare `ERGEBNIS: VOLLSTAENDIG GLEICH`.

## Aufbau

- **Quelle:**
  - Fester Stand `fc7f0fc` (Zweig `entwicklung/0.7.0`)
  - Per `git archive` exportiert nach `/opt/tvsmart/quelle-0.9.0-fc7f0fc`
  - Die Dateirechte kommen aus Git, nicht vom Dateisystem auf F:
- **Bauten:**
  - Vier vollständige Neubauten mit `TVS_PRUEFBAU=1`
  - Jeder in einem eigenen, vorher nicht vorhandenen Ordner unter `/opt/tvsmart/vollbau-0.9/` (`x86-a`, `x86-b`, `arm-a`, `arm-b`)
  - `bau.mjs` lehnt einen schon vorhandenen Ordner ab
  - Kein inkrementeller Bau und kein erneuter Abbildschritt
- **Ablauf:**
  - Nacheinander, jeweils mit Speicherwächter (Rahmen 115 GB)
  - Gesteuert von `vollbau-0.9.ps1` (hier abgelegt)
  - Konsole in `vollbau-0.9-konsole.txt`
- **Medien für ARM:** Die Medien des ARM-Baus stammen aus dem x86-Bau desselben Zweigs, `arm-a` aus `x86-a` und `arm-b` aus `x86-b`. So hängen auch diese Eingaben nicht von einem gemeinsamen Bau ab.
- **Vorbereitung:** `versionen.sh` und `quellen-sperre.sh pruefe` liefen vor dem ersten Bau (Konsole).

| Bau | Beginn | Ende | Exitcode | vhdx vorher → nachher (GB) |
|---|---|---|---|---|
| x86-a | 27.11. 22:17:56 | 23:11:08 | 0 | 40,36 → 51,70 |
| x86-b | 23:11:08 | 23:55:16 | 0 | 51,70 → 63,68 |
| arm-a | 23:55:16 | 28.11. 00:22:36 | 0 | 63,68 → 69,85 |
| arm-b | 00:22:36 | 00:50:39 | 0 | 69,85 → 76,06 |

Die Spitze lag bei 76,06 GB und damit klar unter dem Rahmen von 115 GB. Es gab keinen Abbruch. Die Verläufe stehen in `*-speicher.json`.

## Verglichene Bestandteile (Vergleichsdateien `vergleich-0.9-*.txt`)

| Bestandteil | x86_64 | aarch64 |
|---|---|---|
| Alle Abbilder in `images/` (SHA-256) | gleich, 8 Dateien | gleich, 12 Dateien |
| Kernel | `bzImage` gleich | `Image` gleich |
| Bootloader | `boot.img`, `grub.img`, `grub-eltorito.img` gleich | `u-boot.bin` gleich |
| Signierte Startartefakte | (x86: S4) | `tvs.itb` (signiertes FIT), `tvs-start-schluessel.dtb`, `system.img` (Slot mit FIT), `system.werte` gleich |
| Root-Dateisystem | `rootfs.ext2` gleich | `rootfs.ext2` gleich |
| Daten- und Steuerpartition | `daten.ext4`, `steuerung.ext4` gleich | `daten.ext4`, `steuerung.roh`, `sicher.img` gleich |
| Gesamtabbild und Partitionen aus dem MBR | `disk.img` gleich, p1–p4 nach Lage und Inhalt gleich | `disk.img` gleich, p1–p4 nach Lage und Inhalt gleich |
| Zielsystem, Dateiinhalte | 178 = 178, gleich | 178 = 178, gleich |
| Zielsystem, Metadaten (Art, Rechte, Besitzer, Größe, Linkziel) | 557 = 557, gleich | 558 = 558, gleich |
| Lizenzmanifeste `manifest.csv`, `host-manifest.csv` | gleich | gleich |
| Installationsabbilder | **noch nicht vorhanden** (Paket S3) | **noch nicht vorhanden** (Paket S3) |

Die Prüfsummen von 0.9.0:

| Abbild | SHA-256 |
|---|---|
| x86 `disk.img` | `6e816d47…d4d3450` |
| ARM `disk.img` | `c81172728e21…6dab8` |
| ARM `tvs.itb` | `a7a6a4d3…f45ef5` |

Die vollständigen Werte stehen in den Vergleichsdateien und unter `../os/bau*/*.sha256`.

## Unterschiede, die vorhanden sind, und ihr Nachweis

1. **Bauprotokolle** (`../os/bau/x86-*.log`, `../os/bau-aarch64/arm-*.log`)
   - Sie unterscheiden sich im Zeitstempel der ersten Zeile und im Ausgabeordner, der in den Befehlszeilen von Buildroot vorkommt (`.../vollbau-0.9/arm-a` gegenüber `.../arm-b`).
   - Das ist so beabsichtigt, weil die Ordner absichtlich verschieden sind.
   - Die Protokolle sind kein Bauergebnis. Dass der Ordnerpfad in keinem Ergebnis steckt, zeigen die gleichen Abbilder und das gleiche Zielsystem.
2. **Prüfsummendateien `*.sha256`**
   - Alle Zeilen mit Abbildern sind gleich.
   - Abweichend ist nur die letzte Zeile `bauordner_kb`. Sie stammt aus `du -sk` über den gesamten Bauordner (`os/bauhost/bauen.sh`, Zeile 95), also aus einer reinen Platzmessung.
   - x86: 11 892 932 gegenüber 11 892 900 KiB. ARM: 6 158 160 gegenüber 6 158 168 KiB.
   - Ursache ist die Belegung von Zwischendateien und Verzeichnisblöcken im Bauordner, nicht das Ergebnis.

Es gibt keine weiteren Unterschiede. Die Ursachen von 0.8 sind behoben und nicht wieder aufgetreten:

- ffmpeg-Bauordnerpfad in `config.h`
- `*-gdb.py` im ARM-Zielsystem
- Dateimodi vom Dateisystem auf F:

## Erhalten

- Alle vier Bauordner bleiben unter `/opt/tvsmart/vollbau-0.9/` (x86 je 12 GB, ARM 6,4 bzw. 5,9 GB). Gelöscht wurde nichts.
- Die vhdx ist danach 76,06 GB groß.

## Grenzen

- **Ein Bauhost:** Der Nachweis gilt für einen Bauhost, die Distribution `TVSMART-Bau` mit festen Werkzeugversionen (`versionen.sh`). Ein zweiter, unabhängiger Rechner wurde nicht verwendet.
- **Gleiche Uhrzeitbasis:** Beide Bauten nutzen dieselbe `SOURCE_DATE_EPOCH`. Verschieden waren der Ordner und die Uhrzeit des Baus.
- **Nicht enthalten:** Installationsabbilder (S3) und die signierten Startartefakte für x86 (S4). Beide sind nach ihrer Umsetzung erneut zu prüfen.
