# RockPro64: TF-A BL31 aus Quellen und GStreamer-Request-Adapter (0.9.1), Stand 2026-12-01

Freigabe R1, R3 und R4 mit Variante B: TF-A v2.14 und die GStreamer-Pakete laden, arm-none-eabi aus vorhandenen
Quellen bauen. R2, die fertige 179-MB-Toolchain von Arm, ist **nicht** freigegeben und wurde **nicht** geladen.

> **Kein Hardwarestart.** Alles hier ist ein Offline-Bau mit statischen Prüfungen. Ob TPL, SPL, BL31 und U-Boot auf
> einer echten RockPro64 starten und ob der Videoweg Bilder liefert, zeigen erst B0 bis B3 und RV1 bis RV4 am Board
> (`HARDWARETEST-VORBEREITUNG.md`).

## 1. Downloads

| Nr. | Archiv | Lizenz | Prüfsumme | Ergebnis |
|---|---|---|---|---|
| R1 | `arm-trusted-firmware-v2.14-git4.tar.gz` (Git-Tag v2.14) | BSD-3-Clause | sha256 `6fd749e5…87ff`, 12.230.586 B | stimmt mit Buildroot-Hash überein |
| R3 | `gstreamer-1.24.13`, `gst-plugins-base-1.24.13`, `gst-plugins-bad-1.24.13` | LGPL-2.1+ / LGPL-2.0+ | Buildroot-Hashes | stimmen |
| R4 | `glib-2.86.5`, `eudev-3.2.14`, `libgudev-238`, `gperf-3.3` (Host), `libxcrypt-4.5.2` (Host) | LGPL/GPL | Buildroot-Hashes | stimmen |

- Alle Downloads liefen über `make <paket>-source` mit erzwungener Hashprüfung, ohne Ersatzserver.
- Protokolle liegen in `nachweise/bl31/download-*.txt`.
- Kein Arm-Binärpaket wurde geladen.

## 2. Lizenzprüfung TF-A (vor der Nutzung)

- **Lizenz:** BSD-3-Clause, `docs/license.rst`. 181 SPDX-Kennungen BSD-3-Clause unter `plat/rockchip`.
- **Binärdateien:** 63 Nicht-Text-Dateien im Baum. Bis auf eine sind alle Bilder der Dokumentation.
- **Einziges Binärteil:** `plat/rockchip/rk3399/drivers/dp/hdcp.bin` (864 B, DisplayPort-HDCP, Herkunft und Lizenz nicht eindeutig).
  - Es wird nur mit `PLAT_RK_DP_HDCP` eingebunden. Diese Option bleibt aus.
  - `post-image.sh` bricht ab, wenn `bl31.elf` „hdcp“ enthält. Das Bauprotokoll nennt weder `cdn_dp` noch `hdcp.bin`.
- **M0-Firmware** (`rk3399m0.bin` 784 B, `m0pmu.bin` 576 B): wird im Bau aus TF-A-Quellen (BSD-3) mit `-nostdlib` übersetzt. Sie liegt in `bl31.elf`.
- **Ergebnis:** Kein proprietärer oder rechtlich ungeklärter Anteil gelangt in BL31. Einzelheiten stehen in `../LIZENZPRUEFUNG-BOOTLOADER.md`, Abschnitt 3a.

## 3. Variante B: arm-none-eabi aus Quellen

- **Neue Hostpakete** (br2-external):
  - `tvs-arm-none-eabi-binutils`: binutils 2.44, sha512 geprüft;
  - `tvs-arm-none-eabi-gcc`: GCC 14.3.0, nur C, `--without-headers`, ohne Bibliothek, Threads oder LTO.
- **Quellen:** dieselben Archive wie die aarch64-Werkzeuge, kein neuer Download. Dazu kommen host-gmp/mpfr/mpc.
- **Anbindung:** TF-A ruft den Compiler über `M0_CROSS_COMPILE=$(HOST_DIR)/bin/arm-none-eabi-` auf. Eine Make-Reihenfolgeregel stellt sicher, dass er vor TF-A gebaut wird.
- **Probe** (`nachweise/bl31/probe-m0-*.txt`): GCC in rund 11 min, TF-A in 40 s.
- **Lizenz:** GPL-3.0+ mit GCC-Runtime-Ausnahme. Die Toolchain gelangt nicht ins Abbild.

## 4. Bootkette: Ergebnis des vollständigen Baus

Gebaut aus Git-Export `8ea1da7`, offline (Proxy ins Leere), `make source` vollständig. Es gab keine Abweichung von
der defconfig und kein `BINMAN_ALLOW_MISSING`.

| Stufe | Quelle | Nachweis im Bau |
|---|---|---|
| TPL | U-Boot 2026.01, `RAM_ROCKCHIP_LPDDR4`, kein `rkbin` | `idbloader.img` byteweise erklärt (post-image.sh) |
| SPL | U-Boot 2026.01 | wie oben |
| BL31 | TF-A v2.14 `PLAT=rk3399`, Quellbau, M0 mit eigener arm-none-eabi | alle 4 datentragenden ELF-Segmente stecken bytegleich in `u-boot.itb`; ohne HDCP |
| BL33 | U-Boot 2026.01 mit fester Umgebung und Prüfschlüssel | FIT `config-1`: Firmware `atf-1`, Loadables `u-boot`, FDT `rk3399-rockpro64` |
| OS | Linux 6.18.7, signiertes FIT `tvs.itb` (RSA-3072), dm-verity | unverändert gegenüber 0.9.0/0.9.1-M2 |

**Aufbau von `u-boot.itb`:**
- `u-boot`: 935.240 B bei 0x00800000;
- `atf-1`: 143.360 B bei 0x00040000;
- `atf-2`: 81 B bei 0x00063000;
- `atf-3`: 8.024 B bei 0xff3b0000 (M0/PMU-SRAM);
- `atf-4`: 8.192 B bei 0xff8c0000;
- `atf-5`: 0 B bei 0xff8c2000, ein Segment ohne Dateninhalt;
- `fdt-1`.

**Schutzmechanismen unverändert:**
- signiertes Kernel-FIT, A/B, Anti-Rollback-Zähler, dm-verity;
- SPI und eMMC abgeschaltet, keine `sf`/`dfu`/`ums`-Befehle.

### Prüfsummen (Lauf 9 = Lauf 10)

| Datei | Bytes | SHA-256 |
|---|---|---|
| `idbloader.img` (TPL+SPL) | 194.560 | `678e08a6f7b29ee98aef01a36693c4b3ce09e7b6a35fc10cdfdbc99339b1fb28` |
| `u-boot.itb` (BL31 + U-Boot) | 1.199.104 | `5507f816d0532a60f80ca4c002f3853017de9e203575332728e4e9397180d6ef` |
| `bl31.elf` | 288.072 | `eb86d98e774a1f1333677a75389744bb52dcb81cda3a84c73d4a012cf3a4f2f9` |
| `disk.img` (microSD) | 263.192.576 | `d47b79f3ff0ad9171ad68c97189607e151ffff4edd1f2f77f02ba6ebc119a76e` |
| `installation.img` (USB-Stick) | 155.189.248 | `e27be0d696cfce25063aadf6fa03a35a4158352243d2595c7498190451284c12` |
| `system.img` | 100.663.296 | `69fd7fa97b05d3339f9caafb63cc0d6fbb882c0a192177e191f4eed5d0918862` |
| `wiederherstellung.img` | 25.165.824 | `cf26b1c5d17fa2c908e66bdbcafcf1243700681ce3d1e230e7978a2b32fae1db` |
| `tvs.itb` (FIT, signiert) | 8.940.914 | `44be2f410a237980e1d44b37f30971fa761f12fdc1202156f8810252891b4d40` |
| Kernel `Image` | 23.097.352 | `75e1ac6722f1cd0d53b757996b0f2cfc9f9558326b5ef3f4f81e803349be253d` |
| `linux.dtb` | 64.845 | `fe2ad8fae5ba625b691e3bf23dc6f9d11e53befa14d0f67532a3b2920e17c583` |
| `rootfs.ext2` | 83.886.080 | `775acaeb0e21b2011f531e4479246be295ed092f8168a846e1438e2f624ab2a6` |

**Zum Vergleich mit früheren Ständen:**
- `bl31.elf` ist identisch mit der Probe aus `/opt/tvsmart/probe-m0` (`eb86d98e…`).
- Gleich geblieben sind `idbloader.img`, Kernel `Image` und `linux.dtb`.
- Der bisherige `u-boot.itb` ohne BL31 hatte 1.037.312 B.

## 5. Wiederholungsbau

| Lauf | Commit | Ergebnis |
|---|---|---|
| 6 | `7c9f4af` | Fehler im post-build: X-Folgen-Wächter, 43 Dateien. Ursachen waren ein libtool-RPATH von eudev auf den Staging-Ordner und die Meson-RPATHs von glib/GStreamer. Behoben in `ea1d09a`: eudev über die `lt_cv`-Variable, dazu Erfassungs-Hook und verfeinerter Wächter |
| 7, 8 | `ea1d09a` | beide Fehler im post-build. Ursache 1: pcre2 trägt einen libtool-RPATH auf `build/pcre2-*/.libs`; die X-Länge ist 53 gegen 64, also vom Bauort abhängig. Ursache 2: Meson überschreibt seine `$ORIGIN`-RPATHs schon beim Installieren, deshalb sah der Hook keinen relativen Eintrag. Behoben in `8ea1da7`: die ungenutzten pcre2-Werkzeuge und `libpcre2-posix` werden entfernt; der Hook erfasst auch X-Folgen, die vor fix-rpath schon da sind. Probe: 4 von 4 Fällen wie erwartet |
| **9** | `8ea1da7` | **bestanden**, 64 min |
| **10** | `8ea1da7` | **bestanden**, zeitgleich in einem Ordner mit anderer Pfadlänge (49 statt 37 Zeichen) |

Der Wächter in Lauf 9 meldete:
- 30 Dateien mit Meson-X-Folgen, die schon vor fix-rpath da waren, geduldet;
- 4 absolute RPATHs (`aserver`, `pcre2grep`, `pcre2test`, `libpcre2-posix`); alle vier Dateien wurden entfernt.

**Byte-Vergleich Lauf 10 gegen Lauf 9:**
- Alle 11 Ergebnisdateien sind gleich (`nachweise/bl31/vergleich-l9-l10.txt`).
- Beide Läufe waren vollständige Neubauten (Toolchain, Kernel, alle Pakete).
- Das Ergebnis hängt damit weder vom Bauordner noch von dessen Pfadlänge ab.

**Einschränkung:** Beide Läufe liefen auf derselben Maschine und mit derselben Distribution. Ein Bau auf einem anderen
Rechner steht aus.

## 6. GStreamer-Request-Adapter

**Einbau:**
- eudev mit dynamischen Gerätedateien;
- GStreamer 1.24.13 mit base (`app`, `videoconvertscale`) und bad (`v4l2codecs`, `videoparsers`);
- kein `-ugly`, kein `libav`.

**Adapter** `hal/vdec_gst.c`:
- eigene, herstellerneutrale Kette `appsrc → Parser → v4l2sl*dec → videoconvertscale → appsink (BGRx)`;
- ohne `gst_parse_launch` und ohne Shell;
- Decodersuche nur über die Registry, Präfix `v4l2sl`;
- der Rückfall auf `software-ersatz` (FFmpeg) bleibt bei fehlendem Element, Fehler oder EOS-Problem erhalten.

**Profil:** `video=gstreamer-v4l2request` mit `video.dekoder=v4l2request`. Die anderen Profile bleiben bei `ffmpeg-software`, ein Test prüft das.

**Ergebnisse aus Lauf 9 (`nachweise/bl31/auswertung-l9.txt`):**
- **Übersetzung:** 0 Warnungen in `vdec_gst.c`, `video_ffmpeg.c` und `hal.c`, übersetzt mit `-DTVS_GSTREAMER`.
- **Bibliotheken:** `tvs-oberflaeche` braucht `libgstapp`, `libgstvideo`, `libgstbase`, `libgstreamer`, `libgobject`, `libglib` und weiterhin FFmpeg.
- **Plugins im Abbild:** `v4l2codecs`, `videoparsersbad`, `app`, `videoconvertscale`, `coreelements`, `typefindfunctions`, `playback` u. a.
  - `v4l2codecs` registriert je nach erkannten Geräten `v4l2sl*h264dec`, `vp8dec`, `vp9dec`, `mpeg2dec`, `h265dec` und `av1dec`.
  - Welche davon am RK3399 entstehen (erwartet: rkvdec für H.264/VP9, hantro für VP8/MPEG-2), zeigt erst RV1.
- **udev:** `S10udevd` im Startablauf.
- **Größe:** GStreamer und glib belegen 12,7 MB im Dateisystem.

**Statisch geprüft, nicht gemessen:** Pipeline-Aufbau, Laufzeitverhalten und der Rückfall wurden nicht ausgeführt. Für
RK3399 gibt es kein QEMU-Modell, und auf dem Bau-Rechner gibt es keine Request-API-Geräte.

**Beobachtungen zur Optimierung** (nicht umgesetzt, jede braucht ein neues Laufpaar):
- `libgstnvcodec.so` (624 KiB, NVIDIA-Plugin aus bad, lädt CUDA-Bibliotheken nur bei Bedarf) wird automatisch mitgebaut. Am RK3399 ist es nutzlos. Abschalten ginge mit `-Dnvcodec=disabled`.
- Die udev-Hardware-Datenbank (`hwdb.bin` 9,3 MB, `hwdb.d` 7,6 MB) ist der größte Zuwachs. Sie ließe sich weglassen oder auf USB-Eingabegeräte beschränken.

## 7. Größen und Speicher

**Dateisystem:**
- 80 MiB, davon 69,9 MiB belegt, frei 10,1 MiB (2.580 Blöcke).
- Vorher waren 35,3 MiB belegt. Der Zuwachs von 34,6 MiB setzt sich so zusammen: udev-hwdb 16,9 MB, GStreamer/glib 12,7 MB, Rest eudev, libblkid, pcre2.

**Weitere Größen:**
- **FIT** je Slot 8.940.914 B, Grenze 14 MiB.
- **Bootloader** zusammen 1,39 MB. `u-boot.itb` endet bei 9,15 MiB, vor 16 MiB.

**Speicher** (VHDX `E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx`, Grenze 115 GB):

| Zeitpunkt | VHDX |
|---|---|
| vor Lauf 6 | 51,5 GB |
| vor Lauf 9/10 | 74,7 GiB |
| nach Lauf 9/10 | **93,45 GiB** |

| Ordner in der Bau-Distribution | Größe | Zustand |
|---|---|---|
| `bau-0.9.1-rp64-l9`, `-l10-pfadlaenge` | je 9,5 GB | gültige Ergebnisse |
| `bau-0.9.1-rp64-l6`, `-l7`, `-l8-pfadlaenge` | je 9,1 GB | gescheiterte Läufe, Diagnose |
| `probe-m0` | 2,4 GB | Variante-B-Probe |
| `pruef-tfa-2.14` | 55 MB | Lizenzprüfung |
| `quelle-0.9.1-ea1d09a`, `-7c9f4af`, `-8ea1da7` | je 453 MB | Git-Exporte |

- Gelöscht wurde nichts.
- Die gescheiterten Läufe und die Proben könnten nach den Löschregeln weg (Archiv, Probe, geprüfte Pfadliste, gesonderte Freigabe), rund 30 GB.
- Bevor die VHDX unter die 100-GB-Abbruchschwelle des Bauskripts kommt, ist kein weiteres Laufpaar möglich.

## 8. Tests

- `npm test` vor dem Commit 411/411.
- Neue Quelltests decken ab:
  - Variante B ohne R2 und ohne HDCP;
  - die Reproduzierbarkeit (eudev, pcre2, Erfassungs-Hook, Wächter);
  - den Adapter: herstellerneutral, nur mit `v4l2codecs`, Rückfall erhalten, andere Profile unberührt.
- Bauinterne Prüfungen: Kernel-Pflichtoptionen, Bootkette, BL31 in `u-boot.itb`, microSD-Aufbau, FIT-Signatur, Wiederherstellungs- und Installationsmedium. Alle bestanden.

## 9. Was bis zum ersten physischen Test fehlt

Siehe `HARDWARETEST-VORBEREITUNG.md`. Kurz:

1. **Kauf** der Einkaufsliste (README Abschnitt 8): Board, Netzteil, Kühlung, USB-UART mit 1,5 Mbaud, microSD, USB-Stick. Braucht deine Freigabe.
2. **Schreiben** von `disk.img` (sha256 `d47b79f3…`) auf eine eigene microSD mit `werkzeuge/microsd-schreiben.ps1`. Das Werkzeug wurde nur auf Syntax geprüft, nie ausgeführt. Braucht deine Freigabe.
3. **Am Board der Reihe nach:**
   - B0: SPI-Inhalt ohne Karte, nur lesen;
   - B1: TPL-LPDDR4-Meldung;
   - B2: `NOTICE:  BL31: v2.14.0(release):v2.14`;
   - B3: U-Boot `TVS-UBOOT ziel=A`;
   - danach B4–B6, RV1–RV4 und die übrigen Nachweise.
4. Der SPI-Flash, die eMMC und die eFuses bleiben unberührt. Es gibt keinen produktiven Schlüssel, keinen Push, keinen Merge und keinen Tag. `v0.9.0-beta.1` bleibt unverändert.
