# Archivierung abgeschlossener Bauordner nach F: (Stand 2026-11-27)

Auftrag: „Speicherbereinigung, Reproduzierbarkeit und weitere Entwicklung“, P0, Möglichkeit A.

**Freigegeben war zunächst nur die Vorbereitung und Prüfung (Abschnitte 1–6).** Das Entfernen der sieben Originale erfolgte danach mit gesonderter Freigabe (Abschnitt 7).

## Ergebnis in Kürze

| Punkt | Ergebnis |
|---|---|
| Sicherungen | 7 Bauordner als tar auf F:, zusammen 72 400 076 800 Bytes |
| Archiv gegen Original | **alle 7 gleich**: Inhalt (sha256), Typ, Modus, uid/gid, Größe, mtime in ns, Symlinkziele, Hardlink-Gruppen, xattrs |
| Wiederherstellungsprobe | `vollbau-0.8/arm-a` in ein eigenes ext4-Abbild auf F: entpackt, **gleich Original** (286 053 Einträge) |
| aktive Ordner | Fingerabdruck vorher = nachher `c598c528…0fcdc2`, also unverändert |
| Entwicklungsumgebung | `npm test` 378/378 bestanden; `versionen.sh` und beide Ziel-Toolchains laufen (siehe unten) |
| Fehler im Lauf | `ende FEHLER=0` |
| **frei werdend nach Löschung** | **72 959 172 608 Bytes** belegte ext4-Blöcke (gemessen, siehe Gewinnrechnung) |
| **tatsächlicher Gewinn** | in der ext4 **72 959 172 608 Bytes**; vhdx-Datei nach Kompaktierung **111 755 132 928 → 40 051 408 896 Bytes** (Abschnitt 8) |
| Stand | **abgeschlossen** |

## 1. Inventar `/opt/tvsmart`

Scheinbare Größen (`du -sb`). Rohdaten: `inventar.txt`, `inventar2.txt`.

| Ordner | Bytes | Zweck | Einstufung |
|---|---|---|---|
| bau | 10 631 243 695 | x86-Arbeitsbau 0.8.0 | **aktiv** (Medienquelle von `bauen.sh`, `einheit.sh`, Vorgabe in `bau.mjs`) |
| bau-aarch64 | 6 113 750 056 | ARM-Arbeitsbau | **aktiv** (`update-paket.sh`, `qemu-lauf-aarch64.sh`, Vorgabe in `bau.mjs`) |
| bau-0.9-aarch64 | 6 255 710 048 | ARM-Härtung 0.9 (`arm64-h-02`) | **aktiv** |
| dl | 700 628 074 | Download-Cache aller Bauten (`BR2_DL_DIR`) | **aktiv, gemeinsam** |
| buildroot-2026.02.3 | 23 456 829 | Buildroot-Quellbaum | **aktiv, gemeinsam** |
| quellen, quelle-0.8.0-* | 60 875 683 | Git-Exporte für Vollbauten | bleiben (Nachweis R1) |
| schluessel | 8 264 | Testschlüssel | bleibt |
| ansicht | 194 673 221 | Sichtprüfung | bleibt |
| laeufe | 17 079 664 664 | 50 Abnahmeläufe | bleibt (Nachweise, keine Bauordner) |
| vollbau-0.8/x86-1 | 9 743 780 042 | gescheiterter Repro-Bau 27.11. (post-build.sh „Permission denied“, kein `disk.img`) | Kandidat |
| vollbau-0.8/x86-a, x86-b | je 10 628 303 9xx | Repro-Paar x86 0.8.0, ausgewertet in `docs/nachweise/0.8.0/vollbau-0.8/ERGEBNIS.md` | Kandidat |
| vollbau-0.8/arm-a, arm-b | je 6 115 354 7xx | Repro-Paar ARM 0.8.0, ebenso | Kandidat |
| bau-1, bau-2 | je 10 486 xxx xxx | fertige Altbauten vom 23.11. mit `legal-info` | Kandidat |

Es laufen keine Prozesse mit Pfaden unter `/opt/tvsmart`.

## 2. Abhängigkeiten

- Alle `.config` nutzen `BR2_DL_DIR=/opt/tvsmart/dl` und einen Host-Ordner im eigenen Bauordner. Die Kandidaten haben also keine eigene Toolchain, auf die ein aktiver Ordner zugreift.
- `bau-1` hat 5 Symlinks **nach** `/opt/tvsmart/bau` (u. a. `staging`). Diese Richtung ist unkritisch: Beim Löschen von `bau-1` verschwinden nur die Links.
- Verweise **auf** Kandidaten (`verweise.txt`):
  - 0 Dateien in bau, bau-aarch64, bau-0.9-aarch64, buildroot, dl, quellen
  - 0 Symlinks aus aktiven Ordnern
  - Treffer nur in Kommentaren (`os/bauhost/vergleiche.sh`, `werkzeuge/bau.mjs`) und in alten Bauprotokollen der Quell-Exporte
- Hardlinks: Kandidaten teilen 217 Dateien mit 701 526 016 Bytes mit anderen Ordnern (`dl`, `buildroot-2026.02.3`). Diese Blöcke bleiben beim Löschen belegt und sind in der Gewinnrechnung **nicht** enthalten. Die Hardlinks in den aktiven Ordnern bleiben intakt.

## 3. Sicherung und Prüfung

Ziel: `F:\Projekte\TV-SMARTTV-archiv\bauordner-2026-11-27\` (außerhalb des Repositorys). Werkzeuge: `archiv-lauf.sh`, `manifest.py`; Protokoll: `protokoll.txt`.

Verfahren je Ordner:

1. Manifest des Originals per `lstat` und sha256 (`NAME.orig.manifest`).
2. `tar --format=posix --numeric-owner --xattrs --acls`, unkomprimiert.
3. Manifest aus dem Archiv per Datenstrom, ohne Entpacken; sha256 der tar-Datei im selben Durchgang (`NAME.tar.manifest`).
4. Zeilenweiser Mengenvergleich beider Manifeste.

| Ordner | belegt (du) | Dateien | Ordner | Symlinks | HL-Gruppen | tar Bytes | Vergleich | sha256 der tar-Datei |
|---|---|---|---|---|---|---|---|---|
| vollbau-0.8/x86-1 | 12 074 397 696 | 762 514 | 40 478 | 1 349 | 17 | 11 179 264 000 | 804 358 = 804 358, gleich | `a4a12936…a5550b27` |
| vollbau-0.8/x86-a | 12 711 837 696 | 762 953 | 40 626 | 1 351 | 101 | 12 064 778 240 | 805 031 = 805 031, gleich | `c8bec4f2…db13b89d` |
| vollbau-0.8/x86-b | 12 711 866 368 | 762 953 | 40 626 | 1 351 | 101 | 12 064 778 240 | 805 031 = 805 031, gleich | `40df3e64…0929ee4f` |
| vollbau-0.8/arm-a | 6 659 850 240 | 264 444 | 20 673 | 918 | 18 | 6 625 525 760 | 286 053 = 286 053, gleich | `a98117d4…bd21441` |
| vollbau-0.8/arm-b | 6 659 829 760 | 264 444 | 20 673 | 918 | 18 | 6 625 525 760 | 286 053 = 286 053, gleich | `0ef68da3…de714d9` |
| bau-1 | 12 674 752 512 | 761 631 | 40 297 | 1 336 | 101 | 11 919 749 120 | 803 365 = 803 365, gleich | `d3621012…9a9bb01` |
| bau-2 | 12 675 354 624 | 761 627 | 40 297 | 1 336 | 101 | 11 920 455 680 | 803 361 = 803 361, gleich | `81bcd684…8a9395` |

Die vollständigen Prüfsummen stehen in `tar.sha256` und auf F: neben den Archiven.

**Wiederherstellungsprobe:** `vollbau-0.8_arm-a.tar` wurde in ein loop-eingehängtes ext4-Abbild auf F: (`wiederherstellung.ext4`, nicht in `/opt/tvsmart`) entpackt und das Ergebnis erneut per `lstat` gegen das Originalmanifest verglichen: Inhalt, Modus, Besitzer, mtime in ns, Symlinks, Hardlinks und xattrs sind gleich. Das Abbild ist wieder ausgehängt. Es liegt noch auf F: (7 949 254 656 Bytes) und kann als eigene Probedatei entfernt werden.

## 4. Nachweis der Umgebung nach der Archivierung

- Fingerabdruck aller aktiven Ordner (Pfad, Typ, Modus, Größe, mtime, Inode) vor und nach dem Lauf: gleich.
- `npm test`: 378 Tests, 378 bestanden.
- `os/bauhost/versionen.sh`: Debian 13, Kernel 6.18.58.1, gcc 14.2, qemu 10.0.13, python3 3.13.5 und die übrigen Pakete wie bisher.
- Ziel-Toolchains: `bau/host/.../x86_64-buildroot-linux-musl-gcc` 14.3.0 (Buildroot 2026.02.3) und `bau-aarch64` bzw. `bau-0.9-aarch64` mit `aarch64-linux-gcc` 14.3.0 starten.
- Kein Bau und keine Abnahme wurde dafür gestartet.

## 5. Gewinnrechnung

`manifest.py gewinn` zählt die belegten Blöcke aller Inoden, deren sämtliche Links in der Kandidatenmenge liegen:

- **frei werdend: 72 959 172 608 Bytes**
- weiter belegt, weil mit `dl` oder `buildroot` geteilt: 701 526 016 Bytes (217 Dateien)

Die Summe der `du`-Werte je Ordner (76 167 888 896) ist höher, weil `du` je Aufruf zählt und gemeinsame Hardlinks dabei mitzählt.

**Wichtig für den tatsächlichen Gewinn:**

- Die vhdx ist eine nicht sparse Datei. Der Wächter misst ihre Länge (jetzt 111 757 230 080 Bytes).
- Das Löschen in der ext4 gibt die Blöcke nur **innerhalb** der Distribution frei. Die Datei auf E: wird dadurch nicht kleiner.
- Eine messbare Verkleinerung braucht danach `fstrim -v /` in der Distribution und eine Kompaktierung von außen bei beendeter WSL. Möglich sind `Optimize-VHD -Mode Full` (Hyper-V-Modul vorhanden) oder `diskpart` mit `compact vdisk`; beides braucht Administratorrechte, die diese Sitzung nicht hat. Das muss der Nutzer ausführen.
- Wie klein die vhdx danach wird, ist **nicht gemessen**. Erwartet wird höchstens die oben genannte Größenordnung.
- Ohne Kompaktierung werden die freien Blöcke von neuen Bauten wiederverwendet. Ob die vhdx dabei trotzdem wächst, hängt davon ab, welche Blöcke ext4 vergibt; das ist nicht nachgewiesen. Deshalb ist die Kompaktierung der sichere Weg, um wieder unter den Wächter zu kommen.

## 6. Exakte Liste der danach entfernbaren Originalverzeichnisse

Erst nach **gesonderter Freigabe** anhand dieser Liste, einzeln je Pfad, kein Platzhalter:

1. `/opt/tvsmart/vollbau-0.8/x86-1`
2. `/opt/tvsmart/vollbau-0.8/x86-a`
3. `/opt/tvsmart/vollbau-0.8/x86-b`
4. `/opt/tvsmart/vollbau-0.8/arm-a`
5. `/opt/tvsmart/vollbau-0.8/arm-b`
6. `/opt/tvsmart/bau-1`
7. `/opt/tvsmart/bau-2`

Nicht auf der Liste und bleiben: `bau`, `bau-aarch64`, `bau-0.9-aarch64`, `dl`, `buildroot-2026.02.3`, `quellen`, `quelle-0.8.0-*`, `schluessel`, `ansicht`, `laeufe` sowie der dann leere Ordner `/opt/tvsmart/vollbau-0.8` mit seinen Protokoll- und JSON-Dateien, falls vorhanden.

Vorgesehener Ablauf nach Freigabe:

1. Unmittelbar vorher prüfen, ob die Archive auf F: noch vorhanden sind und `sha256sum -c tar.sha256` besteht.
2. Je Pfad einzeln `rm -rf --one-file-system <Pfad>`.
3. Fingerabdruck der aktiven Ordner und `npm test` wiederholen.
4. `fstrim -v /`.
5. Kompaktierung durch den Nutzer mit Administratorrechten, danach die vhdx-Größe messen.

## 7. Entfernen nach Freigabe (2026-11-27, 19:47–20:46 UTC)

Freigabe des Nutzers im Chat: „Ja, alle sieben“. Werkzeug: `loesch-lauf.sh`, Protokoll: `loeschung-protokoll.txt`.

| Schritt | Ergebnis |
|---|---|
| Archivprüfung unmittelbar vorher (`sha256sum -c tar.sha256`) | alle 7 OK |
| Entfernen, einzeln je Pfad (`rm -rf --one-file-system`) | alle 7 entfernt, Exit 0; `/opt/tvsmart/vollbau-0.8` ist jetzt leer und bleibt bestehen |
| Fingerabdruck aktive Ordner vorher / nachher | gleich (`c598c528…0fcdc2`) |
| ext4 belegt vorher → nachher | 117 014 364 160 → 44 055 191 552, **frei geworden 72 959 172 608 Bytes**, genau wie in der Gewinnrechnung |
| `fstrim -v /` | Exit 0, 953,4 GiB gemeldet (gesamter freier Bereich) |
| vhdx-Länge vorher → nachher | 111 757 230 080 → 111 756 181 504 Bytes, also nur 1 048 576 kleiner |
| `npm test` danach | 378 von 378 bestanden |
| Ziel-Toolchains danach | x86_64 und aarch64 gcc 14.3.0 starten |

**Stand:** Innerhalb der Distribution sind 73,0 GB frei. Die Datei auf E: ist noch nicht kleiner, weil die vhdx nicht sparse ist. Die Kompaktierung mit Administratorrechten durch den Nutzer steht aus (siehe Abschnitt 5).

## 8. Kompaktierung und Nachprüfung (2026-11-27, 22:00–22:40 Ortszeit)

Ein erster Versuch des Nutzers hinterließ keine Spur: Die Datei blieb gleich groß, und im Ereignisprotokoll `Microsoft-Windows-VHDMP-Operational` gab es nach 21:48:59 keinen Zugriff. Daraufhin lief `kompaktieren.ps1` erhöht. Die Benutzerkontensteuerung hat der Nutzer selbst bestätigt. Das Skript prüft vorher, dass TVSMART-Bau gestoppt ist, und betrifft nur diese eine Datei. Protokoll: `kompaktieren-protokoll.txt`.

| Messgröße | vorher | nachher |
|---|---|---|
| vhdx-Datei `E:\DevTools\wsl\TVSMART-Bau\ext4.vhdx` | 111 757 230 080 (vor dem Entfernen) bzw. 111 755 132 928 (vor der Kompaktierung) | **40 051 408 896** direkt nach `Optimize-VHD -Mode Full` (Ergebnis „ok“) |
| tatsächlicher Gewinn auf E: | | **71 703 724 032 Bytes** gegenüber dem Stand vor der Kompaktierung |
| ext4 belegt / frei | 117 014 364 160 / 909 094 457 344 | 44 063 580 160 / 982 045 241 344 |
| Abstand zum Wächter (113 GB) | 1,24 GB | etwa 72,9 GB |

Nach dem Start von WSL für die Prüfungen liegt die Datei bei 40 084 963 328 Bytes.

Nachprüfung (`nachpruefung.sh`, Ausgabe `nachpruefung.txt`; nur lesend):

| Prüfung | Ergebnis |
|---|---|
| Zustand laut `tune2fs` | `clean`, keine Fehlerzähler |
| Kernelmeldungen zu ext4- und E/A-Fehlern | 0 |
| `e2fsck -fn` am eingehängten System | Exit 0. Gemeldet sind nur der Freizähler der Inoden (2 Abweichungen) und die Markierung `orphan_present`. Beides ist bei einem eingehängten, beschriebenen Dateisystem üblich und zählt bei e2fsck nicht als Fehler. |
| Lesetest aller Dateien in bau, bau-aarch64, bau-0.9-aarch64, dl, buildroot | 1 307 473 Dateien vollständig gelesen, ohne Fehler |
| Fingerabdruck der aktiven Ordner | `c598c528…0fcdc2`, unverändert seit Beginn |
| Toolchains | x86_64-musl-gcc 14.3.0 und aarch64-linux-gcc 14.3.0 übersetzen ein Testprogramm zu ELF x86-64 bzw. ELF aarch64 |
| `npm test` | 378 von 378 bestanden |

Archive und Wiederherstellungsabbild auf F: blieben unverändert.

**Die Speicherbereinigung ist damit abgeschlossen.**

## Dateien

| Datei | Inhalt |
|---|---|
| `protokoll.txt` | vollständiges Protokoll des Laufs |
| `tar.sha256` | Prüfsummen der sieben Archive |
| `loesch-lauf.sh`, `loeschung-protokoll.txt` | Entfernen nach Freigabe |
| `kompaktieren.ps1`, `kompaktieren-protokoll.txt` | Kompaktierung der vhdx |
| `nachpruefung.sh`, `nachpruefung.txt` | Dateisystem, Lesetest, Fingerabdruck, Toolchains |
| `archiv-lauf.sh`, `manifest.py` | Werkzeuge des Laufs |
| `verweise.sh`, `verweise.txt` | Suche nach Verweisen auf die Kandidaten |
| `inventar.txt`, `inventar2.txt` | Inventar und Abhängigkeiten |

Die Manifeste (je 50–150 MB) liegen nur auf F: neben den Archiven.
