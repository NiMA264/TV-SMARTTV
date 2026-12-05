# RockPro64 – Freigabeanfrage Downloads (Stand 2026-12-01)

**Zweck:** Damit wird der RockPro64-Pilot fertig:

- BL31 (TF-A) und damit eine startfähige `u-boot.itb`;
- der GStreamer-Weg über die V4L2-Request-Schnittstelle (`v4l2codecs`);
- die Vorbereitung des microSD-Hardwaretests.

**Grundsatz:** Die heutigen RockPro64-Abbilder sind **nicht startfähig**, weil BL31 fehlt. Der
Offline-Bau und die bestandenen Quelltests ersetzen keinen realen Bootnachweis.

**Bisher:** Ohne Freigabe wurde nichts heruntergeladen. Die Liste unten hat Buildroot selbst ermittelt.
`downloadbedarf.sh` hat dafür nur konfiguriert, ohne Bau und ohne Netz. Die Größen stammen aus
HTTP-HEAD-Abfragen, ohne Herunterladen.

## 1. Benötigte Downloads

Alle Prüfsummen sind in Buildroot 2026.02.3 hinterlegt, für TF-A in den Board-Patches. Buildroot
verweigert jedes Archiv mit abweichender Prüfsumme.

| Nr. | Archiv | Lizenz | SHA-256 | Größe | Wofür |
|---|---|---|---|---:|---|
| R1 | `arm-trusted-firmware-v2.14-git4.tar.gz` (Git-Tag v2.14, git.trustedfirmware.org) | BSD-3-Clause | `6fd749e53c455aec3418288630544e7552bbffab4442ddc48b20ebef9aee87ff` | Git-Klon, geschätzt 20–40 MB | BL31 für RK3399 |
| R2 | `arm-gnu-toolchain-13.2.rel1-x86_64-arm-none-eabi.tar.xz` (developer.arm.com, Binärpaket) | GPL-3.0+ und weitere freie Lizenzen | `6cd1bbc1d9ae57312bcd169ae283153a9572bd6a8e4eeae2fedfbc33b115fdbb` | 179 347 712 | Cortex-M0-Firmware in TF-A. **Entfällt bei Variante B** |
| R3a | `gstreamer-1.24.13.tar.xz` | LGPL-2.1+ | `ed4678e1d0708db01a469ae5dd31c10cac73c0fb3f7c2c471b0d3cab0affc7d1` | 1 876 964 | GStreamer-Kern |
| R3b | `gst-plugins-base-1.24.13.tar.xz` | LGPL-2.1+ | `31a4a34e02df0471274fd0e8016495475b670320d20a3349faf0634340166c42` | 2 468 556 | app, videoconvertscale |
| R3c | `gst-plugins-bad-1.24.13.tar.xz` | LGPL-2.0+ | `3cbe7d7cec5db958781f7ab66caa5afd67b133c223fde71f0403277731f0cc4d` | 7 095 312 | `v4l2codecs` (Request-API-Dekoder) |
| R4a | `glib-2.86.5.tar.xz` | LGPL-2.1+ | `ce85a947bb8b3c0204dbeff79aec39bcb46371c6fafb64ba5b8726c71e038d5f` | 5 695 864 | Abhängigkeit von GStreamer (Ziel und Host) |
| R4b | `eudev-3.2.14.tar.gz` | GPL-2.0+ (Programme), LGPL-2.1+ (Bibliotheken) | `8da4319102f24abbf7fff5ce9c416af848df163b29590e666d334cc1927f006f` | 2 188 254 | udev, von `v4l2codecs` verlangt (Ziel und Host) |
| R4c | `libgudev-238.tar.xz` | LGPL-2.1+ | `61266ab1afc9d73dbc60a8b2af73e99d2fdff47d99544d085760e4fa667b5dd1` | 30 548 | Geräteerkennung für `v4l2codecs` |
| R4d | `gperf-3.3.tar.gz` | GPL-3.0+ | `fd87e0aba7e43ae054837afd6cd4db03a3f2693deb3619085e6ed9d8d9604ad8` | 1 831 294 | Bauwerkzeug für eudev (nur Host) |
| R4e | `libxcrypt-4.5.2.tar.xz` | LGPL-2.1+ | `71513a31c01a428bccd5367a32fd95f115d6dac50fb5b60c779d5c7942aec071` | 669 820 | Nur Host. Mit eudev zieht Buildroot `host-mkpasswd` hinzu, das im bisherigen Bau nicht vorkam |

**Summe R3 bis R4:** 21 856 612 Bytes, also etwa 21,9 MB. Alles sind Quellarchive; nichts davon ist proprietär.

## 2. Arm-Toolchain: zwei Varianten

TF-A baut für den RK3399 eine kleine Firmware für den Cortex-M0, die Energieverwaltung. Dafür braucht
es einen `arm-none-eabi`-Compiler.

| | **Variante B (empfohlen): aus lokalen Quellen** | Variante A: Arm-Binärpaket (R2) |
|---|---|---|
| Download | **keiner**. Liegt schon geprüft im Downloadordner: gcc 14.3.0, binutils 2.44, gmp 6.3.0, mpfr 4.1.1, mpc 1.3.1 | 179 MB Binärpaket von Arm |
| Lizenz | GPL-3.0+ (GCC, binutils), LGPL-3.0+ (gmp, mpfr, mpc) | GPL-3.0+ u. a. Die Lizenzdateien im Archiv müssen nach dem Download geprüft werden |
| Reproduzierbarkeit | vollständig aus Quellen, gleiche Versionen wie die übrigen Werkzeuge | vorgebautes Binärpaket |
| Aufwand | eigenes Host-Paket in `br2-external` (nur C, ohne C-Bibliothek, mit libgcc). Dazu `NEEDS_ARM32_TOOLCHAIN` aus und `M0_CROSS_COMPILE` gesetzt. Bauzeit geschätzt 15–25 min, etwa 1,5 GB Arbeitsplatz | keine Änderung an Buildroot |
| Risiko | Ob die M0-Firmware ohne C-Bibliothek baut, lässt sich erst mit den TF-A-Quellen (R1) prüfen. Falls nicht, Rückfall auf Variante A, mit erneuter Freigabe | gering |

## 3. Rechtliche Prüfpunkte nach dem Download, vor dem Bau

1. **TF-A-Quellbaum:**
   - Lizenz `docs/license.rst` lesen.
   - Den rk3399-Plattformordner nach mitgelieferten Binärdateien durchsuchen. Nach meinem Kenntnisstand
     liegt dort eine HDCP-Firmwaredatei für DisplayPort.
   - Feststellen, ob diese Datei in BL31 gelangt. Falls ja: entweder ohne sie bauen, sofern das sauber
     abschaltbar ist, oder dir die Entscheidung vorlegen.
   - Das Ergebnis kommt in `LIZENZPRUEFUNG-BOOTLOADER.md`.
2. **Bei Variante A:** die Lizenzdateien des Arm-Archivs prüfen. Kein EULA-Zwang darf die Weitergabe
   der gebauten BL31 einschränken.
3. **GStreamer:** nur LGPL-Teile. Keine Plugins aus `-ugly` und keine mit Patentlizenzhinweis aktivieren.
   `v4l2codecs` übergibt den Datenstrom an die Hardware.

## 4. Arbeit nach der Freigabe

1. Downloads über Buildroot mit Prüfsummenkontrolle. Abweichung führt zum Abbruch.
2. Lizenzprüfung nach Abschnitt 3.
3. Bei Variante B das Host-Paket `tvs-arm-none-eabi` und ein Probelauf der M0-Firmware.
4. RockPro64-Bau mit BL31 aus Quellen (Lauf 6), danach Wiederholung (Lauf 7) mit bytegleichem
   Vergleich von `idbloader.img`, `u-boot.itb` und `disk.img`.
5. Die gebaute `u-boot.itb` enthält BL31 (`bl31.elf` mit Prüfsumme), ohne `BINMAN_ALLOW_MISSING`.
6. GStreamer, eudev und `v4l2codecs` einbauen: HAL-Adapter `video.dekoder=v4l2request`, in QEMU nicht
   prüfbar. Die Quelltests werden erweitert.
7. Hardwaretest vorbereiten: microSD-Schreibanleitung, die unter Windows nur auf ein ausdrücklich
   ausgewähltes Wechselmedium schreibt, und Prüfliste B1 ff. **Das Schreiben auf eine echte microSD
   und der Kauf brauchen weiterhin deine gesonderte Freigabe.**

**Speicher:** VHDX 49,28 GB nach der Kompaktierung. Der Bau mit BL31 und GStreamer braucht
geschätzt 3–5 GB zusätzlich. Das liegt deutlich unter der Grenze von 115 GB.

**Unverändert:** das Release `v0.9.0-beta.1` (Tag auf `04a6a16`), kein Push, kein Merge, keine
Veröffentlichung, keine Eingriffe an echten Geräten.
