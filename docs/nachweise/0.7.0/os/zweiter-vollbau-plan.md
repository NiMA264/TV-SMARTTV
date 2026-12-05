# Zweiter Vollbau im selben Pfad: Speicher und Ablauf

Stand 2026-11-24. **Nur Untersuchung, kein Bau gestartet, nichts gelöscht oder verschoben.**

## Warum im selben Pfad

Buildroot sagt Reproduzierbarkeit nur für denselben Ausgabepfad zu. Belegt: Die Bauten
`/opt/tvsmart/bau` und `/opt/tvsmart/bau-2` unterscheiden sich in 10 Dateien, in die der Pfad
eingebettet ist. FFmpeg speichert seine configure-Zeile, alsa-lib füllt den entfernten RPATH mit `X` in
Pfadlänge. Ein anderer Pfad gleicher Länge hilft deshalb nicht: Bei FFmpeg steht der Pfad selbst im
Programm. Der Prüfbau muss also wieder unter `/opt/tvsmart/bau` laufen.

## Gemessene Belegung (ext4 in WSL, harte Links nur einmal gezählt)

| Stelle | allein | eigener Anteil |
|---|---|---|
| `bau` | 12 377 688 KB | – |
| `bau-2` | 12 378 276 KB | 11 861 524 KB (ohne das, was `bau` und `dl` schon belegen) |
| `dl` (Download-Zwischenspeicher) | 516 252 KB | wird von beiden Bauten über harte Links mitbenutzt |
| zusammen | 24 239 464 KB | ext4 belegt 25 751 340 KB, vhdx 26,14 GB |

In `bau-2` haben 335 Dateien mehrere Links: 292 in `legal-info/*sources`, 26 in `host-e2fsprogs`, der
Rest in `host/bin` und Hilfspaketen. 54 davon zeigen auf Dateien in `dl`, 207 teilen sich die Inode mit
`bau`. Der Download-Zwischenspeicher (`BR2_DL_DIR=/opt/tvsmart/dl`) wird also schon wiederverwendet. Ein
neuer Vollbau lädt nichts herunter und belegt nur seine eigenen Quell-, Objekt- und Ausgabedateien.
Die größten Anteile: Kernel 2,1 GB, Kernel-Header 1,75 GB, drei GCC-Stufen zusammen 4,1 GB.
ccache ist nicht eingeschaltet. Das ist gewollt, weil der Prüfbau keine Zwischenergebnisse eines
früheren Baus übernehmen darf.

**Spitzenbedarf eines frischen Vollbaus: rund 11,9 GB auf ext4.**

## Geprüfte Wege

| Weg | zusätzlicher Speicher | Bewertung |
|---|---|---|
| A. `bau` in `bau-1` umbenennen (`mv`, gleiches Dateisystem, kopiert nichts), frisch in `/opt/tvsmart/bau` bauen | ext4 +11,9 GB, vhdx auf etwa 38 GB | vollständiger Bau, alle Ordner bleiben erhalten; **erheblich über dem Rahmen**, Freigabe nötig |
| B. wie A, vorher `bau-2` als Archiv nach F: sichern (tar.gz, geschätzt 3–5 GB) und aus WSL entfernen | vhdx fast unverändert, F: +3–5 GB | spart den Zuwachs, entfernt aber einen Bauordner aus WSL; **Löschfreigabe nötig** |
| C. temporärer Bauordner auf F: (NTFS über `/mnt/f`) | 0 in WSL | **ungeeignet**: anderer Pfad, kein echtes Linux-Dateisystem (Groß-/Kleinschreibung, Rechte, harte Links), verstößt gegen die Vorgabe „Bauen auf Linux-Dateisystem“ |
| D. Paketordner während des Baus nach der Installation löschen | Spitze geschätzt 4–6 GB | **verworfen**: verändert den Bauablauf; spätere Pakete brauchen Kernel- und Toolchain-Ordner |
| E. nur Abbildschritt oder inkrementell neu bauen | gering | **zählt nicht** als zweiter Vollbau (schon belegt: bytegleich) |

Wichtig für A: Die vhdx wächst, schrumpft aber nicht von selbst, wenn später etwas gelöscht wird.
Verkleinern ginge nur über `wsl --manage TVSMART-Bau --set-sparse true` oder ein Kompaktieren der
vhdx. Beides ist eine Änderung der WSL-Konfiguration und braucht eine eigene Freigabe.

## Vorbereitet (ohne Bau)

- `os/bauhost/bauen.sh`: Mit `TVS_PRUEFBAU=1` wird nichts nach `dist/os/0.7.0` kopiert. Das
  abgenommene Abbild `0c4d433f…` bleibt dadurch unberührt (zusätzlich gesichert in
  `sicherung/os-0.7.0-vor-bau3/`).
- `os/bauhost/vergleiche.sh`: vergleicht jetzt vollständig: jede Datei in `images/`, Inhalt **und**
  Metadaten (Art, Rechte, Besitzer, Größe, Linkziel) aller 544 Einträge im Zielsystem sowie die
  Lizenzmanifeste. Exitcode 0 nur bei vollständiger Gleichheit. Probelauf `bau` gegen `bau-2`:
  Metadaten und Manifeste gleich; `disk.img`, `rootfs.ext2` und die 10 bekannten Dateien abweichend;
  Ergebnis ABWEICHUNGEN (erwartet).

## Ablauf nach Freigabe (Weg A)

1. Keine Abnahme, kein Emulator und kein Simulator aus diesem Projekt aktiv.
2. Freier Platz E: und F: prüfen; vhdx-Größe notieren.
3. `mv /opt/tvsmart/bau /opt/tvsmart/bau-1`. Rückweg: `mv` zurück.
4. `TVS_PRUEFBAU=1 sh os/bauhost/bauen.sh /opt/tvsmart/bau`, Dauer rund 75 min, Protokoll unter
   `docs/nachweise/0.7.0/os/bau/`.
5. `sh os/bauhost/vergleiche.sh /opt/tvsmart/bau-1 /opt/tvsmart/bau > …/vollbau-vergleich.txt`.
6. Erfolgreich nur, wenn das Ergebnis „VOLLSTAENDIG GLEICH“ lautet. Jede Abweichung wird mit
   Dateiliste dokumentiert und nicht als Erfolg gewertet.
7. Alle drei Ordner bleiben stehen. Ob und welcher später entfernt wird, entscheidet der Besitzer
   gesondert.
