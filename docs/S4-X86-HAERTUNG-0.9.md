# S4: Gleiche Härtung für x86_64 (Entwurf, Stand 2026-11-28)

Paket S4 aus `docs/PLANUNG-0.9.md`. **Status: Entwurf, Machbarkeitsprüfung von Weg A durchgeführt (Ergebnis unten).** Das Produktprofil `qemu-x86_64` ist unverändert: GRUB, Board-Dateien und Abbilder in `dist/` sind nicht angefasst.

## Ergebnis der Machbarkeitsprüfung Weg A (isolierter Prototyp, 2026-11-28)

Der Prototyp liegt in `os/prototyp/s4-x86-uboot/`, gebaut wurde in `/opt/tvsmart/s4-proto` (1,9 GB). Die Nachweise stehen in `docs/nachweise/0.9.0/os/s4-proto-01`, einem abgebrochenen Lauf mit Hinweis, und in `s4-proto-02`, dem Lauf mit 13 PASS und 2 FAIL samt Diagnose.

**Kurz:** Teilweise machbar, mit einer offenen Hürde. Alles, was U-Boot selbst leistet, funktioniert auf x86 q35 so wie auf ARM64. Woran es scheitert, ist die Übergabe der Hardwarebeschreibung an Linux 6.18. Linux lehnt die ACPI-Tabellen von U-Boot ab und findet auch keine MP-Tabelle, deshalb bekommen die virtio-Geräte keinen Interrupt. Der Kernel startet, findet aber sein Wurzeldateisystem nicht. Nach der eigenen Regel ("Scheitert Schritt 2, gilt Weg A als nicht machbar") ist Schritt 2 damit nur zur Hälfte erfüllt: Das FIT wird geprüft und gestartet, das System läuft aber nicht.

| Prüfpunkt | Befund | Nachweis |
|---|---|---|
| Technische Eignung | U-Boot 2026.01, `qemu-x86_64_defconfig`: SPL 32 Bit, dann U-Boot 64 Bit. Die ROM ist 2 MiB groß und läuft als pflash-Bank 0 (nur lesend). | P1 |
| QEMU-Maschinen | Je Maschine ist ein eigenes Abbild nötig. Mit dem Devicetree `qemu-x86_i440fx` läuft es auf `pc`, mit `qemu-x86_q35` auf `q35`. Ein q35-Start mit dem i440fx-Abbild bricht im SPL ab ("Failed to set up video"). KVM unterstützt U-Boot laut eigener Dokumentation nicht, wir nutzen ohnehin TCG. | s4-proto-01, Diagnose a–e |
| Signaturprüfung | Gleicher Testschlüssel `tvs-start` (RSA-3072), `required = conf`. Der öffentliche Schlüssel ist über `CONFIG_DEVICE_TREE_INCLUDES` fest in der Firmware, weil x86 keinen Devicetree von QEMU erhält. Das FIT folgt `doc/usage/fit/x86-fit-boot.rst`: Es enthält `setup.bin` (Typ `x86_setup`, 0x90000) und den geschützten Teil des bzImage (0x100000). Ein manipuliertes FIT wird mit "Bad hash value for 'hash-1'" abgewiesen, ein unsigniertes mit "Failed to verify required signature 'key-tvs-start'". In beiden Fällen folgt der sichere Halt. | P4, N1–N4 |
| Signierte Angaben | `tvs,rolle` wird nach der Prüfung aus dem Abbild im Speicher gelesen (`rolle=system`), wie bei ARM64. | P5 |
| Zählerspeicher | pflash-Bank 1 (256 KiB) direkt unter der Firmware bei 0xffdc0000, CFI-Treiber über einen Devicetree-Knoten. Der Speicher wurde gelöscht, beschrieben, nach dem Neustart gelesen und blieb in der Datei über einen neuen QEMU-Start erhalten. Mechanisch ist das dasselbe Verfahren wie `tvs_sicher_*` auf ARM64. | P2, P3, P10 |
| Partitionslayout | Das FIT wird mit `read virtio 0:2` vom Anfang einer MBR-Partition gelesen, wie bei ARM64. Logische Partitionen (Daten 5, Wiederherstellung 6) behandelt derselbe generische Blockcode von U-Boot; im Prototyp wurde nur eine primäre Partition benutzt. | P4 |
| Übergabe an Linux | **Gescheitert.** Linux meldet `ACPI: Failed to initialize tables, status=0x4 (AE_NO_MEMORY)` und "ACPI MADT or MP tables are not detected". Danach meldet virtio-pci "can't find IRQ" und `virtio_blk` bricht mit Fehler -28 ab. Die Hypothese "mit `acpi=off` nutzt Linux die MP- und PIRQ-Tabelle von U-Boot" wurde in einem Lauf geprüft und ist widerlegt: Auch dann wird keine MP-Tabelle erkannt, und es läuft nur eine CPU. | P6 bestanden, P7 und P11 nicht; Diagnose f, g |
| Watchdog | U-Boot hat keinen Treiber für i6300esb. Wie bei ARM64 schaltet erst Linux den Watchdog scharf, `tvs.wache` steht in der Befehlszeile. Unter Linux wird i6300ESB erkannt ("heartbeat=30 sec, nowayout=0"). | P8 |
| A/B-Updates | Die Logik in `tvsmart.env` (Bootsteuerung auf Partition 1, Zähler, Rückfall) besteht nur aus U-Boot-Befehlen, die im x86-Abbild vorhanden sind: read, write, hash, env import/export, setexpr. Eine Übernahme wäre also möglich. Im Prototyp wurde sie nicht ausgeführt, weil vorher die Übergabe an Linux gelöst sein muss. | nicht geprüft |
| Wiederherstellung und Installationsmedium | Bei Weg A wären sie unverändert übertragbar: dasselbe Slot-Format, dieselbe Rolle `wiederherstellung`, `tvs_minwh`. Sie hängen an derselben Übergabe an Linux und wurden deshalb nicht geprüft. | nicht geprüft |
| Unterschied zu UEFI Secure Boot | Weg A trägt die Vertrauensbasis in der Emulator-Firmware: Schlüssel und Zähler liegen in der ROM bzw. pflash. Bei Weg B prüft die UEFI-Firmware des Geräts mit PK, KEK und db; Anti-Rollback geht dort nur über TPM-NV oder eine reine Boot-Services-Variable. Weg B entspricht realen x86-Geräten, Weg A nur dem Emulator. Bei Weg A übergibt U-Boot außerdem die ACPI-Tabellen selbst, und genau das ist hier die Hürde. OVMF liefert sie unter Weg B fertig und von Linux geprüft. | Abwägung |

**Abweichungen vom Plan, offen benannt:**
- **Downloads:** Entgegen dem Abschnitt unten ("ohne Download") brauchte der x86-Bau von U-Boot das Werkzeug binman mit pylibfdt und pyelftools. Dafür kamen fünf kleine Quellarchive in den Downloadordner, zusammen etwa 25 MB, alle über Buildroot mit Hash-Prüfung:

  | Archiv | Größe |
  |---|---|
  | swig | 8,4 MB |
  | pyelftools | 14,7 MB |
  | pcre2 | 2,1 MB |
  | setuptools-scm | 0,2 MB |
  | pylibfdt | 0,07 MB |
- **Speicher:** 1,9 GB statt etwa 1 GB, wegen eines eigenen Host-Python mit Hilfsbibliotheken.

**Mögliche nächste Hypothesen.** Jede ist ein eigener, kleiner Versuch und braucht keinen Umbau:
1. Die ACPI-Tabellen von U-Boot sind für Linux 6.18 zu groß oder liegen falsch (AE_NO_MEMORY). Zu prüfen wäre, wie `GENERATE_ACPI_TABLE` und die e820-Einträge zusammenpassen. Dazu ein Lauf mit `acpi.debug_level`.
2. Die 32-Bit-Variante `qemu-x86_defconfig` schreibt vollständige MP- und ACPI-Tabellen; der 64-Bit-Weg ist laut U-Boot "with many features missing". Ein 64-Bit-Kernel lässt sich auch aus der 32-Bit-Variante starten (`cpu_jump_to_64bit`).
3. Statt virtio-blk-pci ein Datenträger, der ohne PCI-Interrupt auskommt. Das wäre nur eine Diagnose und keine Produktlösung.

**Empfehlung:** Weg A nicht weiter ausbauen, bevor Hypothese 1 oder 2 in je einem Lauf entschieden ist. Ist beides negativ, gilt Weg A als nicht machbar, und S4 geht über Weg B, bei dem OVMF die Tabellen liefert.

## Ausgangslage (qemu-x86_64, Stand 0.9.0)

| Glied | heute | Schwäche |
|---|---|---|
| Firmware | SeaBIOS (QEMU), kein Prüfschlüssel | prüft nichts |
| Bootloader | GRUB i386-pc, `boot.img` im MBR, `core.img` ab Sektor 1, `grub.cfg` auf Partition 1 | alles auf dem Datenträger, also durch einen Angreifer mit Schreibzugriff austauschbar |
| Kernel | `/boot/bzImage` im Systemdateisystem | unsigniert |
| Wurzel | `root=/dev/vdaN`, ext4 nur lesend eingehängt | ohne dm-verity: Änderungen werden nicht erkannt |
| Anti-Rollback | `min_folge` in grubenv (Datenträger) | nur gegen Bedienfehler, nicht gegen Angreifer |
| Wiederherstellung | Wiederherstellungsmodus desselben Slots; ohne System Halt (`kein_system`) | kein eigenes System, keine Erstinstallation |

Auf x86 mit BIOS fehlt jede Vertrauensbasis unterhalb des Datenträgers. Eine Signaturprüfung in GRUB (`check_signatures=enforce`) allein hilft nicht, weil `core.img` selbst auf dem Datenträger liegt und ohne diese Prüfung ersetzt werden kann.

## Zwei Wege

### Weg A: U-Boot auch als x86-Firmware des Emulators (empfohlen für 0.9/0.10)

- U-Boot hat das Ziel `qemu-x86_64` und läuft dort als ROM (`-bios u-boot.rom`). Damit stünde dieselbe Startkette wie bei ARM64 auf beiden Emulatorprofilen:
  - signiertes FIT mit Kernel und Angaben (`required = "conf"`)
  - dm-verity über `dm-mod.create`
  - Zählerspeicher als zweite Flash-Bank
  - Wiederherstellungssystem und Installationsmedium aus S3
  - `tvsmart.env` nahezu unverändert
- **Nutzen:**
  - eine Startlogik, eine Abnahme (`os-abnahme-arm64.mjs` würde zu einer Abnahme für beide Architekturen)
  - Hardwareabstraktion: Der Bootlader ist dann je Gerät nur noch eine Umsetzung desselben Vertrags
- **Grenze:** Das ist eine Emulator-Lösung. Reale x86-Geräte haben UEFI, und U-Boot als x86-Firmware ist dort unüblich.
- **Machbarkeit, zuerst zu prüfen, ohne Download über den vorhandenen U-Boot-Quellstand 2026.01 hinaus:**
  1. `qemu-x86_64_defconfig` mit `virtio-blk-pci`, `FIT_SIGNATURE` und `CMD_VIRTIO` bauen (eigener kleiner Ordner, etwa 1 GB)
  2. FIT mit x86-`bzImage` (Typ `kernel`, `arch = "x86_64"`) über `bootm` oder `zboot` starten
  3. pflash-Bank als Zählerspeicher ansprechen (QEMU `-drive if=pflash` bei x86: Lage unterhalb 4 GiB prüfen)
  4. Watchdog i6300esb, HDA, bochs-drm unverändert

  Scheitert Schritt 2, gilt Weg A als nicht machbar und wird mit Befund dokumentiert.

### Weg B: UEFI Secure Boot (Geräte, später)

- Firmware OVMF (Emulator) bzw. UEFI des Geräts mit eigenen Schlüsseln PK, KEK und db (nur Testschlüssel; produktive Schlüssel brauchen eine eigene Freigabe).
- **Je Slot ein signiertes UKI:** Kernel, Befehlszeile mit `dm-mod.create` und Root-Hash, kein initramfs.
  - Die Firmware prüft es beim Laden.
  - Die eingebettete Befehlszeile ist unter Secure Boot nicht überschreibbar.
- **Auswahl A/B:** signierter Bootlader (GRUB-EFI als eigenständiges Abbild mit eingebauter Konfiguration oder eigenes kleines EFI-Programm) über die Bootsteuerung wie heute. Der Bootlader entscheidet nur, welches UKI geladen wird. Geprüft wird durch die Firmware.
- **Anti-Rollback:** Ohne geschützten Speicher ist das nicht möglich. Möglich wäre es mit dem NV-Zähler eines TPM 2.0 (Emulator: swtpm) oder mit einer UEFI-Variable, die nur vor ExitBootServices beschreibbar ist (`EFI_VARIABLE_BOOTSERVICE_ACCESS` ohne `RUNTIME_ACCESS`).
- **Offen:**
  - Bau des UKI ohne systemd (Stub aus systemd-boot oder `objcopy` mit dem EFI-Stub des Kernels)
  - Lizenz und Größe des Stubs
  - Verhalten realer TV-Firmware

## Gemeinsame Teile unabhängig vom Weg

1. **dm-verity für x86:**
   - Gleicher Generator `verity.py`, Slot-Format wie ARM64: Dateisystem, Hash-Baum, Startdaten am Ende.
   - Kernelkonfiguration: `DM_VERITY`, `DM_INIT`, `BLK_DEV_DM`.
2. **Kernel nicht mehr im Systemdateisystem,** sondern im signierten Startabbild des Slots (FIT bzw. UKI).
3. **Update-Pakete:** Für x86 werden die Slot-Abbilder Nutzdaten wie bei ARM64 ab 0.9.0. Das Format TVS-UPDATE-2 bleibt unverändert.
4. **S3 auf x86:** Wiederherstellungs-Slot und Installationsmedium wie ARM64.
   - Bei Weg A sind sie unverändert übertragbar.
   - Bei Weg B braucht die Wiederherstellung ein eigenes UKI.
5. **Abnahme:** die 109 Prüfungen von `arm64-h-02` plus Teil `installation`, dann auch auf x86_64.

## Reihenfolge (Vorschlag)

1. Machbarkeit von Weg A wie oben, ohne Änderung an `os/` für ARM64.
2. Bei Erfolg:
   - Profil `qemu-x86_64` auf U-Boot umstellen
   - x86-Abnahme mit dem gemeinsamen Abnahmewerkzeug
   - R1 für beide Architekturen
3. Weg B erst mit einem realen x86-Zielgerät oder auf ausdrücklichen Wunsch.

## Speicher

- Weg A, Machbarkeit: etwa 1 GB (nur U-Boot).
- Danach ein x86-Neubau in den bestehenden Bauordner: etwa 1 GB inkrementell. Neue Ordner brauchen etwa 12 GB.
