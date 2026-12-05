# Lizenzen – TV-SMARTTV 0.9.0-beta.1

> **Interne Testversion.** Die Weitergabe ist auf interne Tester beschränkt. Für eine öffentliche Verbreitung sind die offenen Punkte unten zuerst zu klären.

## 1. Eigener Code (Apps, Installer, Oberfläche, Systemskripte)

| Punkt | Stand |
|---|---|
| Lizenzdatei im Projekt | **fehlt** (keine `LICENSE`, kein Feld `license` in `package.json`) |
| Buildroot-Eintrag `tvs-oberflaeche` | „Projektlizenz“, ohne Lizenzdatei |
| Weitergaberecht | Liegt beim Projektinhaber. Ohne Lizenzdatei ist **nur die interne Weitergabe** abgedeckt. |

**Offen:** Vor einer externen Weitergabe muss der Projektinhaber eine Lizenz festlegen.

## 2. Systemabbilder: Pakete im Zielsystem

**Quelle:** `lizenzen/<arch>/manifest.csv`. Die Lizenztexte stehen in `lizenzen/<arch>/licenses/`, die Quellarchive in `lizenzen/<arch>/sources/`. Beide sind gegen die eigene `legal-info.sha256` geprüft: x86_64 230 Einträge, aarch64 117 Einträge, alle OK.

| Paket | Version | Lizenz | x86_64 | aarch64 |
|---|---|---|---|---|
| linux (Kernel) | 6.18.7 | GPL-2.0 | ✓ | ✓ |
| busybox | 1.37.0 | GPL-2.0, bzip2-1.0.4 | ✓ | ✓ |
| alsa-lib | 1.2.15.3 | LGPL-2.1+ (Bibliothek); der `aserver` (GPL-2.0+) ist **nicht** im Abbild (geprüft: 0 Funde) | ✓ | ✓ |
| ffmpeg | 6.1.5 | LGPL-2.1+, libjpeg-Lizenz; **ohne** `--enable-gpl` und `--enable-nonfree` | ✓ | ✓ |
| libdrm | 2.4.131 | MIT | ✓ | ✓ |
| libpthread-stubs | 0.5 | MIT | ✓ | ✓ |
| lvgl | 9.6.0 | MIT | ✓ | ✓ |
| libsodium | 1.0.22 | ISC | ✓ | ✓ |
| zlib | 1.3.2 | Zlib | ✓ | ✓ |
| dejavu (Schriften) | 2.37 | Bitstream-Vera- und Arev-Lizenz, Änderungen gemeinfrei; Buildroot führt sie als „unknown“, der Lizenztext liegt bei | ✓ | ✓ |
| musl (C-Bibliothek) | 1.2.6 / 1.2.5 | MIT | ✓ (im Build) | ✓ (Bootlin-Toolchain) |
| GCC-Laufzeit (libgcc_s, libatomic) | 14.3.0 | GPL-3.0 mit GCC Runtime Library Exception | ✓ (gcc-final) | ✓ (Bootlin-Toolchain) |
| grub2 | 2.12 | GPL-3.0+ | ✓ | – |
| U-Boot | 2026.01 | GPL-2.0+ | – | ✓ |
| tvs-oberflaeche | 0.8.0 (Paketversion) | Projektlizenz, siehe Abschnitt 1 | ✓ | ✓ |

**Bemerkungen:**
- **aarch64, Toolchain:** Buildroot führt `toolchain-external-bootlin 2025.08-1` mit Lizenz „unknown“, weil dieses Paket keine Lizenzangaben trägt. Ins Zielsystem gelangen nur `ld-musl-aarch64.so.1` und `libc.so` (musl 1.2.5, MIT) sowie `libgcc_s.so.1` und `libatomic.so.1` (GCC 14.3.0, Laufzeitausnahme).
  - **GCC:** Lizenztexte und Quellarchiv derselben Version stehen in `lizenzen/x86_64/licenses/gcc-final-14.3.0/` und `lizenzen/x86_64/sources/`.
  - **musl:** Der MIT-Text liegt in `lizenzen/x86_64/licenses/musl-1.2.6/`. Das Quellarchiv von musl 1.2.5 liegt **nicht** bei. Bei MIT ist das nicht nötig.
- **Weitergabe der GPL-Komponenten** (Kernel, busybox, grub2, U-Boot, GCC-Laufzeit): Die vollständigen Quellarchive samt angewendeten Patches liegen unter `lizenzen/<arch>/sources/` bei. Die Build-Konfiguration steht in `buildroot.config`.
- **Host-Werkzeuge** (`host-manifest.csv`, `host-licenses/`): Sie sind nur dokumentiert und werden nicht weitergegeben. Ihre Quellarchive (`host-sources/`) sind deshalb nicht enthalten.
- **Patente:** ffmpeg dekodiert unter anderem AAC, MPEG-4 Part 2, MP2 und MJPEG. Für AAC und MPEG-4 können Patentlizenzen nötig sein. Für interne Emulatortests ist das unkritisch, vor jeder Verbreitung an Dritte ist es zu klären.

## 3. Apps

| Paket | Inhalt | Lizenz |
|---|---|---|
| APK, IPK | eigener Code (Runtime, Oberfläche) | Projektlizenz, siehe Abschnitt 1 |

Fremdbibliotheken: `package.json` nennt keine Abhängigkeiten.

## 4. Universal Installer

| Punkt | Stand |
|---|---|
| Inhalt | eigener Code nach einer Positivliste: `src`, `data`, `plattformen`, `formate`, `runtime`, `assistent`, `vertrauen` |
| Zusätzlich enthalten | die APK und die IPK aus `apps/` |
| Fremdbibliotheken | keine |
| Voraussetzung | Node.js; liegt nicht bei |

Die Gerätedatenbank (`data/`) enthält Fundstellen zu Datenblättern, aber keine Inhalte Dritter außer kurzen Merkmalsangaben.

## 5. Signaturen und Schlüssel

| Material | Art | Im Release |
|---|---|---|
| App-Signatur | Testzertifikat `CN=TV-SMARTTV Test` | nur öffentlicher Teil (in APK und `apps/vertrauen/test-app.pem`) |
| Aktualisierungspakete | Ed25519-Testschlüssel | nur öffentlicher Teil im System (`/etc/tvs/update-schluessel`) |
| Startkette aarch64 | RSA-3072-Testschlüssel | nur öffentlicher Teil (`os/aarch64/tvs-start-schluessel.dtb`) |

Alle privaten Schlüssel liegen ausschließlich in der Bau-Distribution, nicht im Projekt und nicht im Release. Der Nachweis steht in `TESTERGEBNISSE.md`, Abschnitt 6.

Es wurde **kein** produktiver Schlüssel erzeugt.
