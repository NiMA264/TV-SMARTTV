# Hardwareforschung 0.7.0

Fortsetzung von [LEGACY-TV](LEGACY-TV.md), [HARDWAREMATRIX](HARDWAREMATRIX.md) und [BSP](BSP.md).
Keine Firmware wurde geladen, verändert oder an einem Gerät benutzt.

## Nutzungsrechte, getrennt geprüft

| Quelle | Analyse | Veränderung | Weitergabe | Stand |
|---|---|---|---|---|
| Veröffentlichte GPL-Quellpakete der Hersteller (Kernel, BusyBox, U-Boot) | erlaubt (GPL) | erlaubt (GPL) | nur unter GPL, mit Quelltext | nicht geladen; ein Paket ist mehrere GB groß, Download braucht Freigabe |
| Proprietäre Teile in solchen Paketen (Treiber als Binärdatei, Firmware für Decoder und Panel) | nur soweit die beiliegende Lizenz es erlaubt, sonst § 69d/§ 69e UrhG eng | nein | nein | – |
| Firmwaredatei eines Geräts des Besitzers | Analyse des eigenen Exemplars zur Herstellung der Interoperabilität (§ 69e UrhG) | nein | nein | keine Datei vorhanden |
| Mainline-Linux-Devicetrees | erlaubt (GPL-2.0 oder BSD/MIT je Datei) | erlaubt | erlaubt | gelesen, siehe unten |
| Eigenes Abbild 0.7.0 (Buildroot) | erlaubt | erlaubt | nach den Lizenzen in `legal-info` | gebaut |

## Erste mögliche Board-Support-Pakete

Maßstab: Gibt es Unterstützung im Mainline-Kernel, ohne Herstellerkernel?

| Familie | Mainline | Bedeutung für ein BSP | Grad |
|---|---|---|---|
| LG LG1312/LG1313 (LG1K) | Devicetrees `arch/arm64/boot/dts/lg/` seit 2016: CPU, Timer, GIC, UART, Ethernet am Referenzboard; 2025 als `lg131x.dtsi` zusammengefasst vorgeschlagen ([Patch](https://lists.infradead.org/pipermail/linux-arm-kernel/2025-June/1033770.html), [Ursprung](https://lkml.iu.edu/hypermail/linux/kernel/1605.3/05095.html)) | ein Kernel bootet bis zur seriellen Konsole; Anzeige, Scaler, Ton, IR, Decoder fehlen | Kandidat für Stufe O2 nur mit serieller Konsole, kein TV-Betrieb |
| Amlogic T7 | aktive Arbeit 2026 (MMC, Takt, PWM) am Khadas VIM4 ([Serie](https://lkml.iu.edu/2603.3/05845.html)) | kein Fernseher-SoC im engeren Sinn; zeigt, dass Amlogic-Familien schrittweise in Mainline kommen | keine Aussage für T9xx-TV-Chips |
| Amlogic T9xx, MStar, MediaTek MT53xx, Novatek, Realtek RTD28xx, HiSilicon Hi37xx | keine belegte Mainline-Unterstützung gefunden | nur Herstellerkernel aus GPL-Paketen, Anzeige und Decoder meist als Binärtreiber | nicht unterstützbar |

Ergebnis: **Weiterhin 0 von 8 Familien unterstützbar.** Neu ist nur ein Kandidat für einen Bootversuch
ohne Bild (LG1K) und das Emulatorprofil als erstes vollständig umgesetztes Profil.

## Hardwarematrix, Ergänzung

| Profil | Anzeige | Eingabe | Ton | Netz | Speicher | Video | Bootloader | Update | Stand |
|---|---|---|---|---|---|---|---|---|---|
| qemu-x86_64 (Emulator) | DRM bochs | evdev PS/2 | ALSA HDA | virtio-net | virtio-blk ext4 | FFmpeg Software | GRUB BIOS | keins | gebaut, im Emulator gestartet (siehe ABNAHME-0.7) |
| LG1K (Referenzboard laut Devicetree) | fehlt | fehlt | fehlt | Ethernet | unbekannt | fehlt | Herstellerlader, Signatur unbekannt | fehlt | nur Literatur |

## Fehlende Voraussetzungen, unverändert

Signaturprüfung im Bootloader je Board, offene Anzeige- und Decodertreiber, ein Recovery-Weg ohne Öffnen
des Geräts und ein Speicherplan mit zwei Systemplätzen. Ohne diese vier Punkte gibt es für kein Gerät eine
Installationsfreigabe.
