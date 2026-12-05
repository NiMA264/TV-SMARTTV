# R1-S3-1: Bereinigung, Kompaktierung und Vorbereitung Phase C (2026-11-29)

Freigaben vom 2026-11-29:
- „Ja, vier löschen“
- „Archivierung abgenommen“: Entfernen der vier Pfade, Kompaktierung mit UAC, Phase C bedingt
- Ergänzung zu Phase C: Speicher, Medienabhängigkeit, vollständiger Vergleich

## 1. Löschung der vier archivierten Ordner

Protokoll: `loeschung-protokoll.txt`, Kopie von `F:\Projekte\TV-SMARTTV-archiv\vollbau-0.9-s3\loeschung-protokoll.txt`. Skripte: `loesch-s3-r1.sh` und `in-benutzung-s3.sh`.

| Schritt | Ergebnis |
|---|---|
| Benutzung vor dem ersten `rm` (`in-benutzung-s3.txt`) | Kein Prozess hat cwd, root, exe oder eine offene Datei in den vier Ordnern. Keine Mounts darunter, kein make- oder Bauprozess. |
| Pfade | fest eingetragen, identisch mit der Freigabeliste |
| Archivprüfung `sha256sum -c`, alle vier | OK |
| `rm -rf --one-file-system`, einzeln | `/opt/tvsmart/vollbau-0.9-s3/s3-x86-a`, `s3-x86-b`, `s3-arm-a3`, `s3-arm-b3`, jeweils Exit 0, danach nicht mehr vorhanden |
| Verbleibend unter `vollbau-0.9-s3` | `s3-x86-a4`, `s3-x86-b4` |
| Fingerabdrücke vorher = nachher | alt `f35f9778…`, neu `e50facc0…`, dl `2156b7c4…`, Gegenstücke (1.318 Pfade, 217 Inoden) `4bec8a1c…` |
| `fstrim` | Exit 0 |
| Archive auf F: | unverändert |

**Tatsächlich freigegeben im Linux-Dateisystem:** belegt vorher 116.262.793.216 B, nachher 78.882.848.768 B, also **37.379.944.448 B (37,38 GB)**. Geschätzt waren etwa 37,4 GB.

## 2. Eigene Abweichung: `make -n` hat erzeugte Dateien neu geschrieben

Die Phase-A-Funktionsprobe (`as3-umgebung.sh nachher`, 14:09–14:10Z) führte `make -n` in `bau`, `bau-0.9-aarch64` und `s3-x86-a4` aus. Den Fingerabdruck hatte das Skript **vor** dieser Probe genommen (14:01Z). Buildroot erzeugt bei jedem `make`-Aufruf `.br2-external.mk` und `.br2-external.in.*` neu. Belege: `aenderung-seit-1400.txt` und `br2ext-vergleich.txt`.

**Betroffen:** 27 Dateien, je 9 in den drei Ordnern. Neu sind mtime und Inode, der Fingerabdruck wechselte von `babf914f…` auf `f35f9778…` (alt) und von `a63684ff…` auf `e50facc0…` (neu).

**Inhalt:**
- `s3-x86-a4`: alle 9 Dateien sind inhaltsgleich mit dem unberührten `s3-x86-b4`, mit angeglichenem Ordnernamen.
- `bau` und `bau-0.9-aarch64`: Die Zeile `BR2_EXTERNAL_TVSMART_VERSION` lautet jetzt `-g6612b5d`, den Git-Stand zum Zeitpunkt des Aufrufs. Der vorherige Wert ist nicht mehr feststellbar.
- Die Datei ist eine reine Beschreibung, die Buildroot bei jedem `make` neu schreibt. Abbilder, Zielsysteme und Bauausgaben sind nicht betroffen, sonst hat sich seit 14:00Z nichts geändert.

**Korrektur:** Die Aussage „aktive Ordner unverändert“ in `speicher/archiv-vollbau-0.9-s3/ERGEBNIS.md` Abschnitt 6 gilt nur bis 14:01Z. Die Funktionsprobe selbst war nicht ganz lesend. Künftig prüfe ich die Toolchains ohne `make`, so wie in Abschnitt 3.

## 3. Kompaktierung und Nachprüfung

- Beendet wurde nur `TVSMART-Bau` mit `wsl --terminate`; andere Distributionen sind nicht registriert. Danach habe ich gewartet, bis `vmmem` sich selbst beendet hatte (50 s), ohne den Prozess zu beenden.
- `kompaktieren-r1.ps1` lief erhöht nach UAC-Bestätigung durch den Nutzer. Protokoll: `kompaktieren-r1-protokoll.txt`.

| Größe | vorher | nachher |
|---|---|---|
| vhdx unter Windows (physisch) | 107.246.256.128 B | **71.861.010.432 B** (−35,39 GB) |
| ext4 belegt, in Linux | 78.882.848.768 B | 78.882.848.768 B |
| ext4 frei, in Linux (virtuelle Kapazität 1.081 GB) | 947.225.972.736 B | 947.225.972.736 B |

`optimize-vhd` meldete Erfolg im ersten Versuch.

Nachprüfung `nach-kompakt-r1.txt`, nur lesend und ohne `make`:
- `dmesg` zeigt 0 ext4-Fehler.
- Die Fingerabdrücke alt und neu sowie `dl` sind gleich den Werten nach der Löschung.
- Die Toolchains x86_64-linux-gcc und aarch64-linux-gcc 14.3.0 übersetzen beide ein Testprogramm.

**Regressionstests (`npm test`):**
- Erster Lauf: **386/387**, fehlgeschlagen ist `test/erkennung.test.js:74` („Beschreibung: echte HTTP-Abfrage …“). `holeBeschreibung` lieferte `null`, die Testdauer betrug 4.070 ms.
- Die Funktion bricht eine lokale HTTP-Abfrage nach festen 1.500 ms ab (`src/erkennung/ssdp.js:64`).
- Einzeln lief die Datei dreimal mit 10/10 durch, ein erneuter Gesamtlauf mit **387/387**.
- **Bewertung:** Der Fehler hängt von der Last ab. Wahrscheinlich ist es derselbe ungeklärte 383/384-Fall vom 2026-11-28. Er bleibt als offener Mangel erhalten, die Zeitgrenze habe ich **nicht** verändert.
- Mit der Kompaktierung hat er nichts zu tun, der Test läuft rein in Node unter Windows.

## 4. Export von `459ef7c` (`export-459ef7c.txt`)

| Punkt | Wert |
|---|---|
| Ziel | `git archive 459ef7c` nach `/opt/tvsmart/quelle-0.9.0-459ef7c` |
| tar SHA-256 | `ede3c0deb4ae3f5675f1b104c92fad635cfb3ff254550dc59979497c0001035b` |
| Umfang | 4.120 Dateien, 410.032 KiB |
| Korrektur enthalten | aserver-Entfernung in beiden `post-build.sh`, topology in beiden defconfigs abgeschaltet, Skriptrechte 775 |
| Abstand zu HEAD | `os/`, `werkzeuge/` und `src/` zwischen `459ef7c` und HEAD unverändert |

## 5. Speicherprüfung vor Phase C: Spitzenbedarf über dem Wächter, **Start angehalten**

**Grenze:** `os/bauhost/speicherrahmen.conf` setzt den Rahmen auf 115 GB mit 2 GB Reserve. Ein Bau bricht ab, sobald die vhdx 113 GB übersteigt. Gemessener Startwert nach dem Export: **72.233.254.912 B (72,23 GB)**.

**Gemessener vhdx-Zuwachs bisheriger Vollbauten** aus `*-speicher.json`:
- Die vhdx wächst monoton, die Spitze ist gleich dem Endwert.
- Temporäre Dateien sind darin also enthalten.

| Art | Zuwachs je Bau | Maximum |
|---|---|---|
| x86_64 (x86-a/b, s3-x86-a/b, s3-x86-a4/b4) | 11,24 bis 12,21 GB | **12,21 GB** |
| aarch64 (arm-a/b, s3-arm-a2/a3/b2/b3) | 6,17 bis 6,51 GB | **6,51 GB** |
| zwischen Bauten (Vergleich, Start) | 0,18 bis 0,45 GB | 0,45 GB |

**Rechnung (konservativ):**

| Posten | GB |
|---|---|
| Startwert | 72,23 |
| 2 × x86_64 (Maximum) | 24,42 |
| 2 × aarch64 (Maximum) | 13,02 |
| 4 × Vergleich/Zwischenschritte (aufgerundet 0,5) | 2,00 |
| Medien- und Audioabnahme im Emulator (geschätzt) | 1,00 |
| **Summe ohne Sicherheitszuschlag** | **112,67** |
| Sicherheitszuschlag 10 % auf die vier Bauten | 3,74 |
| **Spitzenbedarf mit Zuschlag** | **116,41** |

**Ergebnis:**
- Ohne Zuschlag bleiben nur 0,33 GB Abstand zur Wächtergrenze von 113 GB.
- Mit Zuschlag liegt der Bedarf **über** der Grenze. Das ist die Bedingung „Andernfalls vor dem Start anhalten“.
- **Phase C ist nicht gestartet.** Kein Bauordner unter `/opt/tvsmart/vollbau-0.9-r1` ist angelegt.

**Vorbereitet, aber nicht ausgeführt:**
- `vollbau-r1.ps1` mit diesen Bauordnern:
  - `/opt/tvsmart/vollbau-0.9-r1/r1-x86-a` (36 Zeichen) und `/opt/tvsmart/vollbau-0.9-r1/r1-x86-bbbbb` (40)
  - `/opt/tvsmart/vollbau-0.9-r1/r1-arm-a` (36) und `/opt/tvsmart/vollbau-0.9-r1/r1-arm-bbbbb` (40)
- **Medienabhängigkeit:** `r1-arm-a` nimmt die Medien aus `r1-x86-a`, `r1-arm-bbbbb` die aus `r1-x86-bbbbb`. Vor den ARM-Bauten prüft `r1-medien.sh` beide Sätze je Datei per SHA-256. Bei einer Abweichung bricht es ohne ARM-Bau ab.
- **Vergleich:** `vergleiche.sh` (Abbilder, Partitionen, Bootdateien, Zielsystem mit Inhalt und Metadaten, Lizenzmanifeste) plus `r1-zusatz.sh`, das den gesamten `legal-info`-Baum vergleicht. Vorprobe an `s3-x86-a4`/`b4`: 430 Dateien, gleich.

## 6. Löschung von `s3-x86-b4`, zweite Kompaktierung, Start von Phase C (2026-11-29)

**Freigabe:** „Ja, löschen und kompaktieren“, auf Grundlage der Freigabeliste in `speicher/archiv-s3-x86-b4/ERGEBNIS.md`.

**Löschung** (`loesch-b4.sh`, `loeschung-b4-protokoll.txt`):

| Schritt | Ergebnis |
|---|---|
| Pfad | gleich `/opt/tvsmart/vollbau-0.9-s3/s3-x86-b4` |
| Benutzung / Mounts | 0 / 0 |
| Archivprüfung `sha256sum -c` | OK |
| `rm` | Exit 0, Ordner nicht mehr vorhanden, verbleibend nur `s3-x86-a4` |
| Fingerabdrücke vorher = nachher | alt `f35f9778…`, neu `6def0c5f…`, `dl` `2156b7c4…`, Gegenstücke (998 Pfade, 208 Inoden) `09040537…` |
| fstrim | Exit 0 |

**Freigegeben im Linux-Dateisystem:** 79.302.721.536 B auf 67.118.452.736 B, also **12.184.268.800 B (12,18 GB)**, wie erwartet.

**Kompaktierung** (`kompaktieren-b4.ps1`, `kompaktieren-b4-protokoll.txt`):
- Beendet wurde nur `TVSMART-Bau`. `vmmem` hat sich nach 65 s selbst beendet.
- Bestätigung per UAC, Versuch 1 erfolgreich.

| Größe | vorher | nachher |
|---|---|---|
| vhdx unter Windows (physisch) | 72.207.040.512 B | **60.092.841.984 B** (−12,11 GB) |
| ext4 belegt, in Linux | 67.118.452.736 B | 67.118.452.736 B |
| ext4 frei, in Linux | 958.990.368.768 B | 958.990.368.768 B |

**Nachprüfung** (`nach-kompakt-b4.txt`, nur lesend):
- 0 ext4-Fehler.
- Fingerabdrücke und `dl` gleich.
- Beide Toolchains übersetzen ein Testprogramm.
- `npm test` ergab **386/387**: zweiter Fehllauf von Test 74 direkt nach der Kompaktierung, siehe `TEST-TIMEOUT-ERKENNUNG.md`. Der Lauf ist in `npm-test-3-nach-kompakt-b4.txt` erhalten.

**Speicherprüfung vor dem Start:**

| Posten | GB |
|---|---|
| vhdx | 60,10 |
| 4 Vollbauten (Maximum) | 37,44 |
| Zwischenschritte | 2,00 |
| Abnahmen | 2,00 |
| Zuschlag 10 % | 3,74 |
| **Spitzenbedarf** | **105,28** |

- Der Bedarf liegt **unter dem Wächter von 113 GB**, mit 7,7 GB Abstand.
- Auf E: sind 228 GB frei, die Mindestgrenze liegt bei 50 GB.
- **Phase C gestartet** am 2026-11-29 um 19:21 mit `vollbau-r1.ps1` aus dem Export `/opt/tvsmart/quelle-0.9.0-459ef7c`.
- Der Elternordner `/opt/tvsmart/vollbau-0.9-r1` ist neu und leer.
## 7. Phase C: Ergebnis (2026-11-29, 19:21–22:20)

**Ablauf:** `vollbau-r1.ps1` lief vollständig mit Exitcode 0. Protokoll: `vollbau-0.9-r1-konsole.txt`.
- Quelle für alle vier Bauten: der Export `/opt/tvsmart/quelle-0.9.0-459ef7c`.
- Jeder Bau lief in einem frischen, leeren Ordner, ohne inkrementelle Wiederverwendung.
- Pfadlängen 36 (`…/r1-x86-a`, `…/r1-arm-a`) und 40 (`…/r1-x86-bbbbb`, `…/r1-arm-bbbbb`).

| Bau | Dauer | vhdx vorher → Spitze | Bauordner |
|---|---|---|---|
| r1-x86-a | 51 min | 60,10 → 71,21 GB | 11.894.216 KiB |
| r1-x86-bbbbb | 53 min | 71,21 → 83,15 GB | 11.896.092 KiB |
| r1-arm-a | 35 min | 83,15 → 89,22 GB | 6.350.896 KiB |
| r1-arm-bbbbb | 35 min | 89,22 → **95,43 GB** | 6.351.792 KiB |

- **Speicher:** Die Spitze lag bei 95,43 GB, also unter dem Wächter von 113 GB und unter dem Rahmen von 115 GB.
- **Die konservative Vorabrechnung** mit 105,28 GB lag 9,85 GB darüber.

**Medienabhängigkeit:**
- `r1-arm-a` nutzt die Medien aus `r1-x86-a`, `r1-arm-bbbbb` die aus `r1-x86-bbbbb`.
- Vor den ARM-Bauten wurden die Medien beider x86-Bauten per SHA-256 verglichen: 8 von 8 Dateien sind bytegleich, Ergebnis `MEDIEN GLEICH` (`vollbau-0.9-r1-medien.txt`).

**Vergleich x86_64** (`vergleich-0.9-r1-r1-x86-a-r1-x86-bbbbb.txt`): **VOLLSTÄNDIG GLEICH**

| Bereich | Ergebnis |
|---|---|
| `images/` | 8 von 8 Dateien gleich |
| Partitionen von `disk.img` (p1–p4) und Startdateien | 8 von 8 Einträgen gleich |
| Inhalt des Zielsystems | 176 von 176 Dateien gleich |
| Metadaten des Zielsystems | 553 von 553 Einträgen gleich |
| Lizenzmanifeste `manifest.csv` und `host-manifest.csv` | gleich |
| ganzer `legal-info`-Baum | 430 von 430 Dateien gleich |

Wichtige Prüfsummen:
- `disk.img`: `5ce0f80a593f29c4ff3e624940153ffec09c7470eaaa471c2100d93599faa342`
- `bzImage`: `0dea71c37b0ab5ae4d1d22bc897d57cfc4cb2e1375206387a21940c953320086`
- `rootfs.ext2`: `0cca0c02512aed2cce9b03b717ddefe762be8b7d6c4e12782a123b2be1e93efe`

**Vergleich aarch64** (`vergleich-0.9-r1-r1-arm-a-r1-arm-bbbbb.txt`): **VOLLSTÄNDIG GLEICH**

| Bereich | Ergebnis |
|---|---|
| `images/` | 16 von 16 Dateien gleich |
| Partitionen von `disk.img` (p1, p2, p3, p5, p6 und EBRs), Partitionen von `installation.img`, Startdateien | 16 von 16 Einträgen gleich |
| Inhalt des Zielsystems | 177 von 177 Dateien gleich |
| Metadaten des Zielsystems | 555 von 555 Einträgen gleich |
| Lizenzmanifeste | gleich |
| ganzer `legal-info`-Baum | 212 von 212 Dateien gleich |

Wichtige Prüfsummen:
- `installation.img`: `f3126d7341600aaa0857f5f27411564180a9430171f5009add3b410c87324a1c`
- `disk.img`: `9e431afd5aedf5cf77b947989fc80db70c827cf8c98ac29d1b4f6f639b6a29d2`
- `wiederherstellung.img`: `f00824b7c1cbca9c71bb2b54b1104efa77dd0d3bfa971a44a47da0bcc2be23db`
- `tvs.itb`: `756da47dc1eab74378c7e1b62fb2a563e4184df9b7fac913ae2ab6205d295e7e`
- `u-boot.bin`: `ee60e6b61b99c70272453d54e5f07d310696f70e2e58a7b927e43dadfa2310f2`

**R1-S3-1 in den neuen Bauten** (`r1-nachpruefung.sh`): Alle vier Zielsysteme enthalten weder `aserver` noch `libatopology`. In `usr/lib/*.so*` und `usr/bin/*` gibt es 0 Dateien mit einer Folge `X{32,}`.

**Speicher nach Phase C:**
- vhdx unter Windows (physisch): **95.431.950.336 B**.
- ext4 in Linux: 104.545.923.072 B belegt, 921.562.898.432 B frei.

**Bewertung:**
- Der Reproduzierbarkeitsnachweis R1 für `459ef7c` ist **bestanden**: Auf beiden Architekturen ergeben unterschiedliche Pfadlängen identische Ergebnisse.
- Die Aussage gilt nur für die oben aufgeführten, tatsächlich verglichenen Artefakte.

**Noch nicht erledigt:**
- Die Funktionsprüfung der neuen Abbilder: echte Video- und Audiodekodierung, AAC am emulierten Audioausgang, Fernbedienung und UI, ARM-Installation und Wiederherstellung im Emulator.
- Ohne diese Prüfung gelten die Abbilder nicht als freigegeben.