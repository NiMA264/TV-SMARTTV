# ODROID-C4: Start von der eigenen microSD-Karte vorbereiten

Ziel ist ein Start **nur** von einer eigenen microSD-Karte. Am Board bleibt alles unverändert. Wird die Karte gezogen, ist das Board wieder im Lieferzustand.

## 1. Aufbau der Karte (`disk.img`)

| Bereich | Inhalt |
|---|---|
| Sektor 0 | MBR. Die Partitionstabelle stammt aus genimage, Bytes 0–439 nimmt der Amlogic-Bootloader auf |
| Sektor 1 bis 3 MiB | Amlogic-Bootloader (FIP mit BL2, BL30, BL31 und unserem U-Boot als BL33). **In diesem Bau leer** |
| 3 MiB und 3,5 MiB | Mindestzähler für Anti-Rollback, zwei Kopien zu je 1 KiB mit SHA-256 |
| ab 4 MiB | Partition 1 Steuerung (A/B), 2 System A, 3 System B, 5 Daten, 6 Wiederherstellung |

System A, System B und die Wiederherstellung bestehen jeweils aus:
- ext4, eingehängt über dm-verity;
- dem Hash-Baum;
- dem signierten FIT (Kernel, Devicetree, Angaben).

## 2. Startkette

1. Das Boot-ROM (BL1) des SoC liest den Bootloader von der microSD. Das ist die Startreihenfolge des SoC, ohne Eingriff in den Bordspeicher. Ob das Board einen SPI-Flash mit Vorrang hat, klärt Test B0.
2. BL2, BL30 und BL31 von Amlogic, danach **U-Boot 2026.01 (BL33)**. Dessen Devicetree enthält den öffentlichen RSA-3072-Prüfschlüssel mit `required = "conf"`.
3. U-Boot läuft mit fester Umgebung: kein Abbruch, keine Umgebung von Datenträgern. Es liest die A/B-Steuerung und prüft das FIT auf Signatur, Rolle und Mindestzähler. Erst dann startet es mit dm-verity.
4. Linux 6.18.7: Wurzeldateisystem nur lesbar, Oberfläche, Watchdog.

## 3. Schritte bis zum ersten Start

| Schritt | Tätigkeit | Freigabe |
|---|---|---|
| S1 | Bau `tvsmart_odroid_c4_defconfig` (erledigt, siehe `BUILD-ERGEBNIS.md`) | – |
| S2 | Amlogic-Bausteine laden (D1), Prüfsummen festhalten | **ja (Download)** |
| S3 | `build-fip.sh odroid-c4 u-boot-tvs.bin aus/` in eigenem Ordner, ohne Netz | ja (fremdes Programm) |
| S4 | `fip-einsetzen.sh disk.img aus/u-boot.bin.sd.bin disk-c4.img`: nur eine Kopie, mit Prüfung von Größe, Tabelle und Zählerbereich | – |
| S5 | `disk-c4.img` auf eine **eigene, leere** microSD schreiben. Gerät vorher eindeutig bestimmen (Größe, Hersteller, Seriennummer). Das Werkzeug wählt die Freigabe | **ja (Schreibvorgang)** |
| S6 | Karte zurücklesen: SHA-256 der ersten `disk-c4.img`-Bytes gleich dem Abbild | – |
| S7 | Hardwaretest B0–B6 | – |

## 4. Sicherheitsgrenzen

- Geschrieben wird nur auf die eigene microSD-Karte, nie auf ein eMMC-Modul, einen SPI-Flash oder eFuses.
- `fip-einsetzen.sh` schreibt nie auf `/dev/...`.
- Die Testschlüssel bleiben in `/opt/tvsmart/schluessel`. Ins Abbild kommen nur die öffentlichen Teile:
  - RSA im U-Boot-Devicetree;
  - Ed25519 in `/etc/tvs/update-schluessel`.
- Es gibt keinen produktiven Schlüssel.
- Der Mindestzähler liegt auf der Karte, nicht in manipulationsgeschütztem Speicher. Wer Zugriff auf die Karte hat, kann ihn zurücksetzen. Das ist eine bekannte Einschränkung (O6).
