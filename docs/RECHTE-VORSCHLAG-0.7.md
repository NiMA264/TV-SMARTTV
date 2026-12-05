# Projektrechte: Befund und Änderungsplan (0.7.0)

Stand 2026-11-24, zweite Fassung nach vollständiger Prüfung. **Nur Plan, keine Rechte geändert.**
Ausführen darf das nur der Besitzer nach eigener Prüfung und gesonderter Freigabe.

## Befund (nur gelesen)

`npm run rechte`: NICHT ABGESICHERT, andere Konten dürfen ändern (S-1-5-11 an `.`, `.schluessel`,
`vertrauen`, `werkzeuge`, `src`, `.git`).

Vollständige Auflistung `icacls F:\Projekte\TV-SMARTTV /T` (53 584 Objekte, 0 Fehler):

| Stelle | Einträge |
|---|---|
| `F:\` | Administratoren F, SYSTEM F, **Authentifizierte Benutzer M (Ändern)**, Benutzer RX, explizit am Laufwerk |
| Projekt und fast alle Objekte darunter | dieselben vier Einträge, nur geerbt (`(I)`) |
| `.toolchain/webos/downloads/webOS_TV_26_Simulator_1.5.0_win.zip`, `…6.0_Simulator_1.4.1_win.zip` | dieselben vier Einträge, aber **explizit** (Vererbung an der Datei aus, vermutlich vom Herunterladen) |
| `.toolchain/webos/profil-26/{Network, Cache/Cache_Data, Shared Dictionary}` | zusätzlich explizit eine AppContainer-Fähigkeits-SID `S-1-15-3-1024-395641907-…` (M), gesetzt vom Chromium-132-Sandbox des webOS-26-Simulators für seinen Netzwerkdienst; das ist kein Benutzerkonto |
| Besitzer | alle 67 659 Dateien und Ordner: `DESKTOP-3EVSC5K\Marko` (keine Datei gehört einem anderen Konto) |
| Verweise (Junctions) | drei, alle innerhalb des Projekts (`.toolchain/pruefung-0.6.0/.toolchain/…` → `.toolchain/…`) |

Aktivierte Konten: `Marko`, `CodexSandboxOffline`, `CodexSandboxOnline`, `Gast`. Gruppe `Benutzer`:
die beiden Sandbox-Konten, `DefaultAccount`, `Gast`, Authentifizierte Benutzer, INTERAKTIV.

### Bewertung der fünf Prüfpunkte

1. **Zugriffe für Besitzer und Werkzeuge.** Alles (Node, Git, PowerShell, Android-Emulator und adb,
   webOS-Simulatoren, WSL über `/mnt/f`) läuft als `Marko` mit mittlerer Integritätsstufe. In diesem
   Token ist `Administratoren` nur zum Ablehnen aktiv. Schreiben darf `Marko` heute **nur** über
   „Authentifizierte Benutzer: Ändern“. Wer diesen Eintrag entfernt, muss `Marko` vorher ausdrücklich
   Zugriff geben, sonst fallen laufende Werkzeuge aus. Die erste Fassung tat das erst danach; die
   Reihenfolge ist unten korrigiert.
2. **Unerwünschte Schreibrechte fremder Konten.** Über S-1-5-11 dürfen jedes angemeldete Konto und
   ausdrücklich die beiden Sandbox-Konten Quellen, Prüfskripte, Vertrauensanker, Testschlüssel und
   `.git` ändern. Über `Benutzer` darf das Gastkonto alles lesen, auch `.schluessel`.
3. **Vererbte NTFS-Rechte.** Alle schädlichen Einträge kommen von `F:\`. Am Projekt muss nur die
   Vererbung getrennt werden. Die Kinder übernehmen die neue Liste automatisch, weil `icacls` am
   Elternordner die vererbbaren Einträge nach unten weitergibt. Das pauschale `/reset /T` der ersten
   Fassung ist daher **unnötig und schädlich**: Es würde die Sandbox-Einträge in `profil-26` entfernen.
   Ersetzt wird es durch ein gezieltes Zurücksetzen der zwei ZIP-Dateien.
4. **Wiederherstellung.** Die genaue Wiederherstellung läuft über `/restore` aus einer vollständigen
   Sicherung. `/reset /T` stellt den Ausgangszustand **nicht** genau her, weil es die expliziten
   Einträge der ZIP-Dateien und von `profil-26` verwirft. Es bleibt nur als Notweg.
5. **Git, WSL, Buildroot.** Git prüft für `safe.directory` den Besitzer; der bleibt `Marko`. Neue
   Dateien erben die Liste. WSL greift auf `/mnt/f` mit dem Windows-Token des startenden Benutzers zu
   (`Marko`), auch wenn innerhalb von WSL als `root` gearbeitet wird. Buildroot baut auf ext4 in der
   vhdx auf E: und schreibt in das Projekt nur Abbilder und Protokolle. Die vhdx liegt außerhalb des
   Projekts und ist nicht betroffen.

## Änderungsplan

Nur der Projektordner. `F:\` und `F:\Projekte` bleiben unverändert, dort liegen fremde Projekte.
Ausführen in einer **normalen** Eingabeaufforderung als `Marko`, also nicht erhöht. Der Besitzer darf
die Rechte immer ändern und kann sich deshalb nicht aussperren.

```bat
set P=F:\Projekte\TV-SMARTTV
set S=%P%\sicherung\rechte

rem 0. Vorbedingungen: keine Abnahme, kein Emulator, kein Simulator, kein Bau aus diesem Projekt aktiv.
rem    Vollständige Sicherung der heutigen Rechte (liest nur).
mkdir "%S%" 2>nul
icacls "%P%" /save "%S%\acl-voll-vorher.txt" /T /C /Q
icacls "%P%" > "%S%\acl-wurzel-vorher.txt"

rem 1. Besitzer zuerst ausdrücklich mit Vollzugriff, vererbt an alles darunter
icacls "%P%" /grant "*S-1-5-21-478347278-3931212930-181683121-1001:(OI)(CI)F"

rem 2. Vererbung am Projektordner trennen, bisherige Einträge als eigene übernehmen
icacls "%P%" /inheritance:d

rem 3. Ändern durch alle Angemeldeten und Lesen durch die Gruppe Benutzer entfernen
icacls "%P%" /remove:g *S-1-5-11 *S-1-5-32-545

rem 4. Nur die zwei ZIP-Dateien mit eigener Kopie der alten Einträge auf Vererbung zurücksetzen
icacls "%P%\.toolchain\webos\downloads\webOS_TV_26_Simulator_1.5.0_win.zip" /reset
icacls "%P%\.toolchain\webos\downloads\webOS_TV_6.0_Simulator_1.4.1_win.zip" /reset

rem 5. Prüfen
icacls "%P%"
npm run rechte
```

Erwartetes Ergebnis: am Projekt `Marko` F, SYSTEM F, Administratoren F; darunter nur geerbt; in
`profil-26` zusätzlich weiter die Sandbox-SID.

## Überprüfung nach dem Ausführen

| Prüfung | erwartet |
|---|---|
| `icacls "%P%"` | genau drei Einträge, keiner für S-1-5-11 oder Benutzer |
| `npm run rechte` | ABGESICHERT bzw. keine Meldung „andere Konten dürfen ändern“ |
| `icacls "%P%" /T /C /Q \| findstr /C:"Authentifizierte" /C:"VORDEFINIERT\Benutzer"` | keine Ausgabe |
| `git status`, `git log -1` | funktionieren, keine `safe.directory`-Meldung |
| `npm test` | 304/304 |
| `wsl -d TVSMART-Bau -- ls /mnt/f/Projekte/TV-SMARTTV/os` | Liste ohne Fehler |
| webOS-26-Simulator einmal starten | lädt die App, Netzwerkdienst ohne Zugriffsfehler |
| Android-Emulator API 34 starten | bootet, adb verbindet |

## Auswirkungen

| Betroffen | Wirkung |
|---|---|
| eigene Arbeit als `Marko` | keine, Zugriff jetzt ausdrücklich statt über „Authentifizierte Benutzer“ |
| WSL `TVSMART-Bau`, Buildroot | keine (siehe Punkt 5) |
| Git | keine |
| `CodexSandboxOffline` / `CodexSandboxOnline` | verlieren jeden Zugriff auf dieses Projekt. Heute gehört ihnen keine Datei hier; ob ein anderes Werkzeug unter diesen Konten hier arbeiten soll, entscheidet der Besitzer |
| Gast und andere Konten | kein Zugriff mehr, auch nicht lesend auf `.schluessel` |
| SYSTEM-Dienste (Defender, Indexdienst, Sicherung) | unverändert |
| andere Projekte unter `F:\Projekte` | unverändert |

## Rückweg

Genau, aus der Sicherung von Schritt 0:

```bat
icacls "F:\Projekte\TV-SMARTTV" /inheritance:e
icacls "F:\Projekte\TV-SMARTTV" /remove:g *S-1-5-21-478347278-3931212930-181683121-1001
icacls "F:\Projekte" /restore "F:\Projekte\TV-SMARTTV\sicherung\rechte\acl-voll-vorher.txt" /C
```

(`/restore` erwartet den Elternordner des gesicherten Pfads, deshalb `F:\Projekte`.) Danach
`icacls "F:\Projekte\TV-SMARTTV"` mit `acl-wurzel-vorher.txt` vergleichen.

Notweg ohne Sicherung: `icacls "F:\Projekte\TV-SMARTTV" /reset /T /C /Q`. Das stellt die geerbten
Einträge her, verliert aber die expliziten Einträge der zwei ZIP-Dateien (harmlos) und die
Sandbox-Einträge in `profil-26`. Letztere setzt der Simulator beim nächsten Start normalerweise neu;
nachgewiesen ist das nicht.

## Grenzen

- Die persönliche adb-Kennung (`%USERPROFILE%\.android`) liegt außerhalb des Projekts. Trennen lässt
  sie sich nur mit einem eigenen Windows-Konto für die Tests; nicht Teil dieses Plans.
- Die Rechte am Laufwerk `F:\` (Authentifizierte Benutzer: Ändern) bleiben für alle übrigen Ordner;
  das entscheidet der Besitzer.
- Ein Konto mit Administratorrechten kann mit erhöhtem Token weiterhin alles lesen und ändern. Das ist
  unter Windows nicht über Ordnerrechte zu verhindern.

## Abschließende Prüfung und Bereitstellung (2026-11-24, dritte Fassung)

Der Plan oben wurde noch einmal gegen die Vollauflistung geprüft und bleibt unverändert gültig. Er
liegt jetzt als Befehlsdatei bereit, **ausgeführt wurde nichts**:

| Datei | Wirkung |
|---|---|
| `werkzeuge\rechte-absichern.cmd JA` | Schritte 0–5. Bricht ab ohne das Wort `JA`, unter einem anderen Konto als `Marko` (SID-Prüfung), wenn schon eine Sicherung existiert oder wenn die Sicherung kleiner als 1000 Byte ist. Jeder Schritt bricht bei Fehler ab |
| `werkzeuge\rechte-zurueck.cmd JA` | genauer Rückweg aus `sicherung\rechte\acl-voll-vorher.txt` über `/restore`; ohne Sicherung nennt er den Notweg |

Geprüft wurde nur die Abbruchlogik: Beide Dateien beenden sich ohne `JA` mit Code 2, bevor ein
`icacls` läuft.

**Betroffene Konten**

| Konto / Gruppe | heute | danach |
|---|---|---|
| `DESKTOP-3EVSC5K\Marko` (S-1-5-21-…-1001) | Ändern über Authentifizierte Benutzer | Vollzugriff, ausdrücklich |
| SYSTEM, Administratoren (erhöht) | Vollzugriff | unverändert |
| `CodexSandboxOffline`, `CodexSandboxOnline` | Ändern | kein Zugriff |
| `Gast`, `DefaultAccount`, andere angemeldete Konten | Ändern bzw. Lesen | kein Zugriff |
| Chromium-Sandbox-SID in `profil-26` | Ändern an drei Ordnern | unverändert |

## Testschlüssel und adb-Kennung: was isolierbar ist

- **Testschlüssel** (`.schluessel/test.p12`, `test.pass`): Sie sind von Git ausgeschlossen
  (`.gitignore`) und vom Paket ausgeschlossen (Namensliste in `paket-bauen.mjs`, durch Tests geprüft).
  Releaseproben benutzen Wegwerfschlüssel außerhalb des Projekts. Fremde Konten können sie heute über
  „Benutzer: Lesen“ lesen und über „Authentifizierte Benutzer: Ändern“ ersetzen; das schließt erst
  der Rechteplan. Weitere Isolation ohne Rechteänderung gibt es nicht. Denkbar wäre, das Passwort per
  DPAPI an das Konto `Marko` zu binden; das würde die Signierkette ändern und ist Aufgabe für 0.8.0
  (siehe Planung).
- **adb-Kennung**: Geprüft am 2026-11-24 mit einem eigenen, kurzlebigen adb-Server auf Port 5139
  (adb 37.0.3). Weder `ANDROID_USER_HOME`, `ANDROID_SDK_HOME`, `USERPROFILE`/`HOME` noch
  `HOMEDRIVE`/`HOMEPATH` lenken den Schlüssel um. Es wurde kein eigener Schlüssel angelegt, und der
  persönliche `%USERPROFILE%\.android\adbkey` wurde gelesen (Zugriffszeit geändert). Was das Projekt
  heute begrenzt:
  - eigener Server auf Port 5137, der kein USB-Gerät annimmt (`--one-device` mit Scheinkennung);
  - der Server wird vor jeder Nutzung geprüft;
  - mDNS-Autoverbindung aus;
  - `ADB_VENDOR_KEYS` und Umlenkungsvariablen werden entfernt;
  - adb-Befehle der Werkzeuge nur gegen `emulator-NNNN`.
- **Verbleibendes Risiko, eindeutig:** Der persönliche adb-Schlüssel wird von jedem Testlauf geladen
  und den Emulatoren angeboten. Wer den Projektcode ändern kann (heute jedes angemeldete Konto), könnte
  einen Lauf dazu bringen, diesen Schlüssel gegenüber einem Netzwerkgerät zu verwenden. Abhilfe
  schaffen der Rechteplan (niemand außer `Marko` ändert den Code) und für eine vollständige Trennung ein
  eigenes Windows-Konto nur für Testläufe.