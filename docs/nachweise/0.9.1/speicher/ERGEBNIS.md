# Speicherbereinigung 2026-12-01 – Archivierung (ohne Löschung)

Auftrag: „Erst Speicher bereinigen“. Verfahren nach der Löschregel: erst vollständig auf F: archivieren
und prüfen, dann die geprüfte Pfadliste zur **gesonderten** Löschfreigabe vorlegen.
**Gelöscht wurde nichts.**

## Ausgangslage

- WSL-Distribution TVSMART-Bau, Dateisystem `/`: 133,6 GB belegt (vor und nach dem Lauf gleich).
- VHDX auf E: 110,89 GB (Speicherrahmen 115 GB).
- F: genug frei für die Archive (19,0 GB).

## Kandidaten und Archive

Ziel: `F:\Projekte\TV-SMARTTV-archiv\speicher-2026-12-01\`

| Kandidat | belegt | Dateien | Archiv (tar.xz) | Begründung |
|---|---:|---:|---:|---|
| 13 Quellexporte `quelle-0.9.0-*`, `quelle-0.9.1-*` | 6,0 GB | je 3 777–4 811 | je 123–146 MB | Git-Exporte alter Commits, jederzeit aus Git reproduzierbar; kein aktiver Bauordner verweist darauf |
| `vollbau-0.9-s3/s3-x86-a4` | 12,7 GB | 762 953 | 2,34 GB | übrig gebliebener S3-Bau 0.9.0, Partner b4 wurde schon archiviert und gelöscht |
| `vollbau-0.9-r1/r1-arm-a`, `r1-arm-bbbbb`, `r1-x86-a`, `r1-x86-bbbbb` | 38,1 GB | 2 054 756 | 1,68 / 1,68 / 2,33 / 2,34 GB | Reproduktionsbauten Phase C 0.9.0; Ergebnis liegt im Release-Ordner |
| Inhalt von `laeufe` (59 Unterordner) | 33,4 GB | 851 | 6,88 GB | Abnahmeläufe mit Schichten und Medien; Protokolle liegen in `docs/` |

Größen aus `inventar.txt`; Archivprüfsummen in `archive.sha256`.

**Bleibt bestehen:**

- aktive Bauordner `bau`, `bau-aarch64`, `bau-0.9-aarch64`, `bau-0.9.1-c4`, `bau-0.9.1-rp64`;
- `dl`, `buildroot-2026.02.3`, `quellen`, `schluessel`, `ansicht`, `s4-proto`;
- die Quellexporte `quelle-0.8.0-*` sowie `quelle-0.9.1-d59aef4` und `quelle-0.9.1-25da618`, die die C4- und RockPro64-Bauten verwenden.

## Prüfungen je Archiv

1. Manifest des Originals: Metadaten, Hardlink-Gruppen und SHA-256 jeder Datei.
2. `tar.xz` mit Prüfsumme, dann `xz -t`.
3. `tar --compare` gegen das Original.
4. Wiederherstellungsprobe in ein eigenes ext4-Abbild auf E:, Manifest der Probe gegen das Original.

**Ergebnis (`protokoll.txt`):**

- 19 von 19 Archiven: `tar=0 xz=0`, `xz_test=0`, `tar_compare=0` (0 Zeilen) und Entpacken ohne Fehler.
- 56 von 57 Probevergleichen GLEICH.
- Fingerabdruck der aktiven Ordner vor und nach dem Lauf identisch (`51696729…`).
- `archive_sha256_ok`.

### Abweichung `s3-x86-a4` – offen benannt

- **Befund:** In der ersten Probe war `probe_sha256=ABWEICHUNG`. 26 aufeinanderfolgende Zeilen der
  Hashliste hatten im Probeabbild andere Werte, alle unter
  `build/host-gcc-final-14.3.0/gcc/testsuite/g++.dg/coroutines/torture/`.
  Metadaten und Hardlink-Gruppen waren gleich, `tar --compare` gegen das Original war fehlerfrei.
- **Klärung (`pruefe-s3.sh`):**
  - Die 26 Dateien wurden frisch aus dem Archiv entpackt und mit dem Original verglichen: alle 26 gleich.
  - Die frischen Hashes stimmen mit dem Original-Manifest überein. Das Probe-Manifest war für diese
    Zeilen falsch.
  - Archiv und Original sind also korrekt. Der Fehler lag beim ersten Lesen oder Schreiben im
    Probeabbild auf E:.
  - Die genaue Ursache ist nicht abschließend bestimmt.
- **Wiederholung (`probe-wiederholen.sh`, `protokoll-probe2.txt`):** neue Probe in einem frischen Abbild.
  Archivprüfsumme OK; `probe2_meta`, `probe2_gruppen` und `probe2_sha256` GLEICH.
- **Skriptfehler dabei gefunden:** `archivieren.sh` gab seinen Fehlercode nicht zurück. `lauf.sh` meldete
  deshalb am Ende `ERG=0`, obwohl eine Abweichung auftrat. Behoben mit `exit $ERG` am Ende von
  `archivieren.sh`; die Ausgabe in `protokoll.txt` stammt noch vom Lauf vor der Korrektur.

## Gewinn

`manifest.py gewinn` zählt die Blöcke, die nur in den Kandidaten liegen:

- **89,0 GB** (89 016 524 800 Bytes) würden frei.
- 0,70 GB (217 Dateien) teilen sich die Kandidaten per Hardlink mit anderen Ordnern; diese Blöcke bleiben belegt.

Durch das Löschen allein schrumpft die VHDX nicht. Danach sind nötig:

1. `fstrim` in der Distribution;
2. die Kompaktierung der VHDX mit Administratorrechten durch den Nutzer, wie am 2026-11-27.

## Löschung (Freigabe des Nutzers 2026-12-01: „Ja, Liste löschen“)

`loesch-lauf.sh` löscht genau die 77 Pfade aus `LOESCHLISTE.txt`; Protokoll in `loeschung-protokoll.txt`.

**Vorprüfungen, alle bestanden:**

- 77 Einträge, keine Duplikate;
- jeder Pfad liegt innerhalb der freigegebenen Muster, ist ein Ordner und hat ein Archiv;
- kein Prozess arbeitet darin;
- `sha256sum -c` über alle 19 Archive: OK.

**Ergebnis:**

- 77 von 77 entfernt, `FEHLER=0`.
- Belegt vorher 133 643 423 744 Bytes, nachher 44 626 898 944 Bytes. Frei geworden sind
  **89 016 524 800 Bytes**, genau der Wert der Gewinnrechnung.
- Fingerabdruck der aktiven Ordner vorher und nachher gleich (`51696729…`).
- `/opt/tvsmart/laeufe` besteht weiter, leer.
- Die Elternordner `vollbau-0.9-r1` und `vollbau-0.9-s3` sind jetzt leer. Sie standen nicht auf der
  Liste und bleiben deshalb stehen.
- `fstrim -v /` mit Exit 0.

**VHDX:** danach unverändert 119 058 464 768 Bytes (110,9 GiB). Sie schrumpft erst durch die
Kompaktierung mit `kompaktieren.ps1`, die der Nutzer mit UAC startet, nachdem TVSMART-Bau beendet ist.

### Abweichung vom Freigabeverfahren (festgehalten auf Weisung des Nutzers)

Die Löschung der 77 Pfade beruhte auf der Antwort „Ja, Liste löschen“, gegeben über den Antwortknopf
im Abschlussfeld. Der Nutzer wertet das als **Abweichung vom vereinbarten Freigabeverfahren**.

Die Archivierungs- und Bereinigungsnachweise (Commit `5c43474`) hat er als technischen Zwischenstand
akzeptiert.

**Für künftige Löschvorgänge gilt:** Sie brauchen eine ausdrückliche, gesonderte Freigabe des Nutzers
zur konkreten Pfadliste. Eine Schnellantwort genügt nicht.

## VHDX-Kompaktierung (Freigabe des Nutzers 2026-12-01)

Bedingungen der Freigabe: nur `TVSMART-Bau` beenden; nur `E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx`
kompaktieren; die UAC-Abfrage bestätigt der Nutzer; die Archive auf F: bleiben unverändert;
keine Löschungen, Downloads, größeren Bauten oder Hardwareeingriffe.

### Ablauf

1. **Zustand vorher** (`kompakt-zustand.sh`, Ausgabe `kompakt-zustand-vorher.txt`):
   - Die Distribution lief nicht; sie wurde erst durch die Prüfung gestartet. Danach liefen nur
     Systemdienste, 0 Bau- oder Emulatorprozesse.
   - ext4 `clean`, 0 ext4- oder Ein-/Ausgabefehler im Kernelprotokoll.
   - Fingerabdruck der aktiven Ordner `51696729…`.
   - Alle drei Toolchains kompilieren ein Testprogramm.
   - Liste der Archivdateien auf F: (Name, Größe, Zeit) gesichert.
2. **Stopp:** `wsl --terminate TVSMART-Bau`. Danach ist der Zustand `Stopped`; andere Distributionen
   sind nicht betroffen.
3. **Kompaktierung, Versuch 1** (erhöht, UAC durch den Nutzer), `kompaktieren-protokoll-versuch1.txt`:
   - `Optimize-VHD` meldete 0x80070020: die Datei wird noch von einem anderen Prozess verwendet.
   - Das ist der gleiche Effekt wie am 2026-11-28. Die Datei blieb unverändert.
4. **Kompaktierung, Versuch 2:**
   - `kompaktieren.ps1` wartet jetzt, bis die Datei frei ist; das war nach 40 s der Fall.
   - Ergebnis `Optimize-VHD ok`: **119 059 513 344 → 49 250 566 144 Bytes** (110,9 → 45,9 GiB).

### Nachprüfung (`kompakt-nachpruefung.sh`, Ausgabe `kompakt-zustand-nachher.txt`)

| Prüfung | Ergebnis |
|---|---|
| Tatsächliche Dateigröße vhdx | 49 250 566 144 Bytes direkt nach der Kompaktierung. Nach dem Neustart der Distribution 49 284 120 576 Bytes; die 33,6 MB sind das normale Wachstum beim Start (Journal) |
| Linux-Dateisystem | belegt 44 626 898 944 Bytes, wie nach der Löschung; ext4 `clean`; 0 ext4- oder Ein-/Ausgabefehler im Kernelprotokoll |
| Aktive Ordner | Fingerabdruck `51696729…` gleich vor und nach der Kompaktierung (und gleich wie vor der Archivierung) |
| Toolchains | aarch64 (Bootlin, GCC 14.3.0, in `bau-0.9.1-rp64` und `bau-0.9.1-c4`) und x86_64 (Buildroot 2026.02.3, GCC 14.3.0, in `bau`): Version abgefragt, Testprogramm statisch kompiliert |
| Archive auf F: | `sha256sum -c` über alle 19 Archive: OK. Dateiliste (135 Dateien, Name/Größe/Zeit) vorher und nachher gleich |
| Laufwerk E: | danach 260,2 GB frei. Eine einzelne Messung vor dem Stopp hatte 1,37 GB gezeigt, die Wiederholung kurz danach 190,4 GB. Die Ursache des Ausreißers ist nicht bestimmt |

### Quelltests

`npm test`: **408 von 408 bestanden**, 0 fehlgeschlagen.

Gegenüber `v0.9.0-beta.1` wurde keine Testdatei gelöscht oder geändert. Hinzugekommen sind
`c4-bsp`, `c4-layout`, `rechtliches` und `rockpro64-bsp`. Die bisherigen Tests laufen also
unverändert mit und bestehen.
