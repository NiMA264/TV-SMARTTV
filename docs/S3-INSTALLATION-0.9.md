# S3: Sichere Installation und Wiederherstellung (Entwurf 2026-11-27, umgesetzt 2026-11-28)

Paket S3 aus `docs/PLANUNG-0.9.md`. Zuerst nur für das Emulatorprofil `tvsmart-qemu-aarch64`. x86_64 folgt mit S4 (`docs/S4-X86-HAERTUNG-0.9.md`).

**Status: umgesetzt und gebaut** (inkrementeller Bau `s3-1-aarch64`). Die Abnahme im Emulator steht im Abschnitt „Abnahme“ am Ende. Kein Flashen von Geräten.

## Umsetzung (Dateien)

| Teil | Datei |
|---|---|
| FIT mit gzip-Kernel und `tvs,rolle` | `board/tvsmart-qemu-aarch64/tvs.its`, `slot-bauen.sh` (`TVS_ROLLE`) |
| Datenträger MBR mit Partitionen 5 und 6 | `genimage.cfg` (`extended-partition = 4`), `profil.conf` (`speicher.geraet=/dev/vda5`) |
| Datenpartition, Zählerspeicher mit `tvs_minwh`, Wiederherstellungs-Slot | `post-image.sh` (Schritt 6) |
| Installationsmedium | `nach-genimage.sh`, `os/bauhost/installation-medium.sh`, `os/bauhost/mbr.py` |
| Start der Wiederherstellung, Rolle, eigener Zähler, Halt | `tvsmart.env` (`tvs_wh_versuch`, `tvs_kein_system`, `tvs_halt`, `tvs_angaben`) |
| Prüfen und Schreiben von Paketen | `tvs-update` (`manifest_pruefe`, `nutzdaten_pruefe`, `medium-pruefe`, `medium-schreibe`, `setze`) |
| Wiederherstellungssystem | `rootfs-overlay/usr/libexec/tvs-wiederherstellung` (läuft als init) |
| Vergleich (R1) mit logischen Partitionen und Medium | `os/bauhost/vergleiche.sh` |
| Abnahme | `werkzeuge/os-abnahme-arm64.mjs --nur installation`; Hilfen in `os/bauhost/schicht.sh` (`leer`, `sicher … zaehler N`) |

## Abweichungen vom Entwurf (mit Grund)

1. **Bestätigung ohne Texteingabe:** Gefordert ist eine ausdrückliche Wahl von „ja“ (Vorgabe „nein“, links/rechts, OK), keine Eingabe von „JA“.
   - Grund: Mit einer Fernbedienung lässt sich kein Text eingeben.
   - Die Bedienung ist dieselbe wie bei der Frage vor einer Aktualisierung.
   - Zurück bricht ab.
2. **Namen der Prüfungen:** WH1–WH4 statt W1–W4, weil W1–W6 schon die Watchdog-Prüfungen sind.
3. **Datenpartition ab Werk:**
   - `daten.ext4` entsteht jetzt in `post-image.sh` (gleiche Bezeichnung, UUID und Hash-Seed wie bisher in genimage).
   - Die Wiederherstellung enthält eine gzip-Kopie davon und schreibt sie bei Werkseinstellungen und Erstinstallation zurück, statt mit BusyBox-`mke2fs` ein ext2 ohne Journal anzulegen.
   - Die Partition ist danach bytegleich zum Auslieferungszustand.
4. **Tabellenvorlage:**
   - Vom MBR werden nur die Bytes 440–511 geschrieben (Kennung, vier Einträge, 55 AA), damit ein Bootlader davor unberührt bleibt (Amlogic, Allwinner).
   - Von den Verweisblöcken (EBR) wird jeweils der ganze Sektor geschrieben.
5. **Installationsdaten im Arbeitsspeicher:**
   - Vorlage und Wiederherstellungs-Slot (25 MiB) werden vor dem Schreiben in den Arbeitsspeicher kopiert und dort gegen die signierte Prüfsumme geprüft.
   - Geschrieben wird nur diese geprüfte Kopie. Ein zwischendurch getauschtes Medium hat so keine Wirkung.
   - Das System A (96 MiB) wird wie bei jeder Aktualisierung nach dem Schreiben gegen die signierte Prüfsumme kontrolliert.
6. **Zählerspeicher ungültig:** Dann startet auch keine Wiederherstellung (`tvs_halt`), weil ohne Zähler keine Prüfung gegen Rückschritt möglich ist.
7. **System-FITs** tragen jetzt `tvs,rolle = "system"`. U-Boot startet aus A/B nur diese Rolle und aus der Wiederherstellung nur `wiederherstellung` (Meldung `rolle_falsch`).
8. **W4 der Watchdog-Prüfungen:**
   - Dort wird zusätzlich das FIT der Wiederherstellung genullt.
   - So prüft W4 weiter den Fall, dass überhaupt nichts startfähig ist.
   - Der Start der Wiederherstellung wird in WH1 geprüft.

## Ziele

1. **Erstinstallation:** Ein leerer Datenträger wird von einem Installationsmedium aus eingerichtet (Gerät: USB-Stick; Emulator: zweites virtio-Laufwerk).
2. **Wiederherstellungssystem:**
   - liegt in einer eigenen Partition
   - ist nur lesbar (dm-verity) und signiert (FIT, gleicher Startschlüssel)
   - startet, wenn weder A noch B startfähig ist; heute hält U-Boot dann mit `kein_system` an
3. **Werkseinstellungen:** Die Datenpartition wird nur nach ausdrücklicher Bestätigung neu angelegt.
4. **Keine neue Vertrauensbasis:** Es gelten nur die vorhandenen Prüfungen.
   - FIT-Signatur durch U-Boot (`required = "conf"`)
   - dm-verity
   - Ed25519-Signatur der Pakete TVS-UPDATE-2 (`tvs-signatur`)
   - Anti-Rollback-Zähler

## Datenträger (ARM64, neu)

MBR mit erweiterter Partition. Gründe für MBR statt GPT:

- **ODROID-C4 (Amlogic):** Der Bootloader steht ab Sektor 1, also dort, wo GPT seinen Kopf hat.
- **Allwinner:** boot0 liegt bei 8 KiB, im Bereich der GPT-Einträge.
- Die Tabelle hängt nicht von der Größe des Datenträgers ab. Der Installer kann sie deshalb aus einer Vorlage schreiben und braucht kein `sfdisk`.
- U-Boot (`DOS_PARTITION`) und Linux (`MSDOS_PARTITION`) kennen logische Partitionen.

| Nr. | Inhalt | Größe | Änderung |
|---|---|---|---|
| 1 | Steuerung (roh) | 1 MiB | unverändert |
| 2 | System A (Slot) | 96 MiB | unverändert |
| 3 | System B (Slot) | 96 MiB | unverändert |
| 4 | erweitert | Rest | neu |
| 5 | Daten (ext4) | 16 MiB | bisher Nr. 4: `profil.conf` und Abnahmen anpassen |
| 6 | Wiederherstellung (Slot-Format) | 24 MiB | neu |

Gesamt etwa 236 MiB (247 MB), also weiter unter 256 MB Flash.

## Kernel im FIT komprimieren (gemeinsam mit Punkt 1 der nächsten Funktionen)

- Gemessen: `Image` ist 13 709 824 Bytes groß, `gzip -9n` macht daraus 5 985 756 Bytes.
- U-Boot hat `CONFIG_GZIP=y`. Im FIT steht dann `compression = "gzip"`.
- Im Slot bleiben damit etwa 8,7 MB statt 0,96 MB frei. Das Wiederherstellungs-FIT passt so in 24 MiB.
- Bevor der Slot gebaut wird, muss der Hash-Baum über den Wurzelbereich gleich bleiben. Das ist unabhängig von der Kompression.

## Wiederherstellungssystem

**Format:** wie ein Slot (`slot-bauen.sh`), verkleinert.

| Bereich | Inhalt |
|---|---|
| ab 0 | ext4 8 MiB |
| ab 8 MiB | Hash-Baum |
| ab 10 MiB | FIT mit gzip-Kernel, Devicetree, Angaben `tvs,folge`, `tvs,verity-*` und `tvs,rolle = "wiederherstellung"` |

**Inhalt des ext4:**

- Zusammengestellt in `post-image.sh` aus dem fertigen Zielsystem: BusyBox, musl, libsodium, `tvs-signatur`, `tvs-update`, das neue `tvs-wiederherstellung`, `profil.conf`, `update-schluessel`, `bau.conf`.
- Die benötigten Bibliotheken werden über `readelf -d` (NEEDED) ermittelt.
- Erzeugt mit `mke2fs -d`, fester UUID und festem Hash-Seed, `E2FSPROGS_FAKE_TIME`, also reproduzierbar.
- Kein initramfs nötig; der Kernel hat `BLK_DEV_INITRD` nicht.

**Start durch U-Boot:**

- `tvs_kein_system` versucht zuerst die Partition 6 und danach Partition 1 des Installationsmediums (virtio 1 bzw. USB).
- Erst wenn beides scheitert, folgt der Halt wie bisher.
- Geprüft werden Signatur, Angaben und `tvs,rolle`.
- Befehlszeile: `tvs.modus=wiederherstellung-system tvs.quelle=intern|medium`, ohne Watchdog, `panic=0`, `panic_on_corruption`.

**Anti-Rollback:**

- Wiederherstellungs-FITs werden gegen einen **eigenen** Mindestzähler `tvs_minwh` geprüft. Er steht im selben Block des Zählerspeichers.
- Sonst würde ein Systemupdate, das `min_folge` anhebt, die ältere Wiederherstellung unstartbar machen.
- Angehoben wird `tvs_minwh` nur, wenn die Wiederherstellung durch eine neuere ersetzt wird.

**Ablauf (`tvs-wiederherstellung`, Bedienung über die Konsole, im Emulator seriell):**

1. Zustand melden: `TVS:wiederherstellung {"quelle":..,"medium":0|1,"gut_A":..,"gut_B":..}`.
2. Menü:
   - **Installieren vom Medium:**
     - Paket TVS-UPDATE-2 von Partition 2 des Mediums prüfen: Signatur, Gerät, Folge ≥ `min_folge`, Prüfsumme. Das ist dieselbe Funktion wie `tvs-update installiere`, nur mit Ziel A.
     - Danach Partition A schreiben und kontrollieren, Bootsteuerung `aktiv=A gut_A=1`.
     - Die Datenpartition bleibt erhalten.
   - **Werkseinstellungen:**
     - Zwei Schritte: Wahl des Menüpunkts, danach ausdrücklich „ja“ wählen (Vorgabe „nein“; siehe Abweichung 1).
     - Erst dann wird nur die Datenpartition auf den Stand ab Werk zurückgeschrieben (Abweichung 3).
     - Ohne Bestätigung wird nichts geschrieben.
   - **Neustart.**
3. Kein Schritt läuft automatisch, wenn er etwas zerstört.

## Installationsmedium (`installation.img`, neues Bauergebnis)

| Partition | Inhalt |
|---|---|
| 1 | Wiederherstellungssystem (dasselbe Slot-Format; U-Boot startet es wie oben) |
| 2 | Paket TVS-UPDATE-2 mit dem Slot-Abbild von A |
| 3 | Vorlage der Partitionstabelle des Zieldatenträgers (MBR und EBR, je Sektor mit Position) und Wiederherstellungs-Slot für Partition 6 |

**Erstinstallation**, wenn der interne Datenträger leer ist oder keine gültige Tabelle hat. Nur nach Bestätigung:

1. Größe des Ziels prüfen (≥ Ende des Layouts).
2. Paket vollständig prüfen, **bevor** etwas auf das Ziel geschrieben wird.
3. Tabelle aus der Vorlage schreiben und zurücklesen.
4. Steuerung schreiben: zwei Kopien mit `aktiv=A gut_A=1`.
5. Partition 6 aus der Vorlage schreiben und gegen die SHA-256 im signierten Manifest des Mediums prüfen.
6. Partition A schreiben und prüfen.
7. Daten mit `mke2fs` anlegen. Partition B bleibt leer.
8. Neustart. U-Boot startet A normal; die bisherigen Prüfungen greifen.

**Manifest des Mediums:**

- Partition 3 trägt ein eigenes TVS-UPDATE-2-Manifest mit `ziel=installation`.
- Es enthält die Prüfsummen von Tabellenvorlage und Wiederherstellungs-Slot.
- Signiert ist es mit dem Update-Schlüssel.
- Damit ist alles, was der Installer schreibt, signiert:
  - Tabelle und Wiederherstellung über das Manifest
  - A über das Paket
  - zusätzlich A und die Wiederherstellung über FIT und dm-verity beim nächsten Start

## Abnahme im Emulator (Teil `installation`, neu)

| Nr. | Prüfung | erwartet |
|---|---|---|
| I1 | leerer Datenträger (256 MiB Nullen) + gültiges Medium, Bestätigung | Installation, Neustart, A startet normal, Oberfläche bereit; Datenpartition frisch; danach startet die installierte Wiederherstellung auch ohne Medium |
| I2 | leerer Datenträger, Medium mit unsigniertem Wiederherstellungs-FIT | U-Boot startet nichts, `kein_system` |
| I3 | gültiges Medium, Paket mit falscher Prüfsumme (I3) oder fremder Signatur (I3b) | Abbruch vor dem ersten Schreibzugriff; in der Schreibschicht des Datenträgers 0 Bytes |
| I4 | gültiges Medium, Tabellenvorlage manipuliert | Abbruch vor dem ersten Schreibzugriff |
| I5 | Paket mit Folge 700 < Mindestzähler 799 | `update_rueckschritt`, nichts geschrieben |
| WH1 | A und B nicht startfähig, interne Wiederherstellung gültig | Wiederherstellung startet (`quelle=intern`), meldet den Zustand |
| WH2 | wie WH1, mit Medium, „Installieren“ | A neu geschrieben, Start normal, **Datenpartition unverändert** |
| WH3 | Wiederherstellungspartition manipuliert (erster Block des ext4) | dm-verity: Halt (kein Neustart-Kreislauf) |
| WH4 | Wiederherstellungs-FIT unsigniert, ohne Medium | `kein_system` |
| F1 | Werkseinstellungen, Antwort „nein“ (Vorgabe) | Datenpartition unverändert |
| F2 | Werkseinstellungen, Antwort „ja“ | Datenpartition bytegleich ab Werk; nach WH2 Einstellungen auf Vorgabe |

**Regression:** die 109 Prüfungen von `arm64-h-02` mit dem neuen Layout (Datenpartition 5).

### Ergebnis (2026-11-28, Bau `s3-3-aarch64`, nur Emulator, kein Nachweis für Geräte)

| Lauf | Inhalt | Ergebnis |
|---|---|---|
| `arm64-s3-01` | installation | **ungültig, abgebrochen.** Die Wiederherstellung fand die Tastatur nicht (falscher Gerätepfad `/dev/eventN`), siehe `HINWEIS.txt`. |
| `arm64-s3-02` | installation | **11 PASS, 9 FAIL.** Ab der zweiten Taste gingen Eingaben verloren, weil das Eingabegerät je Taste neu geöffnet wurde (`HINWEIS.txt`). |
| `arm64-s3-03` | installation | **21 PASS, 0 FAIL** (I1–I5 mit I3b, WH1–WH4, F1–F2) |
| `arm64-s3-04-regression` | grund, startkette, haertung, update, sicherheit, wache | **109 PASS, 0 FAIL** (gleiche 109 Prüfungen wie `arm64-h-02`) |

Gemessen:

- System-FIT 5 995 462 Bytes statt bisher 13 719 500; im Slot bleiben rund 8,7 MB frei.
- Wiederherstellung: Inhalt 2 032 KiB im 8-MiB-ext4.
- Datenträger 236 MiB, Installationsmedium 148 MiB.

Noch offen:

- R1 für diesen Stand. Dafür werden etwa 37 GB gebraucht; bei 77,2 GB vhdx braucht das eine Speicherfreigabe.
- S3b sowie die Anzeige auf dem Bildschirm und die Bedienung mit der Fernbedienung auf Geräten.

## Offen bzw. bewusst nicht Teil von S3

- Aktualisierung der Wiederherstellungspartition über ein Paket (`ziel=wiederherstellung`): S3b.
- Anzeige der Wiederherstellung auf dem Bildschirm und Bedienung mit der Fernbedienung; im Emulator nur die serielle Konsole. Nötig für Geräte (D1, F1).
- Auswahl „vom Medium starten“ trotz funktionierendem System (Tastenkombination beim Start). Heute startet das Medium nur, wenn intern nichts startfähig ist. Das ist bewusst so, damit ein eingesteckter Stick nie unbemerkt etwas installiert.
- x86_64: mit S4.
