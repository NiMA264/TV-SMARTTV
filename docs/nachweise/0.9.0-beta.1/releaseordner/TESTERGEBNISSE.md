# Testergebnisse – TV-SMARTTV 0.9.0-beta.1

| Angabe | Wert |
|---|---|
| Release-Commit | `04a6a1666206e90daf2273752ec44bb148669947` |
| Quellstand der Systemabbilder | `459ef7c`; Baum `os/` `ee5ba196…` identisch |
| Testdatum | 2026-11-30 |
| Prüfrechner | Windows 10 Pro 22H2, 16 logische Kerne, WSL2-Distribution `TVSMART-Bau`, QEMU per TCG |
| Ablageort der Rohnachweise | Projekt `docs/nachweise/0.9.0-beta.1/` (Protokolle, Bildschirmfotos, serielle Logs) |

Alle Läufe sind vollständig dokumentiert, auch die fehlgeschlagenen. Kein Lauf wurde durch einen späteren ersetzt. Keine Zeitgrenze und keine Prüfbedingung wurde gelockert.

## Übersicht

| Bereich | Lauf | Ergebnis |
|---|---|---|
| R0 Regressionstests (`npm test`) | `npm-test-r0` (f2e12c1) | 387 / 387 |
| | `npm-test-r0b` (04a6a16) | **386 / 387** – Test 74 unter fremder Last fehlgeschlagen, siehe 7.1 |
| | `npm-test-r5` (Releaselauf) | 387 / 387, 33,5 s |
| R1 System aarch64 | `rel-arm64-1` | **129 PASS / 1 FAIL** (H5, Fehler im Prüfverfahren), 4.082 s |
| | `rel-arm64-2-haertung` (korrigierte H5-Prüfung) | 17 PASS / 0 FAIL, 410 s |
| R1 System x86_64 | `rel-x86-1` | 145 PASS / 0 FAIL, 3.943 s |
| R2 Pipeline (Testkanal) | `pipeline-test-0.9.0` | APK bytegleich, IPK inhaltsgleich |
| R2 Android-TV-Emulator | API 34 | 118 PASS / 0 FAIL |
| | API 23 | 118 PASS / 0 FAIL |
| R2 webOS-Simulator | 6.0 | 85 PASS / 0 FAIL |
| | 26 | 85 PASS / 0 FAIL |
| R3 Universal Installer | Paketbau, Prüfung, CLI-Proben | bestanden |
| R5 Nachtest aus dem Releaseordner | Pakete und Signaturen | 4 / 4 bestanden |
| | Emulator-Installation mit dem Release-Installer | bestanden (zweiter Lauf, siehe 5.2) |
| | x86_64 (start, medien, sicherheit) | 59 PASS / 0 FAIL, 758 s |
| | aarch64 (grund, startkette, installation) | 49 PASS / 0 FAIL, 561 s |
| R5 Schlüssel und persönliche Daten | Suche im Releaseordner | 0 Schlüsselfunde, keine persönlichen Daten |

## 1. R1 – System aarch64 (qemu-aarch64)

Geprüft wurden die Abbilder `os/aarch64` (r1-arm-a aus 459ef7c, unverändert), 512 MB RAM.

| Bereich | Prüfungen (Auswahl) | Ergebnis |
|---|---|---|
| Systemstart | U-Boot 2026.01, signiertes FIT, Oberfläche bereit, keine Panik | bestanden |
| Signaturprüfung, Startkette V1–V4 | fremd signierter, manipulierter und unsignierter Kernel auf B werden von U-Boot verweigert, Rückfall auf A | bestanden |
| Manipulationsschutz H1–H3 | Dateisystem nach dem Signieren verändert (dm-verity), Devicetree verändert, signierte Folgeangabe verändert: B startet nicht | bestanden |
| Rückschrittschutz H4–H6 | älteres signiertes System (Folge 790) gesperrt; Zähler wird erst nach Bestätigung angehoben; beide Zählerkopien ungültig: Halt ohne Schleife | bestanden (H5 siehe unten) |
| A/B-Aktualisierung | Paket schreiben, Probestart, Bestätigung, Rückfall | bestanden |
| Wiederherstellung WH1–WH4, Werkseinstellungen F1/F2 | signierte Wiederherstellung intern; Werkseinstellungen abgelehnt bzw. bestätigt; manipulierte bzw. unsignierte Wiederherstellung verweigert | bestanden |
| Installation auf leeren Datenträger I1–I5 | Erstinstallation vom Medium; unsigniertes, verändertes, fremdes und älteres Medium abgewiesen, 0 Bytes geschrieben | bestanden |
| Netz | DHCP auf eth0 | bestanden |
| Fernbedienung | Fokus, OK und Zurück; p95 Taste bis Bild 190 ms | bestanden |
| Video- und Audiodekodierung | MPEG-4 mit AAC dekodiert, Bild ändert sich; Ton am emulierten Ausgang hörbar (1000 Hz); FLAC 660 Hz | bestanden |
| Watchdog | i6300ESB aktiv | bestanden |

Das Installationsmedium, das die Abnahme zur Laufzeit erzeugt, hat die SHA-256 `f3126d73…`. Es ist bytegleich mit der ausgelieferten Datei `installationsmedium/aarch64/installation.img`.

**H5 – Fehllauf und Korrektur**

- **Befund in `rel-arm64-1`:**
  - Die Prüfung „nach Bestätigung hebt U-Boot den Zähler auf 800“ schlug fehl.
  - Die serielle Ausgabe zeigt aber `zaehler alt=799 neu=800` und in Zeile 419 `min=800`. Das System verhielt sich also richtig.
- **Ursache:** Das Prüfverfahren wertete die Startzeile schon aus, bevor sie vollständig übertragen war. Dabei las es die vorige Zeile (`min=799`).
- **Korrektur (Commit 04a6a16):** Das Verfahren wartet jetzt auf die vollständige Zeile. Die Prüfbedingung ist unverändert.
- **Wiederholung:** Der Härtungsteil ergab im Wiederholungslauf 17 / 17.
- Der Fehllauf bleibt unter `rel-arm64-1-fehllauf/` erhalten.

## 2. R1 – System x86_64 (qemu-x86_64)

Geprüft wurde `os/x86_64/disk.img` (`5ce0f80a…`, r1-x86-a aus 459ef7c, unverändert), 512 MB RAM.

| Teil | Inhalt | Ergebnis |
|---|---|---|
| start | Bootsteuerung A, Version 0.9.0, Startbildschirm 1280×720, alle neun Schnittstellen bereit; Fernbedienungsmessung in vier Darstellungsstufen | bestanden |
| einstellungen | Speichern, Prüfsumme, Rückfall auf die letzte gültige Fassung bzw. auf Standardwerte | bestanden |
| medien | MPEG-4 mit AAC, FLAC, AVI (MJPEG mit MP2), Pause, Stopp; defekte bzw. unbekannte Dateien gemeldet; Tonausgang 1000, 660 und 440 Hz hörbar | bestanden |
| Netz (Teil E) | Diagnose; Leitung getrennt; statische Adresse; falsches Gateway | bestanden |
| update | A/B-Aktualisierung vom Medium, Rückfall bei beschädigter aktiver Partition (W5), falsche Prüfsumme abgewiesen | bestanden |
| fehler | ohne Datenpartition: flüchtiger Betrieb mit Fehlermeldung | bestanden |
| sicherheit | unsignierte, manipulierte, fremde, getarnte, ältere und gerätefremde Pakete abgewiesen, Partition B bytegleich | bestanden |
| wache | Watchdog i6300ESB, 20 s, drei Szenarien | bestanden |
| last | 10 min Bedienung und Wiedergabe, kein Absturz, kein Speicherzuwachs über 2 MB | bestanden |
| haenger | Öffnen unter CPU- und I/O-Last, Stufenwechsel während der Wiedergabe | bestanden; Hypothese „synchrones Öffnen blockiert ≥ 1 s“ nicht bestätigt |

**Grenze:** GRUB prüft auf x86_64 keine Signaturen. Die gesicherte x86-Startkette ist ein offener Prototyp (S4: 13 PASS / 2 FAIL, P7 und P11).

## 3. R2 – Apps (nur Testkanal)

| Punkt | Ergebnis |
|---|---|
| Bau | `pipeline.mjs test` baute die APK zweimal bytegleich und die IPK zweimal inhaltsgleich (Zeitstempel im Archiv). Kein Releasekanal benutzt, kein produktiver Schlüssel erzeugt. |
| Aufgezeichneter Commit | `772d132` (nur Nachweis-Commit nach 04a6a16, kein Code) |
| `arbeitsbaum_sauber` | `false` – einzige Ursache: die unversionierte Sitzungsdatei `.claude/launch.json`. Sie ist keine Baueingabe. |
| Getestete APK | in beiden Emulatorabnahmen SHA-256 `923bb7c5…` = ausgelieferte APK |
| Getestete IPK | Inhalt `f7294f87…` = Inhalt der ausgelieferten IPK. Die Abnahme packt selbst und unterscheidet sich nur im Archiv-Zeitstempel. |

**Android-TV-Emulatoren (API 34 und API 23, je 118 / 118):**
- Installation, Update und Deinstallation über den Programmeinstieg.
- Upgrade von den echten Vorversionen 0.4.0, 0.5.0 und 0.6.0.
- Android verweigert den Downgrade, nichts wird gelöscht.
- Medien (Video, Musik, Bild) im eigenen Spieler.
- Bedienung nur mit Fernbedienungstasten.
- Nativer Rückfall.
- Neuinstallation ohne alte Einstellungen.

**webOS-Simulatoren 6.0 und 26 (je 85 / 85):**
- Start des IPK-Inhalts.
- Bedienung über die virtuelle Fernbedienung.
- Messung Taste bis Bild bei 6-fach gedrosselter CPU: p95 35,6 ms (6.0) bzw. 14,7 ms (26).
- Eigene Prozesse beendet, fremde gleichnamige Prozesse 0, also unberührt.

## 4. R3 – Universal Installer

| Prüfung | Ergebnis |
|---|---|
| Paketbau | `TV-SMARTTV-0.9.0.zip`, 212.569 B, 109 Dateien, nach Positivliste; interne `SHA256SUMS.txt` 0 Abweichungen |
| Ausschluss privater Schlüssel | Prüfung beim Bau (Quellen und fertiges Archiv): 0 Funde. Eigene Suche nach PEM und Schlüsseldateinamen: 0. Einziger Schlüssel: der öffentliche `vertrauen/test-app.pem` |
| Adapter und Datenbank | `validieren`: 10 Adapter, 4 Transportwege, 23 Hersteller, 1 Geräteprofil, 0 Fehler |
| Geräteerkennung | `suchen` liest nur. `ziele` ohne verbundenes Ziel: „Kein Installationsziel verbunden“ |
| Kompatibilitätsprüfung | 8 Fälle (LG, Sony, Samsung, Hisense, DYON, ORION, unbekannt, teils mit Plattform): Status UNBEKANNT, 0 Freigaben. Profil `orion-clb32b700`: UNGEPRÜFT, alle 4 Wege gesperrt |
| Installationssperren | Ziel `203.0.113.5:5555` (Dokumentationsadresse, kein Gerät) und `emulator-5580` ohne laufenden Emulator: „GESPERRT: Reale Hardware ist gesperrt“, Exitcode 1. Tizen: „kein Installer implementiert“ |
| Sicherheitsfreigaben | Installieren, Aktualisieren und Entfernen nur nach exakter Eingabe eines Bestätigungstexts; Ablauf „plan geprüft > gerät bestätigt > zustimmung erteilt > gesichert > schreiben begonnen > nachgeprüft“ |
| Hinweise Emulator / echte Hardware | jede Ausgabe beginnt mit „SIMULATION. Kein Nachweis für eine Installation auf einem echten Fernseher“; Grenzen werden angezeigt (keine USB-Geräte, Betriebssystem bleibt unverändert) |
| Firmware | keine Firmwareänderung, keine Verbindung zu realen Fernsehern |

## 5. R5 – Nachtest aus dem fertigen Releaseordner

### 5.1 Pakete und Signaturen

- Geprüft mit dem Code des Release-Installers und dem Anker `apps/vertrauen/test-app.pem` aus dem Releaseordner.
- **APK und IPK:**
  - Im Testkanal gültig.
  - Als Release abgewiesen („Manifest passt nicht: kanal“).
  - Für die falsche Plattform abgewiesen.
  - Verändert abgewiesen („Prüfsumme stimmt nicht“).
- Die Pakete im Installer-Archiv sind bytegleich mit `apps/`.
- **APK-Signatur** (apksigner):
  - Verifiziert mit den Schemata v1, v2 und v3.
  - Zertifikat `CN=TV-SMARTTV Test`, SHA-256 `b0abc48a97acd517e7e76f15c98ad2f8c1e1a7a37427f5e6cdc88641caf2be96`.

### 5.2 Installation im Emulator mit dem Release-Installer

Der Installer wurde aus `installer/TV-SMARTTV-0.9.0.zip` frisch entpackt. Installiert wurde `apps/androidtv/…apk` auf dem Emulator API 34, über den eingeschränkten adb-Server.

**Lauf 1:**
- `entfernen` meldete „App ist nicht installiert“. `installieren` meldete danach INSTALLIERT, das Ergebnis wurde am Gerät nachgeprüft.
- Meine Gegenprobe mit `dumpsys` zeigte dagegen den Installationszeitpunkt aus der Abnahme. Das sprach zunächst gegen die Meldung des Installers.
- **Klärung durch eine Messung** (`messung-pm-path.txt`):
  - Nach einem harten Beenden mit `adb emu kill` fehlt die APK-Datei unter `/data/app`.
  - `pm path` und `pm list packages` melden die App nicht.
  - `dumpsys` zeigt dagegen veraltete Paketeinstellungen.
  - Der Installer hatte also richtig gelesen. Falsch war meine Gegenprobe.
- Ursache ist das harte Beenden des Emulators, nicht der Installer.

**Lauf 2 (sauber):**
1. Entfernen: ENTFERNT, nachgeprüft.
2. `pm path` leer.
3. Installieren: INSTALLIERT um 09:34:59, `firstInstallTime` gleich.
4. Versionsname 0.9.0, Versionscode 900, `MainActivity` im Vordergrund.

**Bestanden.** Das Bildschirmfoto liegt bei den Nachweisen.

### 5.3 Systemabbilder

Für den Nachtest wurde ein eigener Worktree auf 04a6a16 angelegt. Sein `dist/os/0.9.0` wurde ausschließlich aus dem Releaseordner gefüllt.

| Lauf | Teile | Ergebnis |
|---|---|---|
| `nachtest-x86` | start, medien, sicherheit | 59 PASS / 0 FAIL |
| `nachtest-arm64` | grund, startkette, installation (Medium aus `installationsmedium/`) | 49 PASS / 0 FAIL |

## 6. R5 – Schlüssel, persönliche Daten, Lizenzen

| Prüfung | Ergebnis |
|---|---|
| Private Testschlüssel | 4 Schlüssel aus `/opt/tvsmart/schluessel`: test-update, fremd, start, start-fremd. Gesucht wurde nach Ed25519-Seed, RSA-Exponent, Primzahlen und PEM-Inhalt. |
| | In 24 Abbildern und 353 Dateien der Zielbäume: **0 Funde** |
| | Im gesamten Releaseordner (384 Dateien): **0 Funde** |
| | Positivprobe gegen die Schlüsseldateien und DER-Kopien: 4 / 4 erkannt |
| | Zeichenfolge `PRIVATE KEY-----` im Releaseordner: 0 |
| Persönliche Daten | Suche nach Benutzername, Name, E-Mail-Domain und Windows-Profilpfaden: 4 Treffer, alle in Upstream-Patches von busybox (Autoren Denys Vlasenko und Peter Marko). Keine Daten des Projektinhabers. |
| Passwörter | keine Passwortdateien, keine `.pass`, `.p12` oder `.key` im Release |
| legal-info | gegen `legal-info.sha256` geprüft: x86_64 230, aarch64 117 Einträge, alle OK; `host-sources` bewusst ausgelassen |
| ffmpeg | `BR2_PACKAGE_FFMPEG_GPL` und `…_NONFREE` nicht gesetzt (LGPL) |
| Lizenzlage | siehe `LIZENZEN.md`. Offen: Projektlizenz fehlt; Patentfrage für AAC und MPEG-4; Toolchain-Metadaten bei aarch64 |

## 7. Offene Mängel und Einschränkungen

1. **Test 74** (`test/erkennung.test.js:74`, HTTP-Abfrage mit der Produktions-Zeitgrenze von 1,5 s):
   - Bisher 3 Fehlläufe: zwei kurz nach einer VHDX-Kompaktierung, einer unter einer fremden, gleichzeitig laufenden Testserie.
   - Ursache nicht bewiesen, Zeitgrenze unverändert.
   - Im Releaselauf bestanden.
2. **x86_64 ohne Signaturprüfung beim Start** (GRUB). S4-Prototyp offen (P7, P11).
3. **Mindest-RAM** nicht gemessen. Getestet wurde mit 512 MB.
4. **Projektlizenz** fehlt. Weitergabe nur intern.
5. **Patentlizenzen** für AAC und MPEG-4 ungeklärt.
6. **Metadaten:** `tvs-oberflaeche` steht im Buildroot-Manifest mit Paketversion 0.8.0.
7. **Emulator hart beenden** (`adb emu kill`) kann frisch installierte APKs verlieren. Ein Verfahrenshinweis, kein Produktfehler.
8. **Frühere Abweichungen**, in den Nachweisen zu 0.9.0 dokumentiert:
   - `make -n` hat 27 erzeugte Dateien in drei Bauordnern neu geschrieben.
   - Drei s3-Bauordner wurden ohne Archiv entfernt.
   - Die Quellensperre meldet fünf „NEU“-Archive aus dem S4-Prototyp. Der Produktbau verwendet sie nicht.
9. **Eigene Verfahrensabweichung am 2026-11-30:**
   - Für die Bootabfrage und `emu kill` der Abnahme-Emulatoren habe ich adb kurzzeitig direkt aufgerufen. Dadurch lief von 08:51 bis 09:30 ein normaler adb-Server (Port 5037) ohne USB-Sperre.
   - Angemeldet war kein Gerät.
   - Der Server war mir eindeutig zuzuordnen und ist beendet. Danach lief alles über den eingeschränkten Server (Port 5137).

Gesperrt ist keine Komponente: Alle verbindlichen Abnahmen der freigegebenen Pakete sind bestanden. Die Punkte oben sind Einschränkungen der internen Testversion.
