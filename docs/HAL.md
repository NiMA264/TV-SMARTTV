# Hardware-Abstraktion des Legacy-Systems (0.7.0)

Der Kern der TV-Oberfläche (`os/oberflaeche/app/`) ruft nur die Schnittstellen aus
[`tvs_hal.h`](../os/oberflaeche/hal/tvs_hal.h) auf. Welche Umsetzung dahinter steht, legt allein das
Hardwareprofil `/etc/tvs/profil.conf` fest. Gerätespezifische Treiber gehören in den Kernel oder in ein
Board-Support-Paket, nie in den Kern. Eine Prüfung (`test/legacy-os.test.js`) verbietet Geräte-, Emulator-
und SoC-Namen im Kern.

## Schnittstellen

| Schnittstelle | Aufgabe | Umsetzung im Emulatorprofil | Was ein TV-SoC bräuchte |
|---|---|---|---|
| `anzeige` | Bildausgabe, Auflösung | `drm`: DRM/KMS mit Dumb-Buffern, Modus aus EDID | DRM-Treiber für Scaler und Panel (LVDS, V-by-One), oft nur im Herstellerkernel |
| `eingabe` | Fernbedienung als Funktionen hoch, runter, links, rechts, OK, Zurück, Start, Programm vor und zurück, Menü | `evdev`, Zuordnung `taste.<code>=<funktion>` im Profil | IR-Empfänger über rc-core mit Keymap; dieselbe Schnittstelle |
| `audio` | PCM-Wiedergabe, Lautstärke | `alsa`, Lautstärke in Software | ALSA-Treiber für den Audio-DSP des SoC |
| `netz` | Zustand, Adresse, Gateway, DNS | `linux`: sysfs, getifaddrs, /proc/net/route | Ethernet- oder WLAN-Treiber; WLAN-Anmeldung fehlt noch |
| `speicher` | beständige Daten, atomares Schreiben, Belegung | `linux`: ext4-Datenpartition, sonst tmpfs mit Warnung | eMMC- oder NAND-Aufteilung je Board |
| `video` | Videowiedergabe | `ffmpeg-software`: Dekodierung auf der CPU | Hardware-Dekoder (V4L2 Stateful/Stateless) und Overlay-Ebene; Software reicht auf TV-SoCs nicht |
| `bootloader` | Startmodus normal oder Wiederherstellung | `grub-bios`: Modus über `tvs.modus=` | U-Boot oder Herstellerlader; Signaturpflicht entscheidet über die Machbarkeit |
| `update` | Aktualisierung des Systems | `keins`: nicht vorhanden, ehrlich gemeldet | A/B-Plätze, signierte Pakete, Startzähler (siehe [RECOVERY](RECOVERY.md)) |
| `bsp` | Board, Prozessor, Neustart, Ausschalten, Testeingriffe | `linux-generisch`: DMI, /proc/cpuinfo, Signale an init | Standby, Panel-Ein/Aus, Wake-on-IR je Board |

Jede Schnittstelle meldet beim Start `bereit` oder einen Grund. Fehlen Anzeige oder Eingabe, beendet sich
die Oberfläche mit Code 3, weil ohne sie kein TV-Betrieb möglich ist. Alle übrigen Ausfälle sind sichtbar
(Systemseite, Ereignis `TVS:fehler`), das System läuft weiter.

## Emulatorprofil qemu-x86_64

Datei: [`profil.conf`](../os/br2-external/board/tvsmart-qemu/rootfs-overlay/etc/tvs/profil.conf).
Hardware: QEMU q35, Standard-VGA mit 1280×720 aus EDID (bochs-drm), virtio-blk, virtio-net, Intel HDA,
PS/2-Tastatur als Fernbedienung. Testeingriffe (einmaliger Absturz) nur über QEMU fw_cfg und nur, weil
dieses Profil sie erlaubt.

## Grenzen

- Nur eine Umsetzung je Schnittstelle ist vorhanden. Die Auswahl über das Profil ist getestet, eine zweite
  Umsetzung nicht, weil es keine zweite Hardware gibt.
- Eingabegeräte werden nur beim Start gesucht; ein später eingesteckter Empfänger wird nicht erkannt.
- Kein Standby, keine Panelsteuerung, keine HDMI-Eingänge, kein Tuner, kein CEC.
- Übertragbarkeit auf TV-SoCs ist **nicht belegt**. Belegt ist nur, dass der Kern ohne Geräteannahmen
  übersetzt und im Emulator läuft.
