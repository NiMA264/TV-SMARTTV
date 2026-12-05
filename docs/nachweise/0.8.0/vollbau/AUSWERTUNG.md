# Zweiter vollständiger Build 0.7.0 im selben Pfad: VOLLSTÄNDIG GLEICH (2026-11-25)

Freigabe: „Zweiter vollständiger Build – freigegeben“. Weg A aus
`docs/nachweise/0.7.0/os/zweiter-vollbau-plan.md`. Es wurde nichts gelöscht.

## Ablauf (`ablauf.txt`)

1. Vorprüfung:
   - Kein Bau und kein QEMU aktiv, genug Platz.
   - Alle Quelldateien der Oberfläche sind gleich der Quellkopie im alten Bau (19 Einträge gibt es nur
     im Bau; das sind Bauausgaben).
   - `.config` ist gleich der frischen defconfig, bis auf eine Zeile (s. u.).
2. `mv /opt/tvsmart/bau /opt/tvsmart/bau-1`. Gleiches Dateisystem, nichts kopiert. Rückweg: `mv` zurück.
3. `TVS_PRUEFBAU=1 sh os/bauhost/bauen.sh /opt/tvsmart/bau`. Frischer, leerer Ausgabeordner, kein
   ccache. Nur der Download-Zwischenspeicher `dl` (Quellarchive) wird mitbenutzt. Dauer 2 934 s.
   `dist/os/0.7.0` blieb unberührt.
4. `sh os/bauhost/vergleiche.sh /opt/tvsmart/bau-1 /opt/tvsmart/bau` → `vollbau-vergleich.txt`.

Zwei vorherige Startversuche brachen in der Vorprüfung ab, bevor etwas verschoben wurde
(`ablauf-versuch1-…`, `ablauf-versuch2-…`). Die Prüfungen waren zu streng: Bauausgaben wurden als
Quellabweichung gewertet, und der Git-Kennwert stand mit in `.config`. Den ersten Start verhinderte
außerdem eine WSL-Zeitüberschreitung (CreateVm/ERROR_TIMEOUT) unter fremder Last. Daran wurde nichts
geändert; später ging der Start durch.

## Ergebnis

| Prüfung | Ergebnis |
|---|---|
| alle 7 Dateien in `images/` (SHA-256) | gleich; `disk.img` = `0c4d433f…`, das abgenommene Abbild 0.7.0 |
| Zielsystem, Inhalt | 166 / 166 Dateien gleich |
| Zielsystem, Metadaten (Art, Rechte, Besitzer, Größe, Linkziel) | 544 / 544 Einträge gleich |
| Lizenzmanifeste `manifest.csv`, `host-manifest.csv` | gleich |
| Gesamt | **VOLLSTAENDIG GLEICH**, Exitcode 0 |

Damit ist die Reproduzierbarkeit von 0.7.0 für denselben Ausgabepfad nachgewiesen. Es war ein echter
zweiter Vollbau, weder inkrementell noch nur der Abbildschritt.

Offene Abweichung, dokumentiert und nicht als gleich gewertet: Die Eingabe
`BR2_EXTERNAL_TVSMART_VERSION` stammt aus `git describe` und lautete beim ersten Bau `-geb33507-dirty`,
jetzt `-gfac25d3`. Sie lässt sich nicht nachstellen. In keinem Artefakt hat sie eine Spur hinterlassen,
denn alle Abbilder und Inhalte sind gleich. Die OS-Quellen sind seit 6d85ecb unverändert
(`git log -- os/br2-external os/oberflaeche`).

Weiterhin offen ist die Pfadunabhängigkeit (Planung 0.3): Bei anderem Pfad (`bau-2`) unterscheiden sich
weiterhin 10 Dateien.

## Speicher

| | vorher | nachher |
|---|---|---|
| `ext4.vhdx` (E:) | 26,14 GB | 37,80 GB (+11,66 GB) |
| ext4 belegt | 25,75 GB | 37,61 GB |
| neuer Bauordner `/opt/tvsmart/bau` | – | 12,38 GB (11,86 GB eigener Anteil) |
| E: frei | 353,4 GB | 316,5 GB (Rückgang auch durch fremde Prozesse auf E:) |

Freigegebener Rahmen für die WSL-Distribution: 55 GB. Belegt sind 37,8 GB. Jetzt bestehen drei
Bauordner: `bau-1` (Erstbau), `bau` (Prüfbau), `bau-2` (anderer Pfad). Ob einer entfernt wird,
entscheidet der Besitzer. Die vhdx schrumpft dabei nicht von selbst.

Bauprotokoll: `bau-20261124T233607Z.log.gz` (13,5 MB roh, 0,7 MB gepackt; Prüfsumme des Rohprotokolls
daneben; Entpacken und Vergleich geprüft).
