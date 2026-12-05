# Archivierung `vollbau-0.9` (R1 0.9.0, Stand `fc7f0fc`), 2026-11-28

**Ergebnis: alle vier Archive vollständig geprüft, die Wiederherstellungsprobe ist bestanden.** Nach der Freigabe sind die Originale entfernt und die vhdx ist kompaktiert (Abschnitt 8). Der Rahmen bleibt bei 115 GB.

## 1. Inventar (`archiv-0.9-inventar.txt`)

| Ordner | belegt (du -sk) | Dateien | Ordner | Symlinks | Mehrfach-Links | Sonderdateien | absolute Symlinks nach außen |
|---|---|---|---|---|---|---|---|
| arm-a | 6.691.644 KiB | 264.490 | 20.671 | 918 | 154 | 0 | 0 |
| arm-b | 6.691.648 KiB | 264.490 | 20.671 | 918 | 154 | 0 | 0 |
| x86-a | 12.413.928 KiB | 762.953 | 40.626 | 1.351 | 336 | 0 | 0 |
| x86-b | 12.413.896 KiB | 762.953 | 40.626 | 1.351 | 336 | 0 | 0 |
| gesamt | 36.796.192 KiB (37,68 GB, Hardlinks einmal gezählt) | | | | | | |

- In den Ordnern liegen keine Mountpunkte und keine Geräte-, FIFO- oder Socket-Dateien.
- Eigentümer: Neben root kommen auch andere numerische UIDs/GIDs vor, aus der Bootlin-Toolchain. Gesichert wird deshalb mit `--numeric-owner`.
- Es gibt Dateien mit setuid/setgid/sticky-Bit, zum Beispiel `host/bin/mount`. Sie bleiben über `--same-permissions` erhalten.
- Erweiterte Attribute wurden mit `--xattrs` erfasst.

## 2. Gemeinsam genutzte Dateien und Hardlinks (`archiv-0.9-hardlinks.txt`)

- **980 Pfade** in den vier Ordnern haben mehr als einen Link. **217 Inoden** davon haben auch Links **außerhalb** von `vollbau-0.9`, zusammen 701.030.812 B. Die Liste steht in `hardlinks-nach-aussen.txt`.
- **Woher sie kommen:** `legal-info/sources` und `legal-info/host-sources` von Buildroot, das Quellarchive und Patches als Hardlink ablegt. Die Gegenstücke liegen in:
  - `/opt/tvsmart/dl`
  - `/opt/tvsmart/buildroot-2026.02.3`
  - `legal-info` der aktiven Bauordner `/opt/tvsmart/bau`, `bau-aarch64` und `bau-0.9-aarch64`
  - Beispiel: `dl/binutils/binutils-2.44.tar.xz`
- **Folgen beim Archivieren:** Jedes Archiv enthält diese Dateien vollständig, ist also eigenständig. Hardlinks innerhalb eines Ordners bleiben als Hardlinks erhalten, die Gruppen stehen in `*.original.gruppen`.
- **Folgen beim Entfernen:** Das Entfernen verringert nur die Linkzahl. Die Gegenstücke bleiben unverändert, die Prüfsumme über alle 217 steht in `archiv-0.9-umgebung.txt`. Die 0,70 GB werden deshalb **nicht** frei.
- **Gegenrichtung:** Es gibt keine Symlinks und keine Konfigurationsverweise von außen nach `vollbau-0.9`.

## 3. Archive auf F: (`F:\Projekte\TV-SMARTTV-archiv\vollbau-0.9\`)

Format: `tar --format=posix --xattrs --xattrs-include=* --acls -S --numeric-owner --sort=name`, komprimiert mit `xz -T16 -2`. Je Ordner gibt es ein Archiv:

| Archiv | Größe | SHA-256 |
|---|---|---|
| arm-a.tar.xz | 1.630.738.088 B | `f2f4f535c260b3e440af65631d191a4cd9cd36f07a99b252c10cbeef7637006b` |
| arm-b.tar.xz | 1.630.751.408 B | `93b542edb96fd7940fc299585e7ae3d1fe81e7f4ff309a9adcc5afb6da89df6a` |
| x86-a.tar.xz | 2.333.018.732 B | `e3859ba4069244f2bd6456c282fac4f51b17f90d03998ca8c45f77c0168db07f` |
| x86-b.tar.xz | 2.333.029.700 B | `551eb2aa87a4351b6efc42d559c2c6d4c4aa0e37716cffe330f9dd41d97e1cd1` |
| gesamt | 7,93 GB | |

Neben den Archiven liegen je Ordner:
- `*.original.meta`: Pfad, Typ, Rechte, UID, GID, Größe, mtime in ns und Symlink-Ziel
- `*.original.gruppen`: Hardlink-Gruppen
- `*.original.sha256`: Inhalt jeder Datei
- `*.vergleich-tar.txt`: Ausgabe von `tar --compare`
- `*.probe.meta`: Metadaten der Wiederherstellungsprobe

## 4. Prüfung der Archive (`archiv-0.9-arm-a.txt`, `archiv-0.9-rest.txt`)

| Ordner | Erstellen (tar/xz) | `xz -t` | `tar --compare` gegen Original | Abweichungen |
|---|---|---|---|---|
| arm-a | 0/0 | 0 | 0 | 0 Zeilen |
| arm-b | 0/0 | 0 | 0 | 0 Zeilen |
| x86-a | 0/0 | 0 | 0 | 0 Zeilen |
| x86-b | 0/0 | 0 | 0 | 0 Zeilen |

`tar --compare` vergleicht Inhalt, Größe, Rechte, Eigentümer, mtime, Symlink-Ziele und Hardlinks jedes Eintrags mit dem Original.

## 5. Wiederherstellungsprobe an separatem Prüfziel

- **Prüfziel:** je Ordner ein eigenes ext4-Abbild von 24 GiB auf E: (`E:\DevTools\tvsmart-arbeit\pruefziel\probe-<ordner>.ext4`), über ein Loop-Gerät eingehängt unter `/mnt/tvs-pruefziel`. Es liegt außerhalb der vhdx.
- **Ablauf:** Entpackt wurde aus dem Archiv auf F: mit `--same-permissions --same-owner`. Danach wurden für den wiederhergestellten Baum dieselben drei Manifeste erzeugt wie vom Original und Byte für Byte verglichen.

| Ordner | Entpacken (xz/tar) | Metadaten | Hardlink-Gruppen | Dateiinhalte |
|---|---|---|---|---|
| arm-a | 0/0 | GLEICH | GLEICH | GLEICH |
| arm-b | 0/0 | GLEICH | GLEICH | GLEICH |
| x86-a | 0/0 | GLEICH | GLEICH | GLEICH |
| x86-b | 0/0 | GLEICH | GLEICH | GLEICH |

Die Metadaten enthalten für jede Datei Rechte samt setuid, UID/GID, Größe, mtime in ns und Symlink-Ziel. Verzeichnisgrößen sind ausgenommen, weil sie von der Belegungsgeschichte des Dateisystems abhängen. Die Probeabbilder wurden danach entfernt; das waren eigene, temporäre Dateien. Die Probemanifeste bleiben auf F: (`*.probe.meta`) und auf E: erhalten.

## 6. Aktive Buildroot-Umgebung (`archiv-0.9-umgebung.txt`)

In einem eigenen Mount-Namensraum (`unshare -m`) lag ein leeres, nur lesbares tmpfs über `/opt/tvsmart/vollbau-0.9`. Es waren 0 Einträge sichtbar, außerhalb des Namensraums änderte sich nichts. In diesem Zustand wurde geprüft:

| Bauordner | `make -n` | Zeilen | Verweise auf vollbau-0.9 | Host-Werkzeug |
|---|---|---|---|---|
| /opt/tvsmart/bau (x86_64) | rc=0 | 110 | 0 | mke2fs 1.47.3 läuft |
| /opt/tvsmart/bau-0.9-aarch64 (S3) | rc=0 | 113 | 0 | mke2fs 1.47.3 läuft |

Die zwei Zeilen mit "ERROR" in der Ausgabe sind nur die ausgegebenen Schutzbefehle aus `target-finalize` von Buildroot (`make -n`). Fehler sind das nicht.

## 7. Exakt entfernbare Verzeichnisse (nach Freigabe)

```
/opt/tvsmart/vollbau-0.9/arm-a
/opt/tvsmart/vollbau-0.9/arm-b
/opt/tvsmart/vollbau-0.9/x86-a
/opt/tvsmart/vollbau-0.9/x86-b
/opt/tvsmart/vollbau-0.9        (danach leer)
```

**Nicht** dazu gehören:
- `/opt/tvsmart/vollbau-0.8`: eigener, älterer Stand, nicht Teil dieses Auftrags
- `/opt/tvsmart/quelle-0.9.0-fc7f0fc`: Git-Export der R1-Quelle
- `dl`, die aktiven Bauordner und `buildroot-2026.02.3`

**Erwarteter Gewinn:**
- 37,68 GB minus 0,70 GB mit Links außerhalb, also etwa **37,0 GB** im Dateisystem.
- Die vhdx misst heute 81,27 GB und schrumpft erst durch `fstrim` und Kompaktierung wie in `../ARCHIV.md`, auf etwa 44 GB.
- Danach passt R1 für den S3-Stand mit etwa 37 GB unter den Wächter bei 113 GB: etwa 81 GB, ohne den Rahmen zu ändern.

## 8. Entfernen und Kompaktierung (Freigabe des Nutzers 2026-11-28: „Ja, entfernen“)

Werkzeuge: `loesch-lauf.sh` (Protokoll `F:\Projekte\TV-SMARTTV-archiv\vollbau-0.9\loeschung-protokoll.txt`, Kopie `loeschung-protokoll.txt`), `kompaktieren.ps1` (Protokolle `kompaktieren-protokoll*.txt`), `nachpruefung.sh` (`nachpruefung.txt`).

| Schritt | Ergebnis |
|---|---|
| Archivprüfung unmittelbar vorher (`sha256sum -c`, alle vier) | OK |
| Entfernen einzeln je Pfad (`rm -rf --one-file-system`) | arm-a, arm-b, x86-a, x86-b mit Exit 0, danach der leere Ordner `/opt/tvsmart/vollbau-0.9` |
| ext4 belegt vorher → nachher | 90 138 066 944 → 53 160 288 256, **frei geworden 36 977 778 688 B**. Das passt zur Rechnung aus Abschnitt 7 (37,68 − 0,70 GB). |
| Fingerabdruck der aktiven Ordner vorher und nachher | gleich (`babf914f…72e5b5`). Er umfasst bau, bau-aarch64, bau-0.9-aarch64, dl, buildroot, quellen, quelle-*, schluessel, ansicht, s4-proto und vollbau-0.8. |
| `fstrim -v /` | Exit 0 |
| Stopp nur der eigenen Distribution | `wsl --terminate TVSMART-Bau`, kein `--shutdown`. Andere Distributionen gibt es nicht. |
| Kompaktierung, Versuch 1 (erhöht, UAC durch den Nutzer) | `Optimize-VHD` meldete 0x80070020 ("Datei wird von einem anderen Prozess verwendet"), direkt nach dem Stopp. Die Datei blieb unverändert. |
| Kompaktierung, Versuch 2 (20 s später, erhöht) | `Optimize-VHD ok`: vhdx **81 271 980 032 → 45 802 848 256 B** |
| Nachprüfung | `tune2fs` meldet `clean`. Es gibt 0 Kernelmeldungen zu ext4- oder E/A-Fehlern. `e2fsck -fn` endet mit Exit 0 und meldet nur Freizähler und `orphan_present` am eingehängten System, wie schon in `../ARCHIV.md`. Lesetest, Fingerabdruck und Toolchains: siehe `nachpruefung.txt`. |

Abstand zum Wächter (113 GB): jetzt etwa 67 GB. R1 für den S3-Stand mit etwa 37 GB passt ohne Änderung des Rahmens.
