# R1 für den S3-Stand von 0.9.0 (Quelle `d932f58`), Lauf 1 vom 2026-11-28

**Ergebnis: R1 NICHT bestanden.**
- **x86_64:** VOLLSTÄNDIG GLEICH.
- **aarch64:** Schon der erste saubere Bau aus der eingecheckten Quelle schlägt fehl. Ein Vergleich war deshalb nicht möglich.

## Verfahren

| Punkt | Umsetzung |
|---|---|
| Quelle | `git archive d932f58`, entpackt nach `/opt/tvsmart/quelle-0.9.0-d932f58` (ext4 in der WSL) |
| Bauordner | je Bau ein eigener, leerer Ordner unter `/opt/tvsmart/vollbau-0.9-s3/` |
| Werkzeug | `werkzeuge/bau.mjs --pruefbau` mit Speicherwächter |
| Skript | `vollbau-s3.ps1` |
| Protokoll | `konsole-lauf1.txt` |

Die Vollprotokolle liegen in `E:\DevTools\tvsmart-arbeit\vollbau-0.9-s3-protokolle\`, die Prüfsummen hier in `s3-x86-*.sha256`.

Die Quellensperre meldet vor dem Bau fünf Archive als „NEU“ in `/opt/tvsmart/dl`: pcre2, pyelftools, pylibfdt, setuptools-scm und swig. Sie stammen aus dem S4-Prototyp und werden vom Produktbau nicht verwendet. Das ist nur ein Hinweis, kein Fehler.

| Bau | Beginn | Ende | Exitcode | vhdx nachher |
|---|---|---|---|---|
| s3-x86-a | 10:14:52 | 11:21:06 | 0 | 57,42 GB |
| s3-x86-b | 11:21:06 | 12:11:07 | 0 | 69,46 GB |
| s3-arm-a | 12:11:07 | 12:43:14 | **1** | 75,37 GB |
| s3-arm-b | nicht gestartet, weil das Skript beim ersten Fehler anhält | | | |

## x86_64: s3-x86-a gegen s3-x86-b

Der Vergleich wurde nach dem Abbruch von Hand mit `vergleiche.sh` nachgeholt. Ausgabe: `vergleich-s3-x86-a-s3-x86-b.txt`.

| Prüfung | Ergebnis |
|---|---|
| Abbilder | 8 Dateien GLEICH: boot.img, bzImage, daten.ext4, disk.img, grub-eltorito.img, grub.img, rootfs.ext2, steuerung.ext4 |
| Partitionstabelle disk.img (p1–p4), Startdateien | 8 Einträge GLEICH |
| Zielsystem Inhalt | 178 Dateien GLEICH |
| Zielsystem Metadaten | 557 Einträge GLEICH |
| Lizenzmanifeste | manifest.csv und host-manifest.csv GLEICH |
| **Gesamt** | **VOLLSTÄNDIG GLEICH** (disk.img `84a8fdcf…ca90185`) |

## aarch64: Bau s3-arm-a fehlgeschlagen

Das Ende des Protokolls steht in `s3-arm-a-fehler-ende.txt`:

```
>>>   Executing post-image script .../tvsmart-qemu-aarch64/nach-genimage.sh
/bin/bash: line 1: .../nach-genimage.sh: Permission denied
make[1]: *** [Makefile:848: target-post-image] Error 126
```

**Ursache: ein Quellfehler in `d932f58`, kein Fehler des Bauhosts.**
- `os/br2-external/board/tvsmart-qemu-aarch64/nach-genimage.sh` steht in Git mit dem Modus **100644**, also ohne Ausführrecht.
- Buildroot ruft das Skript über `BR2_ROOTFS_POST_IMAGE_SCRIPT` direkt auf, nicht über `sh`.

**Warum der Fehler bisher nicht aufgefallen ist:** Der aktive S3-Bau `/opt/tvsmart/bau-0.9-aarch64` arbeitet mit `BR2_EXTERNAL=/mnt/f/...`. Auf diesem drvfs-Laufwerk gelten alle Dateien als ausführbar. Erst der saubere Bau aus dem Git-Export zeigt den Fehler. Genau dafür gibt es R1.

**Andere Skripte:** Die übrigen direkt aufgerufenen Skripte haben den Modus 100755: post-build.sh und post-image.sh, für aarch64 und für x86. `slot-bauen.sh` und `verity.py` stehen zwar auf 100644, werden aber ausdrücklich über `sh` bzw. `python3 -I` aufgerufen und sind deshalb nicht betroffen.

**Bewertung:** Der S3-Stand `d932f58` ist für aarch64 aus der eingecheckten Quelle nicht baubar. R1 gilt daher für `d932f58` als nicht bestanden, auch wenn der Fehler nichts mit Reproduzierbarkeit im engeren Sinn zu tun hat.

## Zustand nach Lauf 1

Nichts wurde gelöscht. Der fehlgeschlagene Ordner `s3-arm-a` bleibt erhalten. Die vhdx misst 75,37 GB, der Wächter liegt bei 113 GB.

# Lauf 2 (nur aarch64), Quelle `9c8aa56`, 2026-11-28

**Ergebnis: ABWEICHUNGEN, also nicht bytegleich.**
- Alle Abbilder sind bytegleich, darunter `installation.img`, `disk.img`, `tvs.itb` und `wiederherstellung.img`.
- Ebenfalls gleich sind die Partitionstabellen, die EBRs, das Zielsystem und die Lizenzmanifeste.
- Verschieden ist genau eine Datei, der Baubericht `installation.werte`. Er enthält den absoluten Ausgabepfad des Bauordners.
- Diese Abweichung wird nicht ausgenommen. R1 gilt damit auch für aarch64 als **nicht bestanden**.

## Verfahren

| Punkt | Umsetzung |
|---|---|
| Quelle | Commit `9c8aa56`. Er unterscheidet sich von `d932f58` unter `os/br2-external` und `os/bauhost` nur durch den Modus 100755 von `nach-genimage.sh`; dazu kommen der neue Quelltest `test/os-skriptrechte.test.js` und der S4-Prototyp, der nicht gebaut wird. |
| Export | `git archive`, entpackt nach `/opt/tvsmart/quelle-0.9.0-9c8aa56` |
| Bauordner | `s3-arm-a2` und `s3-arm-b2`, neu und leer |
| Medien | wie in Lauf 1 aus `s3-x86-a` bzw. `s3-x86-b` |
| Skript | `vollbau-s3-lauf2.ps1` |
| Protokoll | `konsole-lauf2.txt` |

Die Quellensperre meldet wieder dieselben fünf „NEU“-Einträge aus dem S4-Prototyp.

| Bau | Beginn | Ende | Exitcode | vhdx nachher |
|---|---|---|---|---|
| s3-arm-a2 | 20:11:02 | 20:41:07 | 0 | 82,22 GB |
| s3-arm-b2 | 20:41:07 | 21:10:12 | 0 | 88,49 GB |

## Vergleich s3-arm-a2 gegen s3-arm-b2

Ausgabe: `vergleich-s3-arm-a2-s3-arm-b2.txt`, Unterschied: `diff-installation-werte.txt`.

| Prüfung | Ergebnis |
|---|---|
| Abbilder (16 Dateien) | 15 gleich, **1 verschieden: `installation.werte`** |
| darunter gleich | disk.img `8eecbf37…`, installation.img `66d5253d…`, tvs.itb (signiertes FIT) `6753bd8f…`, wiederherstellung.img `f00824b7…`, system.img, u-boot.bin, Image, linux.dtb, sicher.img, steuerung.roh, tvs-start-schluessel.dtb, rootfs.ext2, daten.ext4, system.werte, wiederherstellung.werte |

Korrektur vom 2026-11-28 nach Lauf 3: Hier stand zuerst „17 Dateien, 16 gleich“. Der Vergleich listet aber 16 Dateien; die zusätzlich gezählte Zeile war die `diff`-Ausgabe.
| Partitionen disk.img | gleich: p1–p3, logische p5/p6 und beide EBRs |
| Partitionen installation.img | gleich: p1–p3 |
| Startdateien | gleich |
| Zielsystem | Inhalt 179 Dateien GLEICH, Metadaten 559 Einträge GLEICH |
| Lizenzmanifeste | manifest.csv und host-manifest.csv GLEICH |
| **Gesamt** | **ABWEICHUNGEN** |

**Ursache der Abweichung:**
- `os/bauhost/installation-medium.sh` schreibt in Zeile 83 den absoluten Pfad `$AUS` in seine Ausgabezeile.
- `nach-genimage.sh` leitet diese Zeile nach `images/installation.werte` um.
- Der Pfad lautet `/opt/tvsmart/vollbau-0.9-s3/s3-arm-a2/...` bzw. `.../s3-arm-b2/...`. Alle anderen Felder der Zeile sind gleich, auch die sha256 des Installationsmediums.

**Wirkung:**
- `installation.werte` ist ein Baubericht neben den Abbildern. Die Datei liegt in keinem Abbild und auf keinem Medium, und keine Quelle liest sie.
- Das Installationsmedium selbst ist bytegleich.
- Trotzdem ist die Datei ein Bauergebnis, das vom Bauordner abhängt. Deshalb ist sie hier als Abweichung erfasst und nicht ausgenommen.

**Umgesetzt in `fd806d0`:** `installation-medium.sh` gibt nur noch den Dateinamen aus (`basename "$AUS"`). Ein Quelltest prüft das.

Der einzige weitere Leser der Zeile ist `werkzeuge/os-abnahme-arm64.mjs`. Es schreibt sie nur als Notiz in seinen Bericht und wertet den Pfad nicht aus.

# Lauf 3 (nur aarch64), Quelle `fd806d0`, 2026-11-28

**Ergebnis: VOLLSTÄNDIG GLEICH.**

## Verfahren

| Punkt | Umsetzung |
|---|---|
| Quelle | Commit `fd806d0`. Gegenüber `9c8aa56` ändert sich unter `os/` nur `os/bauhost/installation-medium.sh`, genauer: die Ausgabezeile und ein Kommentar. |
| Export | `git archive`, entpackt nach `/opt/tvsmart/quelle-0.9.0-fd806d0` |
| Bauordner | `s3-arm-a3` und `s3-arm-b3`, neu und leer |
| Medien | wie zuvor aus `s3-x86-a` bzw. `s3-x86-b` |
| Skript | `vollbau-s3-lauf3.ps1` |
| Protokoll | `konsole-lauf3.txt` |

Die Vollprotokolle liegen in `E:\DevTools\tvsmart-arbeit\vollbau-0.9-s3-protokolle\`.

| Bau | Beginn | Ende | Exitcode | vhdx nachher |
|---|---|---|---|---|
| s3-arm-a3 | 21:35:34 | 22:05:43 | 0 | 95,18 GB |
| s3-arm-b3 | 22:05:43 | 22:37:44 | 0 | 101,46 GB |

## Vergleich s3-arm-a3 gegen s3-arm-b3

Ausgabe: `vergleich-s3-arm-a3-s3-arm-b3.txt`.

| Prüfung | Ergebnis |
|---|---|
| Abbilder | 16 Dateien GLEICH, darunter `installation.werte` mit `02c2061b…`. Die erste Zeile lautet jetzt `installation installation.img …`. |
| Installationsabbild | installation.img `66d5253d…` |
| Gesamtabbild | disk.img `8eecbf37…` |
| Signiertes FIT | tvs.itb `6753bd8f…` |
| Wiederherstellung | wiederherstellung.img `f00824b7…` |
| Rootfs | rootfs.ext2 `3425620b…`, system.img `433f13fd…` |
| Partitionen und Startdateien | 16 Einträge GLEICH: disk.img p1–p3, logische p5/p6, beide EBRs, installation.img p1–p3, u-boot.bin, Schlüssel-dtb, steuerung.roh, Image |
| Zielsystem | Inhalt 179 Dateien GLEICH, Metadaten 559 Einträge GLEICH |
| Lizenzmanifeste | manifest.csv und host-manifest.csv GLEICH |
| **Gesamt** | **VOLLSTÄNDIG GLEICH** |

**Abgleich mit Lauf 2:** Alle 15 Abbilder außer `installation.werte` haben in Lauf 3 dieselben SHA-256-Werte wie in Lauf 2. Damit erzeugen vier saubere ARM-Bauten aus zwei Quellständen dieselben Abbilder.

## Gesamtbewertung R1 S3

| Architektur | Quelle | Ergebnis |
|---|---|---|
| x86_64 | `d932f58` | VOLLSTÄNDIG GLEICH (Lauf 1) |
| aarch64 | `d932f58` | Bau nicht möglich: Ausführrecht fehlt (Lauf 1), behoben in `9c8aa56` |
| aarch64 | `9c8aa56` | ABWEICHUNGEN: Pfad im Baubericht `installation.werte` (Lauf 2), behoben in `fd806d0` |
| aarch64 | `fd806d0` | **VOLLSTÄNDIG GLEICH** (Lauf 3) |

**Bewertung:** Für den korrigierten S3-Stand ist R1 je Architektur bestanden, aber mit einer Einschränkung: Die x86-Bauten stammen aus `d932f58`, nicht aus `fd806d0`.

Zwischen den beiden Ständen ändern sich unter `os/` drei Dinge:
- das Ausführrecht von `nach-genimage.sh`,
- die Ausgabezeile von `installation-medium.sh`,
- der S4-Prototyp.

Die beiden ersten Dateien ruft nur die aarch64-defconfig auf. Den Prototyp baut kein Produktbau. Ein Einfluss auf x86 ist deshalb nicht zu erwarten, **nachgewiesen ist er aber nicht**.

Einen vollständigen R1-Nachweis aus *einer* Quelle für beide Architekturen gibt es erst mit zwei x86-Vollbauten aus `fd806d0`. Dafür sind etwa 25 GB nötig. Bei 101,49 GB vhdx und dem Wächter bei 113 GB braucht das vorher Platz, also eine Freigabe zum Entfernen abgeschlossener `s3-*`-Ordner.

Die Abweichungen aus Lauf 1 und 2 sind nicht ausgenommen worden. Sie sind behoben und durch neue Vollbauten bestätigt.

## Zustand nach Lauf 3 (Stand vor Phase 2)

| Punkt | Stand |
|---|---|
| vhdx | 101,49 GB, Wächter 113 GB |
| Bauordner unter `/opt/tvsmart/vollbau-0.9-s3/` | `s3-x86-a`, `s3-x86-b`, `s3-arm-a` (fehlgeschlagen), `s3-arm-a2`, `s3-arm-b2`, `s3-arm-a3`, `s3-arm-b3` |
| Exporte | `quelle-0.9.0-d932f58`, `quelle-0.9.0-9c8aa56`, `quelle-0.9.0-fd806d0` |

Nichts wurde gelöscht.

# Lauf 4 (nur x86_64), Quelle `fd806d0`, 2026-11-29

Freigabe: „Ja, Phase 2 starten“ und die Anweisung „R1-Abschluss und gezielte Speicherfreigabe“, Phase 3. Davor wurde der Speicher frei gemacht, siehe `ENTFERNUNG-OHNE-ARCHIV.md`.

**Ergebnis: VOLLSTÄNDIG GLEICH.**

## Verfahren

| Punkt | Umsetzung |
|---|---|
| Quelle | Export von `fd806d0`, derselbe Stand wie Lauf 3 (aarch64) |
| Bauordner | `s3-x86-a4` und `s3-x86-b4`, neu und leer |
| Skript | `vollbau-s3-lauf4.ps1` |
| Protokoll | `konsole-lauf4.txt` |

Die Quellensperre meldet dieselben fünf „NEU“-Einträge aus dem S4-Prototyp.

| Bau | Beginn | Ende | Exitcode | vhdx nachher |
|---|---|---|---|---|
| s3-x86-a4 | 09:16:58 | 10:33:40 | 0 | 95,03 GB |
| s3-x86-b4 | 10:33:40 | 11:28:11 | 0 | 107,25 GB |

## Vergleich s3-x86-a4 gegen s3-x86-b4 (`vergleich-s3-x86-a4-s3-x86-b4.txt`)

| Prüfung | Ergebnis |
|---|---|
| Abbilder und Startdateien | 8 Dateien GLEICH: disk.img `879399fd…`, rootfs.ext2 `60ac7a50…`, bzImage `0dea71c3…`, boot.img, grub.img, grub-eltorito.img, steuerung.ext4, daten.ext4 |
| Partitionen und Startdateien | 8 Einträge GLEICH: p1–p4 von disk.img, boot.img, steuerung.ext4, bzImage, `/boot/bzImage` im Rootfs |
| Root-Dateisystem | Inhalt 178 Dateien GLEICH, Metadaten 557 Einträge GLEICH |
| Lizenzmanifeste | manifest.csv und host-manifest.csv GLEICH |
| Installations- und Wiederherstellungsartefakte | **Nicht anwendbar.** Für x86 gibt es in S3 kein `installation.img`, keine Wiederherstellungspartition, kein signiertes FIT und kein U-Boot; S3 gilt nur für ARM64. x86 startet über GRUB (S4 offen). |
| **Gesamt** | **VOLLSTÄNDIG GLEICH** |

## Neuer Befund: Abhängigkeit von der Länge des Bauordnerpfads (beide Architekturen)

Die x86-Abbilder aus `fd806d0` unterscheiden sich von denen aus `d932f58`: disk.img `879399fd…` gegenüber `84a8fdcf…`, rootfs.ext2 `60ac7a50…` gegenüber `b51cf48b…`. Eine Ursache in der Quelle hatte ich ausgeschlossen. Das war falsch, es gibt aber auch keine; die Ursache ist eine andere. Belege: `diff-x86-staende.txt`, `diff-x86-strings.txt`, `diff-x86-rpath.txt`.

**Befund:**
- Im Zielsystem unterscheiden sich nur zwei Dateien: `/usr/bin/aserver` und `/usr/lib/libatopology.so.2.0.0`, beide aus alsa-lib. Jeweils sind 3 Bytes verschieden, die Dateigröße ist gleich.
- In beiden Dateien steht eine Folge von `X`, also ein überschriebener Rest eines früheren Pfads. Einen RPATH oder RUNPATH haben die Dateien nicht mehr.
- Die Folge ist 69 Zeichen lang in `s3-x86-a` und `s3-x86-b`, 70 Zeichen in `s3-x86-a4` und `s3-x86-b4`. Der Pfad `/opt/tvsmart/vollbau-0.9-s3/s3-x86-a` hat 36 Zeichen, `.../s3-x86-a4` hat 37. **Die Länge der X-Folge folgt also der Länge des Bauordnerpfads.**
- Derselbe Rest steckt im aarch64-Zielsystem, in `s3-arm-a3` ebenfalls in diesen zwei Dateien. Sonst kommt er in keiner Zieldatei vor.

**Warum R1 das bisher nicht erkannt hat:** Alle R1-Paare hatten Bauordner mit gleich langen Namen: `x86-a`/`x86-b`, `s3-arm-a3`/`s3-arm-b3`, `s3-x86-a4`/`s3-x86-b4`. Eine Abhängigkeit von der Pfad*länge* bleibt dabei unsichtbar. Erst der Vergleich über zwei Läufe mit verschieden langen Namen zeigt sie.

**Bewertung:**
- Die Vergleiche der Läufe 3 und 4 sind korrekt und VOLLSTÄNDIG GLEICH.
- Unabhängig vom Bauordner ist das Ergebnis aber nicht. Ein Bau in einem Ordner mit anderer Namenslänge liefert ein anderes `rootfs.ext2` und `disk.img`, und auf ARM ein anderes `system.img`, FIT und Installationsmedium.
- Ich nehme das nicht aus. Es ist als offener Befund **R1-S3-1** festgehalten.

**Nicht umgesetzt, nächster Schritt:**
1. Herausfinden, welcher Schritt den RPATH von aserver und libatopology durch X ersetzt; wahrscheinlich die RPATH-Bereinigung beim Bau von alsa-lib.
2. Den Rest auf eine feste Länge bringen, ihn entfernen oder die beiden Dateien weglassen, falls sie für TV-SMARTTV nicht gebraucht werden.
3. `vergleiche.sh` bzw. das R1-Verfahren so ändern, dass die beiden Bauordner verschieden lange Namen haben, zum Beispiel `a` und `bb`.

# Phase 4: Abschließende Bewertung R1 (S3-Stand, Git `fd806d0`)

| Architektur | Paar | Ergebnis | Kennwerte |
|---|---|---|---|
| x86_64 | s3-x86-a4 / s3-x86-b4 | VOLLSTÄNDIG GLEICH | disk.img `879399fdfdb3fca350f99857260532e00417dadb43614a543ab877a5a6f8a1b5` |
| aarch64 | s3-arm-a3 / s3-arm-b3 | VOLLSTÄNDIG GLEICH | disk.img `8eecbf37753a8ca77345d1126d981882d0d84215406adbbbae650241cb81bdfc`, installation.img `66d5253de6fdda69de79e891092e8b9538fc045ea73716fc958d10642a36f43e`, tvs.itb `6753bd8f465ec624251501ab5bcf16379a3ce7f8cda7e120c6c0ab3748271524` |

Die vollständigen Prüfsummen stehen in `s3-x86-a4-*.sha256`, `s3-x86-b4-*.sha256`, `s3-arm-a3-*.sha256` und `s3-arm-b3-*.sha256`.

**Bewertung:**
- Das Kriterium von R1 ist für beide Architekturen aus **demselben** Git-Stand `fd806d0` erfüllt: zwei saubere Vollbauten je Architektur in getrennten Ordnern, verglichen mit `vergleiche.sh`, Ergebnis „vollständig gleich“.
- **Einschränkung:** Befund R1-S3-1 zeigt, dass das Ergebnis von der Länge des Bauordnerpfads abhängt. Bis R1-S3-1 behoben und mit verschieden langen Ordnernamen nachgeprüft ist, gilt die Reproduzierbarkeit nur für gleich lange Bauordnerpfade.
- Die Gesamtfreigabe liegt beim Nutzer.

## Tatsächliche Größen der installierbaren Abbilder (`groessen-r1.txt`)

| Abbild | Bytes | belegt (dünn) | xz -6 |
|---|---|---|---|
| x86 disk.img | 226.642.432 (216 MiB) | 50.856 KiB | 20.600.456 |
| x86 rootfs.ext2 (Slot) | 100.663.296 | 47.676 KiB | 20.462.300 |
| x86 bzImage | 6.616.064 | | 6.551.964 |
| x86 grub.img / grub-eltorito.img | 149.277 / 151.325 | | |
| ARM disk.img | 247.463.936 (236 MiB) | 125.204 KiB | 26.894.296 |
| ARM installation.img | 155.189.248 (148 MiB) | 150.532 KiB | 33.750.108 |
| ARM wiederherstellung.img | 25.165.824 (24 MiB) | | 6.874.292 |
| ARM system.img (Slot mit FIT und verity) | 100.663.296 | | 19.967.892 |
| ARM tvs.itb (FIT, gzip-Kernel) | 5.995.462 | | |
| ARM rootfs.ext2 | 83.886.080 | 41.308 KiB | 13.693.944 |
| ARM u-boot.bin | 1.448.256 | | 443.844 |

## Offene Abweichungen (erhalten, nicht ausgenommen)

1. **R1-S3-1:** Abhängigkeit von der Länge des Bauordnerpfads in alsa-lib (aserver, libatopology), auf beiden Architekturen; siehe oben.
2. **Lauf 1:** `d932f58` ist für aarch64 nicht baubar, behoben in `9c8aa56`. **Lauf 2:** Pfad in `installation.werte`, behoben in `fd806d0`. Beide bleiben dokumentiert.
3. **Entfernen ohne Archiv:** `s3-arm-a`, `s3-arm-a2` und `s3-arm-b2` wurden ohne Archiv entfernt (`ENTFERNUNG-OHNE-ARCHIV.md`). Das ist nicht umkehrbar.
4. **Quelltests:** Ein Gesamtlauf am 2026-11-28 endete mit 383/384, der fehlgeschlagene Test ist nicht erfasst. Die drei folgenden Läufe ergaben 384/384. Ungeklärt.
5. **S4-Prototyp:** `s4-proto-02` mit 13 PASS und 2 FAIL (P7, P11): Übergabe der ACPI-Tabellen an Linux, siehe `docs/S4-X86-HAERTUNG-0.9.md`.
6. **Quellensperre:** Fünf „NEU“-Archive in `dl` aus dem S4-Prototyp, nicht vom Produktbau verwendet.
7. **Mindest-RAM:** noch nicht gemessen (`docs/GROESSEN-0.9.md`).

## Nächster S4-Entwicklungsschritt

Hypothese 1 aus `docs/S4-X86-HAERTUNG-0.9.md`: **ein** isolierter Lauf des Prototyps mit `acpi.debug_level`, der prüft, wie `GENERATE_ACPI_TABLE` von U-Boot und die e820-Einträge zusammenpassen (Ursache von AE_NO_MEMORY). Es gibt keinen Umbau, und die GRUB-Abbilder werden nicht überschrieben.
- **Positiv:** Weg A weiter.
- **Negativ:** ein Lauf mit Hypothese 2 (`qemu-x86_defconfig`, 32-Bit-SPL mit vollständigen MP- und ACPI-Tabellen).
- **Beide negativ:** Weg A gilt als nicht machbar, und S4 geht über Weg B (OVMF).

Vorher empfehle ich R1-S3-1 zu beheben, weil der Befund jedes weitere Bauergebnis betrifft. Beides braucht eine eigene Freigabe.

## Zustand nach Lauf 4

| Punkt | Stand |
|---|---|
| vhdx | 107,25 GB, Wächter 113 GB. Ein weiterer Vollbau passt **nicht** ohne vorherige Bereinigung. |
| Bauordner unter `/opt/tvsmart/vollbau-0.9-s3/` | `s3-x86-a`, `s3-x86-b` (d932f58), `s3-arm-a3`, `s3-arm-b3`, `s3-x86-a4`, `s3-x86-b4` (fd806d0) |

Nichts wurde gelöscht.
# R1-S3-1: Ursache und Korrektur (2026-11-29, Commit `459ef7c`)

Freigabe: „R1-S3-1 beheben“. Analyse: `r1s3-1-herkunft.txt`, `r1s3-1-optionen.txt`, `r1s3-1-waechter-probe.txt`.

**Ursache:**
- alsa-lib 1.2.15.3 linkt `aserver` und `libatopology.so.2.0.0` mit einem RPATH auf `build/alsa-lib-1.2.15.3/src/.libs`, also auf einen Pfad im Bauordner.
- Buildroot führt danach in `target-finalize` den Schritt `fix-rpath target` aus (Makefile Zeile 805). Dabei wird `patchelf --make-rpath-relative` verwendet, aus host-patchelf 0.13.
- patchelf überschreibt beim Kürzen den alten RPATH mit `X`, über die ganze alte Länge (`src/patchelf.cc` Zeile 1547: `memset(rpath, 'X', rpathSize)`).
- Übrig bleibt ein leerer RUNPATH und eine X-Folge, deren Länge der Länge des Bauordnerpfads plus 33 Zeichen entspricht.
- Der bisherige Wächter in `post-build.sh` sucht nur nach dem Klartext `$BASE_DIR` und erkennt die X-Folge deshalb nicht.

**Nutzung:**
- Im Zielsystem verwendet keine Datei `libatopology` oder `aserver`. alsa-utils ist nicht gewählt.
- `aserver` ist der ALSA-Server für das shm-Plugin.
- `libatopology` braucht nur `alsatplg` aus alsa-utils.

**Korrektur:**
1. In beiden defconfigs `# BR2_PACKAGE_ALSA_LIB_TOPOLOGY is not set` gesetzt. Buildroot übergibt dann `--disable-topology`.
2. In beiden `post-build.sh` wird `$TARGET_DIR/usr/bin/aserver` entfernt. Buildroot bietet für aserver keine eigene Option.
3. Neuer Wächter in beiden `post-build.sh`: Er bricht den Bau ab, sobald eine Datei im Zielsystem eine X-Folge mit mindestens 32 Zeichen enthält. Er läuft nach `fix-rpath target` (Makefile Zeile 827) und fängt damit auch künftige Fälle anderer Pakete.
4. `vergleiche.sh` gibt jetzt die Längen der beiden Bauordnerpfade aus. Bei gleicher Länge vermerkt es, dass die Unabhängigkeit von der Pfadlänge nicht geprüft ist. Das Ergebnis selbst ändert sich dadurch nicht.
5. Neuer Quelltest `test/os-r1-pfadlaenge.test.js`. Quelltests insgesamt 387/387.

**Probe, nur lesend, an den vorhandenen Zielsystemen `s3-x86-a4` und `s3-arm-a3`:**
- Der Ausdruck des Wächters trifft genau `/usr/bin/aserver` und `/usr/lib/libatopology.so.2.0.0`.
- Ohne diese beiden Dateien bleiben 0 Treffer.
- 0 Dateien verwenden sie.
- Die Syntax aller drei geänderten Skripte ist in Ordnung (`sh -n`).

**Noch nicht nachgewiesen:**
- Die Korrektur muss sich in Vollbauten bestätigen. Dafür sind je Architektur zwei saubere Vollbauten aus `459ef7c` nötig, mit **verschieden langen** Ordnernamen.
- Die Abbilder ändern sich dabei gegenüber `fd806d0`, weil aserver und libatopology fehlen.
- Platzbedarf: etwa 38 GB. Die vhdx misst 107,25 GB, der Wächter liegt bei 113 GB.
- Vorher müssen deshalb etwa 33 GB frei werden, und zwar nach dem Verfahren der Anweisung vom 2026-11-28: Archiv, Prüfsummen, Wiederherstellungsprobe und eine gesonderte Freigabe.
- Vorgeschlagen werden `s3-x86-a` und `s3-x86-b` aus `d932f58`, beide überholt, sowie `s3-arm-a3` und `s3-arm-b3`. Zusammen sind das etwa 37 GB (du: 12.416.392, 11.897.956, 6.520.656 und 6.353.932 KiB). `s3-x86-a4` und `s3-x86-b4` bleiben als Bezug für `fd806d0` erhalten.
Hinweis zu den du-Werten oben: Sie stammen aus einem einzigen `du`-Aufruf über mehrere Ordner, bei dem gemeinsame Hardlinks nur beim ersten Ordner gezählt werden. Die Einzelwerte je Ordner stehen in `docs/nachweise/0.9.0/speicher/archiv-vollbau-0.9-s3/ERGEBNIS.md`, die Summe ist dieselbe (37.188.936 KiB).

# R1-S3-1 Phase B: Fehlalarme des Wächters und Funktionsbedarf (2026-11-29, nur lesend)

Skript `phaseb-waechter.sh`, Ausgabe `phaseb-waechter.txt`.

**Wächterausdruck `grep -rlaE 'X{32,}'` gegen alle fünf vorhandenen Zielsysteme:**

| Zielsystem | Treffer | davon nicht aserver/libatopology |
|---|---|---|
| `bau/target` (x86_64) | 2 | 0 |
| `bau-aarch64/target` | 2 | 0 |
| `bau-0.9-aarch64/target` | 2 | 0 |
| `vollbau-0.9-s3/s3-x86-a4/target` | 2 | 0 |
| `vollbau-0.9-s3/s3-arm-a3/target` | 2 | 0 |

**Abstand zur Schwelle:**
- Außerhalb der beiden Dateien ist die längste X-Folge im Zielsystem 12 Zeichen lang, in `film-mpeg4-aac.mp4`. In `busybox`, `libc.so` und `libavutil` sind es 6 Zeichen.
- Die Schwelle von 32 Zeichen liegt deutlich darüber. Ein Fehlalarm ist also an keinem vorhandenen Zielsystem aufgetreten.
- **Grenze:** Medien- oder Binärdateien, die künftig hinzukommen, könnten zufällig 32 X enthalten. Der Wächter würde dann den Bau abbrechen, mit Pfadangabe, ohne Abbild. Er würde also laut scheitern, nicht unbemerkt durchlaufen.

**Funktionsbedarf:**
- **`libatopology`:** Keine Datei im Zielsystem verwendet sie. Benutzer von `libasound` sind nur `tvs-oberflaeche` und `libavdevice`, auf beiden Architekturen.
- **`aserver`:** Das Programm bedient nur das shm-Plugin von ALSA. `alsa.conf` enthält zwar die Standarddefinitionen `pcm.shm` und `ctl.shm`, aber ohne Server werden sie nur bei ausdrücklicher Auswahl wirksam. Eine `/etc/asound.conf` gibt es nicht.
- **Tonausgabe:** `os/oberflaeche/hal/audio_alsa.c` öffnet das Gerät aus `profil.conf` (`audio.geraet=default`), also nicht shm.
- **Folgerung:** Es fällt keine nachweislich benötigte Funktion weg.

**Noch ausstehend und verbindlich:**
- Die Medien- und Audiotests im Emulator, unter anderem os-abnahme „J Ton wird dekodiert und ausgegeben“ und die Filmwiedergabe mit AAC.
- Sie brauchen Abbilder aus `459ef7c` und laufen deshalb erst nach den Vollbauten von Phase C.
- Bis dahin ist der Funktionserhalt nur statisch belegt.