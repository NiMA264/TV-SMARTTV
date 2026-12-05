# Reproduzierbarer Vollbau 0.8.0: Strategie und Speicherplan (Stand 2026-11-26, Phase 4)

**Ergebnis: nicht durchgeführt, Ressourcenblocker Speicher.** Zwei saubere Vollbauten je Architektur passen nicht in den Rahmen von 55 GB. Ein inkrementeller Bau zählt ausdrücklich nicht als Vollbau, und keiner wurde als solcher gewertet. Für einen der Wege unten braucht es deine Freigabe.

## Gemessene Belegung (2026-11-26, vor den Läufen von Phase 4)

Einheiten: GB = 10⁹ Byte. Ordnergrößen mit `du -sm` in der Bau-Distribution, umgerechnet.

| Posten | Größe | Anmerkung |
|---|---|---|
| `E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx` | 50,61 GB zu Beginn, 51,92 GB nach dem U-Boot-Bau | Maß für den Rahmen von 55 GB |
| `/opt/tvsmart/bau` (x86_64, inkrementell 0.8.0) | 12,72 GB | davon `build/` 11,30 GB, `host/` 0,73 GB |
| `/opt/tvsmart/bau-1`, `/opt/tvsmart/bau-2` (Vollbauten 0.7.0) | je 12,15 GB, zusammen 24,29 GB | Nachweis 0.7.0, Prüfsummen in `docs/nachweise/0.8.0/vollbau/` |
| `/opt/tvsmart/bau-aarch64` (ARM64 mit U-Boot) | 6,66 GB | |
| `/opt/tvsmart/laeufe` (Schreibschichten aller Läufe seit 0.7.0) | 8,39 GB | nichts gelöscht |
| `/opt/tvsmart/dl` (Quellen, inkl. U-Boot 34 MB) | 0,70 GB | |
| Buildroot, Ansicht, Schlüssel, Quellen | 0,31 GB | |
| E: frei / F: frei | 322 GB / 1623 GB | außerhalb des Rahmens |

`df` in der Distribution zeigt mehr Belegung (52,8 GB), weil ext4 die noch nicht beschriebenen Inode-Tabellen eines 1-TB-Dateisystems mitzählt; die vhdx enthält sie nicht.

## Bedarf eines sauberen Nachweises

| Schritt | Platz |
|---|---|
| x86_64 Vollbau 1 und Vollbau 2 in frische Ordner | 2 × 12,7 = 25,4 GB |
| ARM64 Vollbau 1 und Vollbau 2 (eigene Toolchain vorgebaut, U-Boot, Kernel) | 2 × 6,7 = 13,3 GB |
| Lizenzinformationen (`legal-info`, mit Quellkopien) je Bau | etwa 0,7 GB, nur für einen Bau je Architektur nötig |
| Reserve für Prüfläufe | 2 GB |
| **zusammen** | **etwa 41 GB zusätzlich**, die vhdx stiege auf etwa 93 GB |

Reserve im Rahmen: 55 − 51,9 = 3,1 GB. Ohne Freigabe ist kein einziger Vollbau möglich.

## Wege (Entscheidung des Besitzers)

1. **Rahmen auf 95 GB erhöhen** (E: hat 322 GB frei). Alles bleibt erhalten, beide Architekturen werden doppelt gebaut. Empfohlen.
2. **`bau-1` und `bau-2` vorher nach F: archivieren** (tar mit SHA-256, etwa 24 GB auf F:), erst nach geprüfter Kopie in der Distribution entfernen. Das gibt 24,3 GB im Rahmen frei: genug für x86_64 doppelt, **nicht** für ARM64 zusätzlich. ARM64 bliebe unbelegt oder bräuchte zusätzlich Weg 1.
3. Kombination: Archivieren (2) und Rahmen auf etwa 70 GB.

Ein Löschen eines bestehenden Bauordners ohne Archiv schlage ich nicht vor.

## Ablauf, sobald Platz freigegeben ist

1. Vorprüfung:
   - kein Bau und kein QEMU aktiv
   - `sh os/bauhost/quellen-sperre.sh pruefe` meldet „alle Quellen gleich“ (Quellen und Bauhost-Pakete fixiert)
   - Platz gemäß Tabelle
2. Bauumgebung festhalten: `sh os/bauhost/versionen.sh` (Distribution, Kernel, Bauhost-Pakete, QEMU, OpenSSL, Toolchains). Die Ausgabe gehört in den Nachweis.
3. Je Architektur (x86_64, dann aarch64):
   1. Vorhandenen inkrementellen Bauordner verschieben, nicht löschen (`mv /opt/tvsmart/bau /opt/tvsmart/bau-0.8-inkrementell`, gleiches Dateisystem, nichts wird kopiert).
   2. `TVS_PRUEFBAU=1 sh os/bauhost/bauen.sh /opt/tvsmart/bau` als Vollbau 1 in einen frischen Ordner (bei ARM64 `TVS_ARCH=aarch64`).
   3. Vollbau 1 nach `…-v1` verschieben, Vollbau 2 in denselben Pfad (gleicher Pfad, weil Buildroot Pfade in einzelne Dateien schreibt).
   4. `sh os/bauhost/vergleiche.sh …-v1 …` vergleicht:
      - jede Datei der Abbilder (SHA-256)
      - jede Partition von `disk.img` einzeln: Steuerung, System A, System B, Daten
      - Startdateien: GRUB-Stufe 1 bzw. U-Boot, Prüfschlüssel der Firmware, Kernel (`bzImage`, FIT `/boot/tvs.itb`)
      - Zielsystem nach Inhalt und Metadaten
      - Lizenzmanifeste (`manifest.csv`, `host-manifest.csv`)
   5. Zusatzbefund, kein Reproduzierbarkeitsnachweis: Vollbau 1 gegen das abgenommene, inkrementell gebaute Abbild.
4. Ein Vergleich mit Abweichungen wird als gescheitert dokumentiert, nicht als Erfolg.

## Was ohne Platz schon festgelegt und geprüft ist

| Anforderung | Stand |
|---|---|
| Fixierte Quellversionen | `os/quellen.lock` (SHA-256 und Größe jeder Quelldatei, Hash der Buildroot-Paketdefinitionen, Bauhost-Pakete); Buildroot prüft jede Quelle zusätzlich gegen seine Hashdateien (`BR2_DOWNLOAD_FORCE_CHECK_HASHES`) |
| Nachvollziehbare Bauumgebung | WSL-Distribution TVSMART-Bau (Debian), Buildroot 2026.02.3, `SOURCE_DATE_EPOCH`, feste UUIDs und Hash-Seeds der Dateisysteme, `E2FSPROGS_FAKE_TIME`, `E2FSCK_TIME`, `BR2_REPRODUCIBLE=y` |
| Dokumentierte Toolchain | x86_64: von Buildroot gebaute GCC-Toolchain (musl); aarch64: vorgebaute Bootlin-Toolchain „aarch64 musl stable 2025.08-1“, Archiv mit SHA-256 in `os/quellen.lock` |
| Kryptografische Artefaktvergleiche | `os/bauhost/vergleiche.sh` (SHA-256, erweitert um Partitionen und Startdateien; Selbstvergleich `bau-aarch64` ergab „vollständig gleich“) |
| Versions- und Lizenzmanifest | `legal-info` je Bau (`lizenzen-bau*.tar.gz` in `dist/os/0.8.0/…`) |
| Signierte Bestandteile | FIT-Signatur (RSA-3072, PKCS#1 v1.5) ist deterministisch; Zeitstempel im FIT aus `SOURCE_DATE_EPOCH` |

Der Vollbau 0.7.0 war bytegleich (zwei Vollbauten, Nachweis `docs/nachweise/0.8.0/vollbau/`). Für 0.8.0 ist das **nicht belegt**.
