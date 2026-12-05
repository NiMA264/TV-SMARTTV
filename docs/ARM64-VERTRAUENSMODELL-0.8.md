# ARM64-Vertrauensmodell 0.8.0 und Härtungsplan (Stand 2026-11-26, Umsetzung 0.9.0 in Abschnitt 3a vom 2026-11-27)

Gilt für das Profil `qemu-aarch64`. **Alles hier ist nur im Emulator umgesetzt oder geplant. Nichts davon ist auf echter Hardware nachgewiesen.** Grundlage sind die Quellbäume des eigenen Baus: U-Boot 2026.01 und Linux 6.18.7.

## 1. Was heute geschützt ist

| Schutz | Wie | Nachweis (Emulator) |
|---|---|---|
| Kernel nur mit gültiger Signatur | U-Boot prüft die FIT-Konfiguration „tvs“ (sha256, RSA-3072, Schlüssel `tvs-start`, `required=conf`). Signiert ist die Konfiguration samt Kernel-Hash. Abgelehnt wird ein Kernel, der fremd signiert, nach dem Signieren verändert oder unsigniert ist. | `arm64-abnahme-p4-03` A, V1–V4 |
| keine Altformate | `LEGACY_IMAGE_FORMAT` aus. Es startet nur FIT mit Pflichtsignatur. | Konfiguration `uboot.fragment` |
| feste Startlogik | Die U-Boot-Umgebung ist einkompiliert (`ENV_IS_NOWHERE`, `BOOTDELAY=-2`, keine Unterbrechung). Vom Datenträger werden nur die benannten Variablen der Bootsteuerung gelesen. | `tvsmart.env` |
| Update-Pakete | Ed25519-Signatur des Manifests, Geräteprüfung und Folgenummer (Rückschritt). Geprüft wird vor jedem Schreiben in `tvs-update`. | S, K |
| Bootsteuerung | zwei Kopien mit SHA-256; die beschädigte wird verworfen und vor dem Start neu geschrieben | T |
| Startfähigkeit | Probestart mit 3 Versuchen, Fehlstartzählung, Watchdog, Rückfall auf die gültige Partition, `kein_system` ohne Schleife | K, N, O, W1–W5 |

## 2. Grenzen (genau)

1. **Geprüft wird nur der Kernel im FIT.** Kernel-Befehlszeile und Devicetree stammen aus der einkompilierten Umgebung bzw. von der Maschine und stehen nicht im signierten FIT. Die Befehlszeile enthält die Partition (`root=/dev/vda${teil}`); `teil` kommt aus der Bootsteuerung.
2. **Keine hardwareverankerte Vertrauenskette.** Im Emulator sind `u-boot.bin` und der Devicetree mit dem Prüfschlüssel Teil der Maschine (`-bios`, `-dtb`). Das entspricht einem ROM, ist aber keins. Auf einem Gerät ist U-Boot nur so vertrauenswürdig wie die Stufe davor. Bei Amlogic ist das das Boot-ROM mit Secure Boot über eFuses und den signierten FIP-Stufen BL2/BL31. Ohne aktives Secure Boot kann jemand mit Schreibzugriff auf den Flash U-Boot samt Schlüssel ersetzen.
3. **Rollback-Schutz ist nicht hardwareverankert.**
   - Die Folgenummer wird nur im laufenden System (`tvs-update`) gegen das Update-Paket geprüft.
   - U-Boot prüft keine Version. U-Boot 2026.01 hat für FIT keine Rollback-Prüfung; nur für Android Verified Boot gibt es Rollback-Indizes (`AVB_VERIFY`, `OPTEE_TA_AVB`), und „VBE abrec“ kündigt sie nur an.
   - Wer offline auf den Datenträger schreibt, kann einen älteren, gültig signierten Kernel samt System auf eine Partition legen und die Bootsteuerung darauf zeigen lassen.
4. **Bootsteuerung ist nur gegen Fehler gesichert, nicht gegen Angriffe.** Die Prüfsumme ist ein SHA-256 ohne Schlüssel. Ein Angreifer kann gültige Blöcke selbst erzeugen. Er wählt damit aber nur unter signierten Kerneln (siehe 3).
5. **Das laufende Wurzeldateisystem wird nicht geprüft.**
   - Kein dm-verity; das Kernelprofil enthält weder `CONFIG_BLK_DEV_DM` noch `CONFIG_DM_VERITY` (geprüft in der `.config` beider Architekturen).
   - Geprüft werden nur das Update-Paket (vor dem Schreiben), die geschriebene Partition (direkt danach) und die Startfähigkeit.
   - Wer später das System auf A oder B verändert, wird nicht erkannt. Das betrifft auch `/boot/tvs.itb` neben dem Kernel. Den Kernel selbst prüft U-Boot weiterhin.
6. **Datenpartition** ist beschreibbar und nicht signiert (`nosuid,nodev`, aber nicht `noexec`). Die Einstellungen haben eine Prüfsumme gegen Beschädigung, nicht gegen Manipulation.
7. **Nur Testschlüssel.** Start (RSA-3072) und Update (Ed25519) nutzen Testschlüssel auf dem Bauhost. Es gibt keinen Schlüsselwechsel, keinen Widerruf und keine Trennung der Rollen.

## 3. Härtungsplan

Reihenfolge nach Nutzen. Jede Stufe zuerst im Emulator, mit eigener Abnahme. **Auf Hardware erst nach Freigabe**, und dort nicht als nachgewiesen zu führen, solange sie nicht auf dem Gerät geprüft ist.

### Stufe H1: dm-verity für System A/B

1. **Bau:**
   - Wurzeldateisystem nur lesbar (ext4 wie heute oder squashfs).
   - Hash-Baum mit `veritysetup format` aus dem Buildroot-Paket `cryptsetup` (Host), Salz fest abgeleitet aus `SOURCE_DATE_EPOCH` und Version, damit der Bau reproduzierbar bleibt.
   - Hash-Baum hinter dem Dateisystem in derselben Partition.
   - Root-Hash und Größen in eine kleine Initramfs schreiben.
2. **FIT:** Die Konfiguration „tvs“ bekommt zusätzlich `ramdisk` (Initramfs mit Root-Hash) und `fdt`, alle von der Konfigurationssignatur gedeckt (`required=conf`). Damit sind auch Root-Hash und Devicetree signiert.
3. **Kernel:**
   - `CONFIG_MD`, `CONFIG_BLK_DEV_DM`, `CONFIG_DM_VERITY`, optional `CONFIG_DM_VERITY_FEC` gegen Bitfehler auf Flash.
   - Die Initramfs richtet `/dev/mapper/system` mit dem eingebauten Root-Hash ein (über `dm-mod.create=` oder `veritysetup open`) und wechselt dorthin.
   - Die Partitionsnummer aus der Befehlszeile wählt nur das Gerät. Ein Gerät mit fremdem Inhalt scheitert am Hash.
4. **Fehlerverhalten:** Ein Hash-Fehler zur Laufzeit gilt als Fehlstart. Der Kernel startet neu (`restart_on_corruption`), und die Fehlstartzählung führt auf die andere Partition.
5. **Update:** `tvs-update` schreibt Dateisystem und Hash-Baum. Nach dem Schreiben prüft es den Root-Hash gegen den im signierten FIT, nicht nur gegen das Manifest.
6. **Datenpartition:** zusätzlich `noexec`.
7. **Abnahme im Emulator:**
   - ein Byte im System von B ändern: B startet nicht, Rückfall auf A
   - ein Byte zur Laufzeit ändern: Fehler erkannt, Neustart, Rückfall
   - Update mit passendem und mit unpassendem Root-Hash
8. **Speicher:** etwa 1 % der Systemgröße für den Hash-Baum (unter 2 MB bei 96 MB).

### Stufe H2: gesicherte Boot-Metadaten

1. **Sicherheitsrelevante Werte aus der unsignierten Bootsteuerung herausnehmen.** Version und Folgenummer stehen künftig im signierten FIT, als Eigenschaft `tvs,folge` der Konfiguration. Die Bootsteuerung bleibt Fehlerschutz und Ablaufsteuerung (Probestart, Zähler) und entscheidet nichts Sicherheitsrelevantes mehr.
2. **Auf Hardware:** Zustand mit Integritätsschutz in einem manipulationsgeschützten Speicher. Infrage kommen der RPMB-Bereich des eMMC (`SUPPORT_EMMC_RPMB`, Zugriff mit Schlüssel über OP-TEE, `OPTEE`) oder, falls nicht vorhanden, OTP/eFuses nur für den Mindestzähler. Im Emulator gibt es beides nicht. Dort wird eine Stellvertreter-Ablage in der Maschine verwendet (zweites fw_cfg- bzw. pflash-Gerät, das der Datenträger nicht erreicht), ausdrücklich als Ersatz gekennzeichnet.

### Stufe H3: Anti-Rollback

1. Jede signierte FIT-Konfiguration trägt `tvs,folge`, eine monoton steigende Nummer gleich der Folgenummer des Update-Manifests.
2. **U-Boot (eigenes Kommando im `tvsmart.env`-Ablauf):**
   - nach erfolgreicher Signaturprüfung `tvs,folge` lesen und mit dem Mindestzähler vergleichen
   - kleiner: nicht starten, als Fehlstart werten, andere Partition
3. **Zähler erhöhen** erst, wenn der Probestart einer neuen Version bestätigt ist (heute `gesund kurz`). Beide Partitionen müssen dann mindestens diese Folge haben, oder die ältere wird als nicht mehr startbar markiert. Damit bleibt der Rückfall auf die vorherige Version während des Probestarts möglich, danach nicht mehr.
4. **Ablage des Zählers:** auf Hardware RPMB oder eFuses (H2); eFuses sind endlich, also nur für Sicherheitsstufen, nicht für jede Version. Im Emulator der Stellvertreter aus H2.
5. Alternative auf Geräten mit Android-ähnlicher Kette: AVB (`AVB_VERIFY`, `LIBAVB`, `OPTEE_TA_AVB`) bringt Rollback-Indizes im RPMB mit, verlangt aber vbmeta statt FIT. Das ist gegen den Umbauaufwand abzuwägen.
6. **Abnahme im Emulator:**
   - älteres, gültig signiertes FIT auf B, Bootsteuerung darauf gesetzt: wird nicht gestartet
   - Probestart einer neuen Version abgebrochen: Rückfall auf die alte bleibt möglich
   - nach Bestätigung kein Rückfall mehr auf die alte

### Stufe H4: Schlüssel

Produktive Schlüssel nur nach deiner Freigabe:

- getrennte Rollen für Start, Update und Wiederherstellung
- Ablage außerhalb des Bauhosts (Hardware-Token oder getrennter Signierrechner)
- zwei Prüfschlüssel im U-Boot-Devicetree für den geplanten Wechsel
- Widerruf über die Mindestfolge

### Stufe H5: Vertrauensanker auf dem Gerät

- Secure Boot des SoC
- Schlüssel-Hash in eFuses
- signierte FIP-Stufen und U-Boot
- eigener Prüfschlüssel im eingebauten Devicetree von U-Boot

Das ist **irreversibel** (eFuses) und je Gerät zu klären, siehe `docs/HARDWARE-ZIEL-0.8.md`. Ohne ausdrückliche Freigabe für ein konkretes Gerät wird nichts davon ausgeführt.

## 3a. Umsetzung in der 0.9.0-Entwicklung (Stand 2026-11-27, nur Emulator)

Umgesetzt sind H1 bis H3 und abgenommen in `docs/nachweise/0.9.0/os/arm64-h-02/`: **109 PASS, 0 FAIL**, Abbild `2736ead6…`, U-Boot `c837b677…`. **Auf Hardware ist nichts davon nachgewiesen.**

| Stufe | Umsetzung | Abweichung vom Plan | Nachweis |
|---|---|---|---|
| H1 dm-verity | Slot-Abbild je Systempartition (96 MiB): ext4 (80 MiB, 4096-Byte-Blöcke), Hash-Baum (Format 1, SHA-256) ab 80 MiB, FIT roh ab 82 MiB (`slot-bauen.sh`). Der Kernel richtet `dm-0` („system“) mit `dm-mod.create` direkt ein. Bei einem Fehler zur Laufzeit gilt `restart_on_corruption`, im Wiederherstellungsmodus `panic_on_corruption`. | keine Initramfs: Root-Hash, Salz und Größen kommen als signierte Eigenschaften der FIT-Konfiguration in die Befehlszeile. Eigener Generator `verity.py` statt `veritysetup` (kein Download), geprüft durch den Gastkernel. Kein FEC. Datenpartition noch ohne `noexec`. | A (Wurzel `dm-0`, nur lesbar), H1 (Byte im Dateisystem von B geändert: Kernel startet, verity erkennt Block 0, drei Fehlstarts, Rückfall auf A) |
| H2 gesicherte Angaben | FIT „tvs“ mit Kernel **und Devicetree**, `sign-images = "kernel", "fdt"`. Die Eigenschaften `tvs,folge`, `tvs,folge-min` und `tvs,verity-*` liegen im signierten Konfigurationsknoten. U-Boot liest sie erst nach `bootm start`, also nach der Prüfung, aus dem Abbild im Speicher. Die Bootsteuerung wählt nur noch die Partition. | Ein fremdes Gerät in `teil` scheitert am Root-Hash. | H2 (Devicetree verändert: `Bad hash value … 'fdt'`), H3 (Angabe verändert: `Failed to verify required signature`) |
| H3 Anti-Rollback | Mindestzähler in der zweiten Flash-Bank der Maschine: zwei Kopien mit SHA-256, Stellvertreter für RPMB/OTP, für Linux unsichtbar (kein Flash-Knoten, kein `/dev/mem`). Ist `tvs,folge` kleiner als der Zähler, startet das System nicht. Angehoben wird auf `tvs,folge-min` (Regel N-1), nur auf der bestätigten aktiven Partition und nie während eines Probestarts. Sind beide Kopien ungültig, hält das Gerät ohne Schleife an. | Stellvertreter statt RPMB, im Emulator ausdrücklich so gekennzeichnet | A (0 → 799), H4 (Folge 790 als aktiv: `veraltet`, Wechsel auf A), H5 (Probestart 801 lässt 799; nach Bestätigung 800; 799 danach gesperrt), H6 (Zählerspeicher beschädigt: Halt) |
| Wiederherstellung | unverändert: Fehlstartzählung, Rückfall, Wiederherstellungsmodus, `kein_system` | — | Teile `startkette`, `update`, `sicherheit`, `wache` im selben Lauf, alle bestanden |

Weiterhin offen:

1. Prüfschlüssel und U-Boot sind Teil der Maschine (`-bios`, `-dtb`), es gibt keinen Hardwareanker (H5). Nur Testschlüssel (H4).
2. Die Bootsteuerung hat keinen Schlüssel. Mit ihr kann man nur zwischen signierten, nicht veralteten Systemen wählen.
3. Eine Veränderung zur Laufzeit (Byte im laufenden Dateisystem) ist nicht eigens geprüft, nur eine Veränderung vor dem Start (H1).
4. `tvs-update` prüft nach dem Schreiben gegen das Manifest, nicht gegen den Root-Hash im FIT. Diese Prüfung übernimmt U-Boot beim Probestart.
5. x86_64 (GRUB) hat noch keine dieser Stufen (Paket S4 in `PLANUNG-0.9.md`).

Eigene Fehler bei der Umsetzung, alle vor der Abnahme behoben:

- `\"` in der U-Boot-Umgebung (`env2string.awk` maskiert keinen Backslash)
- Kontrolle der Neusignatur als Bytevergleich; ersetzt durch `fit_check_sign`
- ext4 mit 1-KiB-Blöcken unter dm-verity mit 4096-Byte-Blöcken
- Devicetree für Linux aus einer Maschine ohne Firmware: mit zusätzlichem `pl061`, Absturz vor der Konsole, Lauf `arm64-h-01` 0/6

## 4. Was danach weiterhin nicht abgedeckt wäre

- Angriffe zur Laufzeit gegen den laufenden Kernel oder die Oberfläche: Speicherfehler, Netzwerk, Medienparser in FFmpeg.
- Physischer Zugriff auf Speicher und Bus.
- Ein Gerät ohne aktives Secure Boot bleibt austauschbar, unabhängig von allem oben.
