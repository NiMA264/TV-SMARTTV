# Entwicklungsplanung 0.9.0 (Stand 2026-11-27)

Grundlage: Abschluss 0.8.0 als Entwicklungsmeilenstein (`docs/ABNAHME-0.8.md`), Freigaben vom 2026-11-27. Diese umfassen:

- Speicherrahmen bis 115 GB
- Watchdog-Restfehler
- ARM64-Sicherheit im Emulator
- Reproduzierbarkeitsbau
- Vorbereitung der Hardware

**Kein produktives Release, kein produktiver Schlüssel, keine Hardware bestellt oder geflasht.**

Leitlinie:

- Der Kern bleibt herstellerunabhängig. Gerätespezifisches steht nur in Profilen und in der Hardware-Abstraktion (`os/oberflaeche/hal/`).
- ORION und DYON bleiben reine Testgeräte.
- Jedes Paket wird zuerst im Emulator abgenommen.
- Auf Hardware gilt ein Paket erst nach eigener Freigabe und nach Prüfung am Gerät als nachgewiesen.

## Stand zu Beginn von 0.9.0

| Bereich | Stand |
|---|---|
| ARM64-Härtung (S1, S2) | **im Emulator abgenommen:** `arm64-h-02` 109 PASS, 0 FAIL, einschließlich H1–H6 (`docs/ARM64-VERTRAUENSMODELL-0.8.md`, Abschnitt 3a). Nicht auf Hardware. |
| Reproduzierbarkeit 0.8.0 (R1) | **nicht bestanden**: Bauordnerpfad in ffmpeg und gdb.py (`docs/nachweise/0.8.0/vollbau-0.8/ERGEBNIS.md`). |
| Reproduzierbarkeit 0.9.0 (R1, Stand `fc7f0fc`) | **bestanden (2026-11-28):** vier Vollbauten aus dem Git-Export in getrennten Ordnern, beide Architekturen „VOLLSTAENDIG GLEICH“ (`docs/nachweise/0.9.0/vollbau-0.9/ERGEBNIS.md`). Installationsabbilder (S3) und x86-Startartefakte (S4) gab es noch nicht; nach S3 erneut prüfen. |
| S3 Installation und Wiederherstellung (ARM64) | **im Emulator abgenommen (2026-11-28):** `arm64-s3-03` 21 PASS, Regression `arm64-s3-04-regression` 109 PASS, je 0 FAIL; gzip-FIT, Partitionen 5/6, signierte Wiederherstellung, `installation.img` (`docs/S3-INSTALLATION-0.9.md`). R1 siehe nächste Zeile. |
| Reproduzierbarkeit 0.9.0 (R1, S3-Stand) | **2026-11-28, mit Einschränkung bestanden:**<ul><li>x86_64 aus `d932f58`: VOLLSTÄNDIG GLEICH.</li><li>aarch64 aus `d932f58`: nicht baubar, weil `nach-genimage.sh` ohne Ausführrecht eingecheckt war. Behoben in `9c8aa56`.</li><li>aarch64 aus `9c8aa56`: Bauordnerpfad im Baubericht `installation.werte`. Behoben in `fd806d0`.</li><li>aarch64 aus `fd806d0`: VOLLSTÄNDIG GLEICH, alle Abbilder einschließlich `installation.img`.</li></ul>**2026-11-29:** x86_64 aus `fd806d0`: VOLLSTÄNDIG GLEICH. Damit ist das Kriterium für beide Architekturen aus demselben Git-Stand erfüllt.<br>**Offen, Befund R1-S3-1:** In alsa-lib (aserver, libatopology) steckt ein mit X überschriebener Pfadrest, dessen Länge der Länge des Bauordnerpfads folgt. Die Bauordnernamen der R1-Paare waren bisher immer gleich lang, deshalb blieb das unsichtbar. Gesamtfreigabe beim Nutzer (`docs/nachweise/0.9.0/vollbau-0.9-s3/ERGEBNIS.md`).<br>**Ursache von R1-S3-1:** `fix-rpath` mit patchelf 0.13 überschreibt den Bauordner-RPATH mit X.<br>**Korrektur in `459ef7c`:** topology ist abgeschaltet, aserver wird entfernt, ein neuer Wächter sucht nach X-Folgen, und `vergleiche.sh` weist die Pfadlängen aus.<br>**Bestätigung steht aus:** je zwei Vollbauten mit verschieden langen Ordnernamen. Dafür ist vorher Platz nötig (Archiv und Freigabe). |
| S4 x86_64 | **Entwurf, Machbarkeit Weg A geprüft (2026-11-28):** isolierter Prototyp `os/prototyp/s4-x86-uboot`, `s4-proto-02` 13 PASS / 2 FAIL. U-Boot auf q35 prüft Signatur, Zählerspeicher, signierte Angaben und Partition wie bei ARM64 und startet Linux; Linux lehnt aber die ACPI-Tabellen von U-Boot ab, virtio bekommt keinen Interrupt, das Wurzeldateisystem fehlt. Weg A ist damit nicht nachgewiesen; zwei kleine Hypothesen sind offen (`docs/S4-X86-HAERTUNG-0.9.md`). GRUB-Profil unverändert. |
| Größen und RAM | gemessen (`docs/GROESSEN-0.9.md`): Datenträger 236 MiB, Installationsmedium 148 MiB (xz 32 MiB), RAM belegt 33–46 MB von 489 MiB |
| Speicher | **Bereinigt:** Sieben abgeschlossene Bauordner sind geprüft nach F: gesichert und danach entfernt. Die vhdx ist kompaktiert und von 111,76 auf 40,05 GB geschrumpft; Rahmen 115 GB, Wächter bei 113 GB (`docs/nachweise/0.9.0/speicher/ARCHIV.md`). **2026-11-28:** Die vier Ordner `vollbau-0.9` sind nach F: archiviert (7,93 GB). Geprüft sind `tar --compare` und eine Wiederherstellungsprobe auf separatem Prüfziel: Metadaten, Hardlinks und Inhalte sind gleich. Nach der Freigabe sind die Originale entfernt (36,98 GB frei) und die vhdx ist kompaktiert: **81,27 → 45,80 GB**. Nachprüfung ohne Befund (`speicher/archiv-vollbau-0.9/ERGEBNIS.md`). R1 für den S3-Stand (etwa 37 GB) passt jetzt unter den Wächter. |
| Hardware (P1) | Empfehlung ODROID-C4, Vergleich Orange Pi 3 LTS (`docs/HARDWARE-EMPFEHLUNG-0.9.md`) |

## Nächste implementierbare Funktionen (Stand nach Auftrag „Speicherbereinigung“, 2026-11-27)

Die Reihenfolge richtet sich nach dem Nutzen und danach, ob es ohne Gerät geht.

1. **Slot-Layout für echte Kernel (Voraussetzung für P1):**
   - Das FIT lässt im ARM-Slot nur 960 564 Bytes frei (`docs/GROESSEN-0.9.md`).
   - Lösung: Kernel im FIT komprimieren (U-Boot entpackt gzip und lz4) oder den FIT-Bereich vergrößern; das Wurzeldateisystem hat 36 MB frei.
   - Abnahme im Emulator mit den 109 Prüfungen von `arm64-h-02` als Regression.
2. **ffmpeg auf das Nötige beschneiden:**
   - ffmpeg belegt 55 % des Wurzeldateisystems.
   - Nur die Dekoder, Demuxer und Parser bauen, die das Profil verlangt; keine Kodierer, kein `libavdevice`, keine Filter außer der Skalierung.
   - Abnahme mit Teil J (Medien), Tonnachweis und Lizenzmanifest.
3. **S3 Installation und Wiederherstellung** wie geplant, siehe unten.
4. **RAM-Messreihe 0.9 ARM** mit 128, 96 und 64 MB, Teil Medien. Das ist der erste gemessene Mindest-RAM mit ffmpeg.
5. **P1 Profil ODROID-C4 ohne Gerät:**
   - Board-Ordner, Kernel-Konfiguration SM1, U-Boot `odroid-c4_defconfig` mit `tvsmart.env`
   - Nachweis: Bau und Übersetzung aller Treiber (Abschnitt „Nachprüfung“ in `docs/HARDWARE-EMPFEHLUNG-0.9.md`)
6. **R1 wiederholen** für den Stand nach den Punkten 1 bis 3.
7. **S4** (x86 mit dm-verity) als Entwurf.

Die Punkte 1–4 brauchen je einen inkrementellen Bau (< 1 GB) und Abnahmeläufe. Punkt 5 braucht etwa 7 GB, Punkt 6 etwa 37 GB. Alle setzen voraus, dass die vhdx wieder unter dem Wächter liegt (siehe „Speicher“).

## Arbeitspakete

| Nr. | Paket | Inhalt | Abnahme im Emulator | Hardware |
|---|---|---|---|---|
| S1 | **dm-verity** (ARM64) | Hash-Baum je Slot (eigener Generator nach dem Kernelformat 1, geprüft durch den Kernel), Root-Hash im signierten FIT, `dm-mod.create` ohne initramfs; Laufzeitfehler führt zu Neustart und Rückfall, im Wiederherstellungsmodus zu Halt | H1 (verändertes Dateisystem), A (Wurzel über `system`) | nicht nachgewiesen |
| S2 | **Signierter Devicetree, gesicherte Angaben, Anti-Rollback** | FIT mit Kernel und Devicetree; `tvs,folge`/`tvs,folge-min` signiert; Mindestzähler in eigener Ablage der Maschine (Stellvertreter für RPMB/OTP), Regel N-1, Anhebung erst nach bestätigtem Betrieb; Halt bei ungültigem Zähler | H2–H6, V1–V4 | Ablage je Gerät klären (RPMB des eMMC-Moduls oder OTP) |
| S3 | **Sichere Installation und Wiederherstellung** | Installationsmedium mit signiertem Slot-Abbild; Erstinstallation auf leeren Datenträger; Wiederherstellungssystem auf eigener, nur lesbarer, signierter Partition; Werkseinstellungen mit Bestätigung | Installation auf leeres Abbild, Wiederherstellung bei A und B kaputt | kein Flashen ohne Zustimmung |
| S4 | **Gleiche Härtung für x86_64** | dm-verity und Anti-Rollback auch für das GRUB-Profil (GRUB kann keine FIT-Signatur; Weg über signierten Kernel mit eingebautem Root-Hash oder UKI) | wie S1/S2 | — |
| R1 | **Reproduzierbarer Gesamtbau** | je Architektur zwei Vollbauten aus einem Git-Export, Vergleich aller Abbilder, Partitionen, Startdateien, Zielsystem und Lizenzmanifeste (`vergleiche.sh`); danach für jeden Stand mit neuer Startkette wiederholen (0.9.0 vor Abschluss) | „vollständig gleich“, sonst gescheitert | — |
| M1 | **Medienbeschleunigung** | V4L2-M2M-Dekoder (zustandsbehaftet: `meson-vdec`; zustandslos: `cedrus`, `hantro`), Wahl im Profil, Rückfall auf Software, Bildausgabe als DMA-BUF in eine DRM-Ebene | im Emulator nur Rückfall und Schnittstelle | Dekoder-Firmware und Lizenz je SoC |
| D1 | **HDMI und Anzeige** | Modi aus EDID, Bildrate passend zum Film, Overscan, HDMI-Ton, CEC, Hotplug | virtio-gpu mit mehreren Modi | erst HDMI einer Platine |
| F1 | **Fernbedienungsadapter** | gemeinsame Tasten im Kern, Adapter für IR (rc-core, Keymap im Profil), CEC, USB-HID; Lernmodus | evdev-Quellen, CEC-Testadapter | Keymap je Fernbedienung |
| P1 | **Referenzprofil ODROID-C4** | Board-Ordner, Devicetree aus dem Hauptzweig, U-Boot `odroid-c4_defconfig` mit derselben Startlogik, Profil; FIP nur lokal beim Besitzer | Bau des Profils (Start im Emulator nicht möglich) | Kauf nach Freigabe; erster Start nur über USB-ROM in den Arbeitsspeicher |

## Reihenfolge und Meilensteine

1. **M0.9-a:** S1 und S2 im Emulator abgenommen (ARM64 erledigt, `arm64-h-02`). Die bestehenden Abnahmen beider Architekturen sowie webOS und Android TV bleiben bestanden. Für x86 ist noch eine Abnahme mit dem geänderten gemeinsamen Werkzeug offen (`ZIEL.version`); dafür ist Speicher nötig.
2. **M0.9-b:** S3; S4 als Entwurf.
3. **M0.9-c:**
   - R1 für den Stand nach S1–S3
   - D1 und F1 parallel (getrennte Module)
4. **M0.9-d:** M1 (setzt D1 voraus), P1 ohne Gerät.
5. Erst nach eigener Freigabe: Kauf, Gerätestart über USB-ROM, ohne Schreiben auf eMMC, SPI oder eFuses.

## Speicher (gemessen bzw. abgeleitet)

| Paket | zusätzlich in der Bau-Distribution |
|---|---|
| S1–S4, D1, F1, M1 | je ein inkrementeller Neubau, < 1 GB; Abnahmeläufe je 0,5–0,8 GB |
| R1 je Wiederholung | etwa 37 GB (zwei Vollbauten je Architektur: x86 je 12,3 GB, ARM je 6,1 GB, gemessen in `vollbau-0.8/*-speicher.json`) |
| ARM-Härtung (gemessen) | Vollbau in neuem Ordner 6,4 GB, drei Nachbauten 2,6 GB, zwei Abnahmeläufe etwa 1,8 GB |
| P1 | eigener Bauordner, etwa 7 GB |

Der Rahmen liegt bei 115 GB (`os/bauhost/speicherrahmen.conf`). Bauten laufen nur über `werkzeuge/bau.mjs`; der Wächter bricht ausschließlich den eigenen Bau ab. Eine zweite Wiederholung von R1 braucht entweder Platz aus abgeschlossenen Vollbauten (Archiv nach F:, eigene Freigabe) oder einen größeren Rahmen.

**Stand nach R1 0.9.0 (gemessen 2026-11-28):**

- Die vhdx ist 76,06 GB groß. Die vier Ordner unter `/opt/tvsmart/vollbau-0.9` belegen etwa 36 GB.
- Für S3 reichen inkrementelle Bauten.
- Die Wiederholung von R1 nach S3 (etwa 37 GB) würde den Wächter bei 113 GB erreichen. Dafür ist vorher eine Freigabe nötig: Archivieren der Ordner `vollbau-0.9` nach F: wie in `speicher/ARCHIV.md` oder ein höherer Rahmen.

## Freigaben, die noch ausstehen

1. Kauf einer Referenzplatine (Empfehlung ODROID-C4, etwa 110–130 USD als Satz) und rechtliche Prüfung von FIP und Dekoder-Firmware.
2. Produktive Schlüssel: Erzeugung, Ablage, Rollen.
3. Jede irreversible Maßnahme auf Hardware (eFuses, Secure Boot) einzeln.
4. **Speicher (jetzt nötig):**
   - Möglichkeit A: Archivierung abgeschlossener Bauordner nach F:, danach Entfernen, `fstrim` und Verkleinern der vhdx.
     - **Sicherung erledigt und geprüft (2026-11-27):** sieben Ordner (die vier Vollbauten 0.8, `x86-1`, `bau-1`, `bau-2`), alle Archive gleich Original, Wiederherstellungsprobe bestanden (`docs/nachweise/0.9.0/speicher/ARCHIV.md`).
     - Gemessen frei werdend nach dem Entfernen: 72 959 172 608 Bytes innerhalb der ext4.
     - Nach Freigabe entfernt (2026-11-27), `fstrim` ausgeführt: In der ext4 sind 72 959 172 608 Bytes frei geworden.
     - Kompaktiert: Die vhdx ist von 111,76 auf 40,05 GB geschrumpft; Nachprüfung bestanden. **Abgeschlossen.**
   - Möglichkeit B: Rahmen erhöhen. E: hat 262 GB frei.
   - Ohne eine der beiden sind weder R1 noch die x86-Abnahme noch S3/S4 möglich.
5. Push, Merge, Tag.
