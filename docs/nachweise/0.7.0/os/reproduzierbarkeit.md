# Reproduzierbarkeit des Legacy-Abbilds 0.7.0

Stand 2026-11-23. Werkzeug: `os/bauhost/vergleiche.sh` (Abbilder bytegenau, Zielsystem Datei fuer Datei).

## Vorgehen

1. Bau A: `/opt/tvsmart/bau` (erster Bau, 4538 s, plus Fortsetzungen nach Fehlversuch 02 und Neuuebersetzung der Oberflaeche).
2. Bau B: `/opt/tvsmart/bau-2`, vollstaendig frisch aus derselben Quelle, 4034 s, Protokoll `bau/bau-2-20261123T070659Z.log`.
3. Vergleich, Ursachen gesucht, behoben, Abbildschritt in beiden Ordnern neu erzeugt.

## Befund nach dem ersten Vergleich

| Datei | Ergebnis | Ursache |
|---|---|---|
| bzImage, grub.img, boot.img | gleich | – |
| daten.ext4 | verschieden (8 Byte) | `e2fsck -pvfD` aus genimage setzt Schreib- und Pruefzeit auf die Uhrzeit; `E2FSPROGS_FAKE_TIME` wirkt dort nicht |
| rootfs.ext2 | verschieden | (a) mke2fs wuerfelt UUID und Hash-Seed bei jedem Lauf; (b) 10 Dateien mit eingebettetem Baupfad |
| disk.img | verschieden | Folge davon |

Die 10 Dateien mit Baupfad: `usr/bin/ffmpeg`, `libavcodec`, `libavdevice`, `libavfilter`, `libavformat`,
`libavutil`, `libswresample`, `libswscale` (FFmpeg speichert seine configure-Zeile mit
`--cross-prefix=/opt/tvsmart/bau…`), sowie `usr/bin/aserver` und `libatopology` aus alsa-lib (das von
Buildroot entfernte RPATH bleibt als X-Folge in Pfadlaenge stehen). Buildroot sichert Reproduzierbarkeit
ausdruecklich nur fuer denselben Ausgabepfad zu.

## Behebungen

- `os/bauhost/bauen.sh`: zusaetzlich `E2FSCK_TIME=$SOURCE_DATE_EPOCH` (vorher isoliert nachgewiesen: zwei
  Laeufe mke2fs+e2fsck ergeben bytegleiche Abbilder).
- Defconfig: `BR2_TARGET_ROOTFS_EXT2_MKFS_OPTIONS` mit fester UUID und festem Hash-Seed.

## Ergebnis nach Behebung

| Pruefung | Ergebnis |
|---|---|
| Abbildschritt zweimal im selben Ordner (`bau`) | disk.img beide Male `0c4d433f8f3545b21ccac1879bdf2cecc6836e133855f757d4589c3c0c34d8cd` |
| bzImage A gegen B | gleich `44a63c7d…012d` |
| daten.ext4 A gegen B | gleich `2562f752…f33d` |
| grub.img, boot.img A gegen B | gleich |
| Zielsystem A gegen B | 166 Dateien, 156 gleich, 10 nur durch Baupfad verschieden (siehe oben), alle uebrigen gleich, auch `tvs-oberflaeche` |
| rootfs.ext2 / disk.img A gegen B | verschieden, ausschliesslich wegen der 10 Pfaddateien |

## Offen

Ein vollstaendig frischer zweiter Bau **im selben Pfad** `/opt/tvsmart/bau` ist noch nicht gelaufen. Erst er
belegt die bytegleiche disk.img ueber zwei unabhaengige Bauten. Er braucht entweder rund 12 GB weiteren Platz
in der WSL-Distribution oder das Entfernen eines der beiden vorhandenen Bauordner; beides wird nicht ohne
Freigabe gemacht.
