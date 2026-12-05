# Archivierung von vier Ordnern aus `vollbau-0.9-s3` (R1-S3-1, Phase A), 2026-11-29

**Ergebnis:** Alle vier Archive sind vollständig geprüft und die Wiederherstellungsprobe ist bestanden. Die aktiven Bauordner und die Download-Caches sind nachweislich unverändert. **Gelöscht ist nichts.** Die Löschung braucht eine gesonderte Freigabe anhand der Liste in Abschnitt 7.

Das Verfahren ist dasselbe wie bei `archiv-vollbau-0.9`. Die Skripte sind `as3-inventar.sh`, `as3-archivieren.sh` und `as3-umgebung.sh`.

## 1. Inventar (`archiv-s3-inventar.txt`)

| Ordner (absolut) | belegt (du -sk) | Dateien | Ordner | Symlinks | Mehrfach-Links | setuid/sgid/sticky | Sonderdateien | absolute Symlinks nach außen | Mountpunkte |
|---|---|---|---|---|---|---|---|---|---|
| `/opt/tvsmart/vollbau-0.9-s3/s3-x86-a` | 12.416.392 KiB | 762.953 | 40.626 | 1.351 | 336 | 29 | 0 | 0 | 0 |
| `/opt/tvsmart/vollbau-0.9-s3/s3-x86-b` | 12.416.324 KiB | 762.953 | 40.626 | 1.351 | 336 | 29 | 0 | 0 | 0 |
| `/opt/tvsmart/vollbau-0.9-s3/s3-arm-a3` | 6.885.576 KiB | 264.495 | 20.671 | 918 | 154 | 2 | 0 | 0 | 0 |
| `/opt/tvsmart/vollbau-0.9-s3/s3-arm-b3` | 6.885.568 KiB | 264.495 | 20.671 | 918 | 154 | 2 | 0 | 0 | 0 |
| zusammen (Hardlinks einmal gezählt) | 37.188.936 KiB | | | | | | | | |

**Eigentümer:** Es kommen auch Dateien vor, die nicht root gehören (x86 je 446.534, ARM je 31.959). Sie stammen aus der Bootlin-Toolchain und sind mit `--numeric-owner` gesichert.

**Dateilisten mit Größe:** Für jeden Ordner gibt es `<ordner>.dateiliste` mit Typ, Größe und Pfad sowie `<ordner>.symlinks`. Sie liegen wegen ihrer Größe (bis 61 MB) nicht im Repo, sondern unter `E:\DevTools\tvsmart-arbeit\archiv-s3\`. Pfad, Typ, Rechte, UID, GID, Größe, mtime und Symlink-Ziel stehen außerdem vollständig in `*.original.meta` neben den Archiven auf F:.

## 2. Hardlinks und Symlinks

**Mehrfach-Links:** 980 Pfade in den vier Ordnern haben mehr als einen Link (`hardlinks.txt`).

**Links nach außen:** 217 Inoden mit zusammen 701.030.812 B haben auch Links außerhalb der vier Ordner (`hardlinks-nach-aussen.txt`). Es handelt sich um Buildroot-`legal-info`. Die Gegenstücke liegen hier:
- `/opt/tvsmart/dl`
- `/opt/tvsmart/buildroot-2026.02.3`
- `legal-info` von `bau`, `bau-aarch64` und `bau-0.9-aarch64`
- `s3-x86-a4` und `s3-x86-b4`

**Folgen beim Archivieren:** Die Archive enthalten diese Dateien vollständig und sind damit eigenständig. Hardlink-Gruppen innerhalb eines Ordners bleiben erhalten (`*.original.gruppen`).

**Verweise auf die vier Ordner:** Es gibt keine Symlinks und keine Konfigurationsverweise von außen. Auch `s3-x86-a4/b4` verweisen nicht auf sie. Kein Symlink zeigt absolut aus den vier Ordnern hinaus.

## 3. Archive auf F: (`F:\Projekte\TV-SMARTTV-archiv\vollbau-0.9-s3\`)

Format: `tar --format=posix --xattrs --xattrs-include=* --acls -S --numeric-owner --sort=name`, komprimiert mit `xz -T16 -2`.

| Archiv | Größe | SHA-256 (WSL) | SHA-256 unter Windows nachgerechnet |
|---|---|---|---|
| s3-x86-a.tar.xz | 2.336.262.580 B | `caecedff07945a4e552918ff0c437498d9082cab6acc25a795fb0fc832f62b7e` | GLEICH |
| s3-x86-b.tar.xz | 2.336.059.172 B | `963636c10b618312645d1833445af6cfe9d47d5c9c261703830591ee0ddc43bc` | GLEICH |
| s3-arm-a3.tar.xz | 1.681.493.828 B | `a42921614a4d1e4bd50b18b62806d8ef314e24be0826e7e421ece756f21010d6` | GLEICH |
| s3-arm-b3.tar.xz | 1.681.492.944 B | `1a4816e110dd96c304e94f095cb2972a186bc27c5bb40d73ec49da66c0045669` | GLEICH |
| zusammen | 8,04 GB | | |

Die Windows-Gegenprüfung mit `Get-FileHash` steht in `archiv-s3-hash-windows.txt`. Nach dem Archivieren sind auf F: noch 1,25 TB frei.

## 4. Prüfung von Archiv, Rechten und Metadaten (`archiv-s3-lauf.txt`)

| Ordner | tar/xz | `xz -t` | `tar --compare` gegen Original | Abweichungen |
|---|---|---|---|---|
| s3-x86-a | 0/0 | 0 | 0 | 0 Zeilen |
| s3-x86-b | 0/0 | 0 | 0 | 0 Zeilen |
| s3-arm-a3 | 0/0 | 0 | 0 | 0 Zeilen |
| s3-arm-b3 | 0/0 | 0 | 0 | 0 Zeilen |

`tar --compare` vergleicht für jeden Eintrag Inhalt, Größe, Rechte, Eigentümer, mtime, Symlink-Ziel und Hardlinks.

## 5. Wiederherstellungsprobe

**Ablauf:**
1. Jedes Archiv wird in ein eigenes ext4-Prüfabbild auf E: entpackt (Loop-Gerät, eingehängt unter `/mnt/tvs-pruefziel`), getrennt von den Originalen.
2. Für die entpackten Dateien werden dieselben drei Manifeste erzeugt.
3. Diese werden mit `cmp` gegen die Manifeste des Originals verglichen.

| Ordner | Entpacken (xz/tar) | Metadaten | Hardlink-Gruppen | Inhalt (SHA-256 jeder Datei) |
|---|---|---|---|---|
| s3-x86-a | 0/0 | GLEICH | GLEICH | GLEICH |
| s3-x86-b | 0/0 | GLEICH | GLEICH | GLEICH |
| s3-arm-a3 | 0/0 | GLEICH | GLEICH | GLEICH |
| s3-arm-b3 | 0/0 | GLEICH | GLEICH | GLEICH |

Gesamtergebnis: `GESAMT ERG=0`. Das Prüfabbild ist nach der Probe wieder entfernt. In `E:\DevTools\tvsmart-arbeit\pruefziel-s3\` liegen nur noch die Probe-Manifeste.

## 6. Aktive Bauordner und gemeinsame Caches unverändert (`archiv-s3-umgebung-vorher.txt`, `archiv-s3-umgebung-nachher.txt`)

| Prüfwert | vorher | nachher |
|---|---|---|
| Summe über die 217 außen verlinkten Gegenstücke | `0e627a9b…1404` | gleich |
| Inhalt von `/opt/tvsmart/dl` (Download-Cache) | `2156b7c4…d3cc` | gleich |
| Fingerabdruck der aktiven Ordner: `bau`, `bau-aarch64`, `bau-0.9-aarch64`, `dl`, `buildroot`, `quellen`, Exporte 0.8, `schluessel`, `ansicht`, `s4-proto`, `vollbau-0.8` | `babf914f…b5b5` | gleich |
| Fingerabdruck der Exporte 0.9 sowie `s3-x86-a4` und `s3-x86-b4` | `a63684ff…363d` | gleich |

**Funktionsprobe ohne die vier Ordner:** Die vier Ordner wurden nur in einem eigenen Mount-Namensraum (`unshare -m`) durch leere, schreibgeschützte tmpfs verdeckt, ohne sie zu löschen. Darin wurden geprüft:

| Prüfung | rc | Verweise auf die vier Ordner |
|---|---|---|
| `make -n` in `/opt/tvsmart/bau` | 0 | 0 |
| `make -n` in `/opt/tvsmart/bau-0.9-aarch64` | 0 | 0 |
| `make -n` in `/opt/tvsmart/vollbau-0.9-s3/s3-x86-a4` | 0 | 0 |
| Toolchain x86_64 (`x86_64-linux-gcc` 14.3.0) | aufrufbar | |
| Toolchain aarch64 (`aarch64-linux-gcc` 14.3.0) | aufrufbar | |

Nach dem Verlassen des Namensraums sind alle Ordner wieder sichtbar.

**Korrektur vom 2026-11-29:** Die Tabelle oben gilt für den Stand um 14:01Z. Die anschließende `make -n`-Probe war nicht vollständig lesend. Buildroot hat dabei in `bau`, `bau-0.9-aarch64` und `s3-x86-a4` je 9 erzeugte `.br2-external.*`-Dateien neu geschrieben. Einzelheiten stehen in `../../vollbau-0.9-r1/ERGEBNIS.md` Abschnitt 2.

**Speicher während Phase A:** Die vhdx ist unverändert 107.246.256.128 B groß. Archive und Prüfabbild lagen auf F: und E:, nicht in der vhdx.

## 7. Freigabeliste (Löschung noch NICHT genehmigt)

| absoluter Pfad | Archivort | SHA-256 des Archivs | belegt | Wiederherstellung |
|---|---|---|---|---|
| `/opt/tvsmart/vollbau-0.9-s3/s3-x86-a` | `F:\Projekte\TV-SMARTTV-archiv\vollbau-0.9-s3\s3-x86-a.tar.xz` | `caecedff07945a4e552918ff0c437498d9082cab6acc25a795fb0fc832f62b7e` | 12.416.392 KiB | Probe bestanden (Metadaten, Gruppen und Inhalt GLEICH) |
| `/opt/tvsmart/vollbau-0.9-s3/s3-x86-b` | `F:\Projekte\TV-SMARTTV-archiv\vollbau-0.9-s3\s3-x86-b.tar.xz` | `963636c10b618312645d1833445af6cfe9d47d5c9c261703830591ee0ddc43bc` | 12.416.324 KiB | Probe bestanden |
| `/opt/tvsmart/vollbau-0.9-s3/s3-arm-a3` | `F:\Projekte\TV-SMARTTV-archiv\vollbau-0.9-s3\s3-arm-a3.tar.xz` | `a42921614a4d1e4bd50b18b62806d8ef314e24be0826e7e421ece756f21010d6` | 6.885.576 KiB | Probe bestanden |
| `/opt/tvsmart/vollbau-0.9-s3/s3-arm-b3` | `F:\Projekte\TV-SMARTTV-archiv\vollbau-0.9-s3\s3-arm-b3.tar.xz` | `1a4816e110dd96c304e94f095cb2972a186bc27c5bb40d73ec49da66c0045669` | 6.885.568 KiB | Probe bestanden |

**Erwartete Speicherfreigabe:**
- Belegt sind 37.188.936 KiB, Hardlinks einmal gezählt. Davon bleiben die 701.030.812 B (etwa 0,7 GB) der 217 außen verlinkten Inoden erhalten.
- Im ext4 der vhdx werden damit **etwa 36,5 Mio. KiB frei, also rund 37,4 GB (34,8 GiB)**.
- Die vhdx-Datei auf E: schrumpft erst nach einer Kompaktierung. Diese braucht deine Windows-UAC-Bestätigung.
- Die tatsächlich freigegebene Menge wird nach dem Entfernen gemessen und nicht aus dieser Schätzung übernommen.

**Bleibt bestehen:**
- `s3-x86-a4` und `s3-x86-b4`
- alle aktiven Bauordner, `dl`, `buildroot`, die Exporte und die Schlüssel
- die Archive auf F:
