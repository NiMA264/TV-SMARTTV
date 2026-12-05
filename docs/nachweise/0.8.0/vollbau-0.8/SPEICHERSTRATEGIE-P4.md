# Speicherstrategie für den reproduzierbaren Vollbau 0.8.0 (Stand 2026-11-26)

Alle Messungen nur lesend (`du`, `df`, `find`, `stat`, `fsutil`). **Nichts gelöscht, verschoben oder komprimiert.**

Neu angelegt wurde nur eine Kopie der abgenommenen Phase-4-Abbilder auf F: (`dist/sicherung/0.8.0-p4-cb2425b/`, 0,7 GB, mit `SHA256SUMS`, gegen die Quelle geprüft). Sonst hätte der nächste Bau sie überschrieben.

Rohdaten:

- `E:\DevTools\tvsmart-arbeit\p4b-speicher.txt`
- `E:\DevTools\tvsmart-arbeit\p4b-links.txt`

Einheiten: GB = 10⁹ Byte.

## Messung

| Posten | Wert | Anmerkung |
|---|---|---|
| `E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx`, Dateigröße | **53,45 GB** | dynamische VHDX ohne Sparse-Kennzeichen (`fsutil sparse queryflag`); maßgeblich für den Rahmen von 55 GB |
| Reserve bis 55 GB | 1,55 GB vor, **1,27 GB nach** den Läufen `abnahme-p4-03`/`-04` und `arm64-abnahme-p4-04` (vhdx dann 53,73 GB) | gemessener Zuwachs dieser drei Läufe 0,28 GB |
| ext4 in der Distribution | 56,80 GB belegt, 969 GB frei (virtuell 1081 GB) | `df` |
| `du -sx /` | 56,80 GB | |
| Unterschied zur vhdx | 3,35 GB | Blöcke, die ext4 als belegt führt, die aber nie beschrieben wurden; in der vhdx sind sie noch nicht angelegt. **Risiko:** Werden sie beschrieben, wächst die vhdx ohne neue Dateien. |
| `/opt/tvsmart/bau` (x86_64, inkrementell 0.8.0) | 12,72 GB | davon `build/` 11,30 GB, `host/` 0,73 GB, `legal-info/` 0,53 GB |
| `/opt/tvsmart/bau-aarch64` (ARM64, inkrementell 0.8.0) | 6,66 GB | davon `build/` 5,02 GB, `host/` 0,91 GB |
| `/opt/tvsmart/bau-1`, `bau-2` (Vollbauten 0.7.0) | 12,68 + 12,68 GB; **gemeinsam freigebbar 23,93 GB** | Vollbauten 0.7.0, Nachweis „vollständig gleich“ in `docs/nachweise/0.8.0/vollbau/` |
| `/opt/tvsmart/laeufe` (Schreibschichten aller Emulatorläufe) | **11,89 GB, ganz freigebbar** | keine Hardlinks. Die Schichten verweisen auf `dist/os/…/disk.img`, das inzwischen überschrieben ist. Als Arbeitsstand sind sie damit unbrauchbar. Die Nachweise der Läufe liegen auf F:. |
| Hardlinks | 258 Inoden mehrfach in `bau`, `bau-1`, `bau-2` (Werkzeugketten in `host/bin`) | 0,53 GB von `bau-1`/`bau-2` hängen an Links außerhalb und würden **nicht** frei |
| `/opt/tvsmart/dl` (Quellen) | 0,70 GB | bleibt |
| E: frei | **316,8 GB** von 439,3 GB | |
| F: frei | **1605,6 GB** von 4000,8 GB | |

### Testnachweise

| | Ort | gesichert |
|---|---|---|
| Protokolle, Konsolen, Fotos, Ton (außer Dauerlauf) | `docs/nachweise/0.8.0/` auf F:, 0,47 GB | in Git versioniert (2745 Dateien), lokal committet, **nicht** gepusht |
| Ton der 10-min-Dauerläufe (`abnahme-05`, `-06`, `-p4-01`, je ≈ 62 MB) | F: | **nur lokal**, per `.gitignore` ausgeschlossen |
| Abbilder Phase 3 und Phase 4 | `dist/sicherung/…` auf F: | **nur lokal**, mit SHA-256 (`dist/` ist nicht in Git) |
| Schreibschichten | in der vhdx auf E: | nicht gesichert; Wegwerfdaten (siehe oben) |
| Vollbauten 0.7.0 | in der vhdx auf E: | Prüfsummen in Git, die Bauordner selbst nur in der vhdx |

Es gibt keine Kopie außerhalb dieses Rechners. Ein Plattenausfall von F: verlöre Abbilder und nicht gepushte Nachweise.

## Bedarf eines reproduzierbaren Nachweises

Ein inkrementeller Bau zählt nicht. Nötig sind je Architektur zwei saubere Vollbauten in frischen Ordnern im selben Pfad.

| Schritt | Platz | Grundlage |
|---|---|---|
| x86_64 Vollbau (einer) | 12,7 GB Endstand + Zuschlag 0,5 GB = 13,2 GB | gemessen: `bau` 12,72 GB, `bau-1` 12,68 GB |
| ARM64 Vollbau (einer) | 6,7 GB + 0,5 GB = 7,2 GB | gemessen: `bau-aarch64` 6,66 GB |
| zwei je Architektur | 40,8 GB | |
| Abnahmelauf je Architektur auf dem reproduzierten Abbild | 0,45 + 0,8 GB | gemessen: `abnahme-p4-01` 434 MiB, `arm64-abnahme-p4-03` 787 MiB |
| unbeschriebene Blöcke (Risiko oben) | bis 3,35 GB | |
| **Spitzenbedarf zusätzlich** | **etwa 45,4 GB** | |

Der Zuschlag von 0,5 GB für Zwischenstände (genimage, Lizenzarchiv) ist **geschätzt, nicht gemessen**. Der erste Vollbau zeichnet deshalb alle 30 s die Größe der vhdx auf. Ein Wächter bricht ihn ab, bevor der Rahmen erreicht ist. Er beendet dabei nur den eigenen Bau.

## Option A: Archivieren und kontrolliert bereinigen (Rahmen bleibt 55 GB)

1. **Archivieren nach F:**
   - `bau-1`, `bau-2` und `laeufe` als **unkomprimierte** tar-Archive unter `F:\Archiv\TV-SMARTTV\wsl-0.8\`
   - je Archiv eine Liste mit SHA-256 jeder Datei und dem Hash des Archivs
   - Platz auf F: etwa 36 GB
2. **Prüfen:**
   - Archiv vollständig zurücklesen und gegen die Liste vergleichen
   - erst bei „vollständig gleich“ weiter
3. **Entfernen in der Distribution:** nur diese drei Ordner, nur nach deiner zweiten Freigabe. Danach sind in ext4 35,8 GB frei.
4. **vhdx verkleinern.** Gelöschte Dateien verkleinern die vhdx nicht von selbst. ext4 kann für neue Dateien auch bisher unbenutzte Bereiche wählen; dann wüchse die vhdx trotz freiem Platz über 55 GB. Deshalb verpflichtend:
   - `fstrim -v /` in der Distribution.
   - Danach `wsl --terminate TVSMART-Bau`; das beendet nur diese Distribution.
   - Dann das Verkleinern der vhdx. Das braucht Administratorrechte: entweder `Optimize-VHD -Mode Full` (Hyper-V-Modul) oder `diskpart` mit `select vdisk file=…` und `compact vdisk`. Das führst du selbst aus. Ich gebe Administratorrechte nicht frei und nutze sie nicht.
   - Alternative ohne Administrator: `wsl --manage TVSMART-Bau --set-sparse true`. Das ist eine Änderung der WSL-Einstellung und braucht deine Freigabe; danach gibt `fstrim` den Platz an E: zurück.
5. **Erwarteter Zustand:** vhdx etwa 17–18 GB, also etwa 37 GB Raum bis 55 GB.
6. **Ablauf des Nachweises im Rahmen:**
   - x86_64 Vollbau 1 und 2 (26,4 GB), vergleichen, dokumentieren
   - dann Vollbau 1 archivieren und entfernen (dritte Freigabe)
   - dann ARM64 Vollbau 1 und 2 (14,4 GB)
   - Spitze etwa 18 + 26,4 + 0,5 = 45 GB, Reserve 10 GB
7. **Folgen:**
   - Kein Datenverlust; alles bleibt auf F: archiviert.
   - Drei getrennte Freigaben sind nötig.
   - Etwa 1–2 h für Archiv und Prüfung.
   - Die Verkleinerung braucht Administratorrechte oder eine geänderte WSL-Einstellung.
   - `bau-1`/`bau-2` stehen danach nur als Archiv zur Verfügung. Die Prüfsummen bleiben in Git.

## Option B: WSL-Kapazität erweitern (nichts wird gelöscht)

1. **Neuer Rahmen** = Spitzenbedarf + mindestens 15 GB Reserve:
   - 53,45 GB heute
   - + 45,4 GB Spitzenbedarf
   - = 98,9 GB
   - + 15 GB = 113,9 GB, **gerundet 115 GB**
2. **Technisch nichts zu ändern:** Das Dateisystem ist virtuell 1081 GB groß; der Rahmen ist eine Regel des Projekts. Der Speicherwächter in `werkzeuge/os-abnahme.mjs` liest ihn aus `TVS_RAHMEN_GB`. Der Bauwächter bekäme denselben Wert.
3. **E: danach:** höchstens 115 − 53,45 = 61,6 GB mehr belegt, E: behält mindestens **255 GB** frei.
4. **Ablauf:**
   - x86_64 und ARM64 je zwei Vollbauten
   - der vorhandene inkrementelle Ordner wird umbenannt (`mv`, gleiches Dateisystem, kein Kopieren, nichts gelöscht)
   - Vergleich mit `vergleiche.sh`, dann je ein Abnahmelauf auf dem reproduzierten Abbild
5. **Folgen:**
   - Kein Eingriff in Daten.
   - Eine einzige Freigabe genügt.
   - Die vhdx bleibt danach groß (etwa 100 GB) und wird nicht von selbst kleiner.

## Vergleich

| | Option A | Option B |
|---|---|---|
| Rahmen | 55 GB bleibt | 115 GB |
| Belegung E: danach | etwa 45 GB in der Spitze | etwa 100 GB in der Spitze |
| Belegung F: zusätzlich | etwa 36 GB Archiv | 0 |
| Löschen in der Distribution | ja, nach Archiv und Prüfung | nein |
| Administratorrechte / WSL-Einstellung | ja (Verkleinern) | nein |
| Freigaben | drei | eine |
| Risiko | Fehler beim Archivieren (abgefangen durch Rücklesen); vergessenes Verkleinern führt zum Überschreiten des Rahmens | E: wird stärker belegt |
| Zeit bis zum Vollbau | + 1–2 h | sofort |

**Empfehlung:** Option B, weil nichts gelöscht wird und der Ablauf einfacher ist. Option A ist die richtige Wahl, wenn der Rahmen von 55 GB bindend bleiben soll.

Beides erst nach deiner Freigabe. Bis dahin: keine speicherintensiven Bauten, keine Löschung.
