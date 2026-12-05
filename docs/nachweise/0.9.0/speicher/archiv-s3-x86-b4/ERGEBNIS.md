# Archivierung von `s3-x86-b4` (Speicherengpass vor Phase C), 2026-11-29

**Freigabe:** „Ja, b4 archivieren“ sowie „Entscheidung zum Speicherengpass vor Phase C: Option A“.

**Ergebnis:**
- Das Archiv ist vollständig geprüft, die Wiederherstellungsprobe ist bestanden.
- Die aktive Umgebung ist unverändert. Diesmal war die Prüfung durchgehend lesend, ohne `make`.
- **Gelöscht ist nichts.** Die Löschung braucht eine gesonderte Freigabe.
- Das Verfahren ist dasselbe wie in `../archiv-vollbau-0.9-s3/`. Skripte: `ab4-inventar.sh`, `../archiv-vollbau-0.9-s3/as3-archivieren.sh` (Aufruf mit `s3-x86-b4`) und `ab4-umgebung.sh`.

## 1. Inventar (`archiv-b4-inventar.txt`)

| Punkt | Wert |
|---|---|
| absoluter Pfad | `/opt/tvsmart/vollbau-0.9-s3/s3-x86-b4` (Bau aus `fd806d0`, R1-Lauf 4) |
| belegt (du -sk) | 12.417.068 KiB |
| Dateien | 762.953 |
| Ordner | 40.626 |
| Symlinks | 1.351 |
| Mehrfach-Links | 336 |
| setuid/sgid/sticky | 29 |
| nicht root | 446.534 |
| Sonderdateien | 0 |
| Mountpunkte | 0 |
| absolute Symlinks nach außen | 0 |
| Verweise von außen (Symlinks, Konfiguration, `s3-x86-a4`) | keine |
| Benutzung durch Prozesse | keine |

**Dateiliste und Symlinks:** `E:\DevTools\tvsmart-arbeit\archiv-b4\s3-x86-b4.dateiliste` und `.symlinks`. Sie liegen wegen ihrer Größe nicht im Repo. Vollständig enthalten sind sie außerdem in `s3-x86-b4.original.meta` auf F:.

**Hardlinks nach außen:** 208 Inoden mit zusammen 530.335.542 B haben auch Links außerhalb des Ordners (`hardlinks-nach-aussen.txt`). Die Gegenstücke liegen hier:
- `dl`
- `buildroot-2026.02.3`
- `legal-info` von `bau`, `bau-aarch64` und `bau-0.9-aarch64`
- `s3-x86-a4`

## 2. Archiv, Prüfung, Wiederherstellungsprobe (`archiv-b4-lauf.txt`)

| Punkt | Ergebnis |
|---|---|
| Archiv | `F:\Projekte\TV-SMARTTV-archiv\vollbau-0.9-s3\s3-x86-b4.tar.xz`, 2.338.019.584 B |
| SHA-256 | `e063574117ef4c5b1b712ce5cf80c9659f8cab7eea2f150f2dceada5ad9ed5ff`, unter Windows nachgerechnet: gleich |
| tar/xz | 0/0 |
| `xz -t` | 0 |
| `tar --compare` gegen Original | 0, 0 Zeilen |
| Probe auf eigenem ext4-Prüfabbild (E:) | Entpacken 0/0. Metadaten GLEICH, Hardlink-Gruppen GLEICH, Inhalt jeder Datei GLEICH. Das Prüfabbild ist danach entfernt. |

## 3. Umgebung vorher und nachher (`archiv-b4-umgebung-*.txt`, `../../vollbau-0.9-r1/nach-kompakt-r1.sh`)

| Prüfwert | vorher | nachher |
|---|---|---|
| Gegenstücke der 208 Inoden | `288c4749…377a` | gleich |
| `dl` | `2156b7c4…d3cc` | gleich |
| aktive Ordner (alt) | `f35f9778…f4c` | gleich |
| Exporte 0.9 einschließlich `459ef7c` sowie `s3-x86-a4` | `6def0c5f…0c23` | gleich |
| Toolchains x86_64 und aarch64 (Version, Testprogramm übersetzt) | | in Ordnung, keine ext4-Fehler |

## 4. Freigabeliste (Löschung noch NICHT genehmigt)

| absoluter Pfad | Archivort | SHA-256 | Wiederherstellung |
|---|---|---|---|
| `/opt/tvsmart/vollbau-0.9-s3/s3-x86-b4` | `F:\Projekte\TV-SMARTTV-archiv\vollbau-0.9-s3\s3-x86-b4.tar.xz` | `e063574117ef4c5b1b712ce5cf80c9659f8cab7eea2f150f2dceada5ad9ed5ff` | Probe bestanden |

**Zu erwartender Speichergewinn im Linux-Dateisystem:**
- Gemessen: a4 und b4 zusammen belegen 24.315.732 KiB, a4 allein 12.417.032 KiB. Der Unterschied beträgt **11.898.700 KiB, also 12,18 GB**.
- Gegenprobe: 12.417.068 KiB abzüglich der 0,53 GB, die über Hardlinks nach außen geteilt sind.

**VHDX:**
- Die VHDX-Datei auf E: (jetzt 72.236.400.640 B) schrumpft erst nach einer weiteren Kompaktierung, für die eine UAC-Bestätigung nötig ist.
- Ohne Kompaktierung kann ext4 die frei gewordenen Blöcke wiederverwenden. Das ist aber nicht zugesichert und wird deshalb in der konservativen Rechnung nicht angesetzt.

## 5. Verbleibender Speicherbedarf für Phase C

Rechnung wie in `../../vollbau-0.9-r1/ERGEBNIS.md` Abschnitt 5. Die Abnahmen für das Release 0.9.0-beta.1 sind mit 2 statt 1 GB angesetzt.

| Posten | ohne Löschung | Löschung + Kompaktierung | Löschung ohne Kompaktierung |
|---|---|---|---|
| Startwert vhdx | 72,24 | ≈ 60,06 | 72,24 |
| 4 Vollbauten (Maximum) | 37,44 | 37,44 | 37,44 |
| Zwischenschritte | 2,00 | 2,00 | 2,00 |
| Abnahmen im Emulator | 2,00 | 2,00 | 2,00 |
| Zuschlag 10 % auf die Bauten | 3,74 | 3,74 | 3,74 |
| **Spitzenbedarf** | **117,42** | **≈ 105,24** | **117,42** (konservativ) |
| unter dem Wächter von 113 GB? | nein | **ja, ≈ 7,8 GB Abstand** | nicht zugesichert |

**Folge:** Phase C kann nur nach Löschung **und** erneuter Kompaktierung konservativ unter dem Wächter starten.
