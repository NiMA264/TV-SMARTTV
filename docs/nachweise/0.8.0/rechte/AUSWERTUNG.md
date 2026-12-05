# Projektrechte: Ausführung nach bedingter Freigabe (2026-11-24)

Freigabe: „Projektrechte – bedingte Freigabe“. Bedingungen und wie sie erfüllt wurden:

| Bedingung | Nachweis |
|---|---|
| eigenes Konto und alle Werkzeuge behalten Zugriff | Marko bekommt vor jeder Entfernung ausdrücklich `(OI)(CI)F`; danach geprüft: Git, Node, Schreiben, WSL (`/mnt/f` lesen und schreiben), adb 1.0.41, Emulator 37.3.10, `npm test` 307/307, webOS 6.0 und 26 je 83/0 bzw. 85/0 (AppContainer-Profil weiter nutzbar) |
| bestehende ACLs vollständig gesichert | `sicherung/rechte/acl-voll-vorher.txt` (`icacls /save /T`, 54 029 Objekte, 22,4 MB) und Wurzelauszug |
| Rückweg funktioniert | an einem Probeordner mit demselben Code geprüft, siehe unten |
| kein Ausschluss des eigenen Kontos | Marko ist Besitzer aller Objekte (darf die DACL immer ändern) und hat zusätzlich ausdrücklich Vollzugriff; Skript bricht bei falschem Konto ab |
| nur der Projektbereich | Ziel fest `F:\Projekte\TV-SMARTTV`; `F:\`, `F:\Projekte`, fremde Projekte, Windows-Ordner und globale Rechte unverändert |

## Probe vor der Ausführung (`docs/nachweise/0.8.0/rechte/probe/`)

Probeordner unter `sicherung\` mit derselben Struktur wie das Projekt (geerbte Einträge, eine Datei mit
ausdrücklicher Kopie der zu entfernenden Einträge wie die zwei webOS-ZIPs, ein Ordner mit
AppContainer-Eintrag wie `profil-26`). `TVS_RECHTE_PROBE` lenkt nur Ziel und Sicherung um.

| Prüfung | Ergebnis |
|---|---|
| ohne `JA` | Code 2, nichts geändert |
| Probeordner außerhalb `sicherung\` bzw. mit `..` | Code 5, nichts geändert |
| Absicherung | Code 0; keine Einträge für Authentifizierte Benutzer oder Benutzer mehr; Marko F; AppContainer-Eintrag erhalten; Schreiben funktioniert |
| zweite Ausführung | Code 4, Sicherung wird nicht überschrieben |
| Rückweg | wirkungsgleich zur Ausgangslage (Code 0) |

Zwei Fehler hat erst die Probe gezeigt; beide sind behoben, bevor das Projekt angefasst wurde:

1. `findstr` deutet `\` als Escape: Die Pfadprüfung lehnte jeden Probeordner ab. Jetzt
   Teilstring-Vergleich in `cmd`. Außerdem liefert `exit /b` in Klammerblöcken unter `cmd /c` den
   Code 0; alle Abbrüche laufen jetzt über Sprungmarken mit festem Code.
2. **`icacls /restore` scheitert ohne Administratorrechte** („Dem Aufrufer wurden nicht alle
   angegebenen Berechtigungen und Gruppen zugewiesen“), weil es SeRestorePrivilege braucht. Der alte
   Rückweg hätte im Ernstfall nicht funktioniert. Neu: `werkzeuge/rechte-zurueck.ps1` setzt als
   Besitzer nur die DACL (Wurzel wieder erbend, danach jedes Objekt mit eigenen Einträgen genau wie
   gesichert) und vergleicht anschließend eine frische Sicherung mit der alten.

Der Vergleich ist wirkungsgleich, nicht zeichengleich. Windows setzt beim Neuvererben das Kennzeichen
`AI` (automatisch vererbt), und .NET ordnet zwei Erlaubt-Einträge einer Datei anders. Beides ändert
keinen Zugriff. Geprüft wird je Objekt: gleicher Schutz, gleiche Menge an Einträgen samt
Vererbungskennung, keine Verweigerungs-Einträge (nur dann ist die Reihenfolge ohne Wirkung).

## Ausführung am Projekt

`werkzeuge\rechte-absichern.cmd JA`, 131 s, Code 0. Vorher geprüft: kein Prozess dieses Projekts aktiv
(Windows-Prozessliste nach Projektpfad, WSL ohne Bau und QEMU).

| | vorher | nachher |
|---|---|---|
| Wurzel | geerbt: Administratoren F, SYSTEM F, Authentifizierte Benutzer M, Benutzer RX | eigen: Marko F, Administratoren F, SYSTEM F |
| Objekte mit Authentifizierte Benutzer / Benutzer | alle 54 029 | 0 (die beiden Treffer im Scan waren die eigenen Probeeinträge; Probeordner danach entfernt) |
| Objekte ohne Marko-Eintrag | – | 0 von 54 032 (die drei neuen sind die Sicherungsdateien) |
| AppContainer-Einträge (`profil-26`) | 19 Objekte | 19 Objekte |

Betroffene Konten: Gast, die beiden CodexSandbox-Konten und jedes weitere angemeldete Konto haben keinen
Zugriff mehr. Administratoren (nur über erhöhte Prozesse, Marko arbeitet nicht erhöht) und SYSTEM
behalten Vollzugriff.

Rückweg: `werkzeuge\rechte-zurueck.cmd JA` (ohne Sonderrechte, prüft selbst). Notweg ohne Sicherung:
`icacls F:\Projekte\TV-SMARTTV /reset /T /C /Q` (alles wieder geerbt; die zwei ZIP-Kopien und der
AppContainer-Eintrag gingen dabei verloren, Letzterer müsste vom Simulator neu gesetzt werden).

## Restrisiko

- Prozesse, die als Marko laufen, haben weiter vollen Zugriff (das ist der Sinn des Besitzerkontos).
  Dazu gehört auch fremde Software unter Markos Konto.
- Persönlicher adb-Schlüssel: unverändert, siehe `docs/RECHTE-VORSCHLAG-0.7.md` (nur über ein eigenes
  Testkonto lösbar).
- Passwort des Testschlüssels: siehe `docs/nachweise/0.8.0/schluessel/AUSWERTUNG.md`.
