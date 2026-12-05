# Passwort des Testschlüssels: Klartext untersucht, DPAPI-Lösung vorbereitet (2026-11-24)

## Befund

| | |
|---|---|
| Datei | `.schluessel/test.pass` (49 Bytes), daneben `.schluessel/test.p12` |
| Herkunft | `werkzeuge/android-bauen.mjs --schluessel-erzeugen` (24 Zufallsbytes, hex) |
| Benutzer | apksigner (`--ks-pass file:`), keytool (`-storepass:file`), `werkzeuge/Signiere.java` (Paketmanifest) |
| Kopien | keine weiteren `*.pass`/`*.p12` im Projekt; von Git und Paket ausgeschlossen (`.gitignore`, `paket-bauen.mjs`) |
| Schutz bisher | nur NTFS. Seit der Rechteänderung nur noch Marko, Administratoren und SYSTEM; jede Kopie der Datei (Sicherung, anderer Rechner) gibt das Passwort aber im Klartext preis |

Der Releasekanal ist nicht betroffen: Er hat nie eine Passwortdatei und fragt im Terminal.

## Lösung (vorbereitet, Projektschlüssel noch nicht umgestellt)

`werkzeuge/geheimnis.mjs` bindet das Passwort per Windows-DPAPI (`CurrentUser`, mit festem
Zusatzwert) an Markos Konto. Auf der Platte liegt nur `.schluessel/test.pass.dpapi`.
Beim Bauen wird es im Speicher entschlüsselt und nur über die Umgebung der Kindprozesse übergeben
(`TVS_KS_PASS`; apksigner `--ks-pass env:`, keytool `-storepass:env`, `Signiere.java env:`). Klartext
und Block laufen über stdin/stdout, nie über die Befehlszeile.

- `testsignierer()` nimmt den DPAPI-Block, wenn er existiert, sonst übergangsweise die alte Datei.
  Das bestehende System baut also unverändert weiter.
- Ein neu erzeugter Testschlüssel (`--schluessel-erzeugen`) bekommt nur noch einen DPAPI-Block.
- Umstellung des vorhandenen Schlüssels:
  - `node werkzeuge/schluessel-dpapi.mjs` zeigt nur den Zustand.
  - `node werkzeuge/schluessel-dpapi.mjs JA` schreibt den Block, entschlüsselt ihn zur Kontrolle und
    öffnet den Schlüsselspeicher damit (`keytool -list`). Erst dann löscht es `test.pass`.
  - Scheitert ein Schritt, bleibt `test.pass` unverändert, und der neue Block wird entfernt.

Tests (`test/geheimnis.test.js`, Wegwerfschlüssel im temporären Ordner, nie der Projektschlüssel):
Rundweg, kein Klartext im Block, kein Überschreiben, Umstellung samt Signatur über `env:`, Abbruch bei
falschem Passwort mit unveränderter `test.pass`. 3/3 bestanden.

Ich habe den Projektschlüssel bewusst nicht selbst umgestellt. Der Auftrag lautete „vorbereiten“, und
die Umstellung löscht eine Datei. Der Befehl für die Umstellung steht oben.

## Restrisiko nach der Umstellung

- Jeder Prozess, der als Marko läuft, kann den Block entschlüsseln (DPAPI bindet an das Konto, nicht an
  ein Programm). Gegen andere Konten, Administratoren ohne Markos Passwort und kopierte Dateien schützt
  er.
- Während eines Baus steht das Passwort in der Umgebung der java-Kindprozesse. Andere Konten können sie
  nicht lesen.
- Wer Markos Windows-Passwort zurücksetzt (statt es zu ändern), verliert den Block. Für den Testschlüssel
  ist das hinnehmbar: Er wird dann neu erzeugt, und der Vertrauensanker `vertrauen/test-app.pem`
  wechselt mit.
