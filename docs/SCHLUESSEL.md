# Schlüsselkonzept (0.6.0)

## Befund vom 22.11.2026

| Schlüssel | Ort | Schutz heute | Bewertung |
|---|---|---|---|
| privater Testschlüssel | `.schluessel/test.p12` | Passwort liegt daneben | als offengelegt behandeln |
| dessen Passwort | `.schluessel/test.pass` | keiner | für jedes angemeldete Konto lesbar |
| Vertrauensanker | `vertrauen/test-app.pem` | keiner | für jedes angemeldete Konto austauschbar |
| persönlicher adb-Schlüssel | `%USERPROFILE%\.android\adbkey` | für CodexSandboxUsers lesbar | gehört nicht zum Projekt |
| Releaseschlüssel | keiner | - | existiert nicht |

Das ganze Projekt erbt von F: „Authentifizierte Benutzer: Ändern“. Das schließt die lokalen
Sandbox-Konten ein und gilt auch für Quelltext, Bauskripte und `.git`.
Nur `.schluessel/` zu schützen reicht daher nicht: Wer ein Bauskript ändern darf,
bekommt den Schlüssel beim nächsten Bau.
Ob jemand die Schlüssel gelesen hat, lässt sich nachträglich nicht feststellen.

## Trennung von Test und Release

Im Programm umgesetzt und getestet (`test/signaturkanal.test.js`):

- `vertrauen/test-*.pem` gilt nur für Test, `vertrauen/release-*.pem` nur für Release. Anderes zählt nicht.
- Der Aufrufer nennt den Kanal. Schlüssel und signiertes Manifest müssen dazu passen.
- Derselbe Schlüssel in beiden Kanälen sperrt beide.
- Testinstallation und USB-Vorbereitung nehmen nur Testpakete an.

Das schützt vor Verwechslung, nicht vor jemandem, der Programm oder Vertrauensanker ändern darf.

## Zielzustand

1. Nur der Besitzer, SYSTEM und Administratoren dürfen das Projekt ändern. Das stellt der Besitzer ein.
2. Der Testschlüssel bleibt ein Testschlüssel und wird nie zum Releaseschlüssel befördert.
3. Den Releaseschlüssel erzeugt der Besitzer selbst, mit eigenem Passwort, außerhalb des Projekts
   und ohne Passwortdatei. Ins Projekt kommt nur `vertrauen/release-<name>.pem`.
4. Ein Releasebau läuft nie unbeaufsichtigt und fragt das Passwort im Terminal des Besitzers ab.
5. Beide Schlüssel brauchen je eine verschlüsselte Sicherung an einem getrennten Ort.
6. Wechsel des Testschlüssels nur nach Freigabe: installierte Testversionen sind danach nicht aktualisierbar.

## Rechte setzen (macht der Besitzer, rückgängig mit der zweiten Zeile)

    icacls "F:\Projekte\TV-SMARTTV" /inheritance:r /grant:r "DESKTOP-3EVSC5K\Marko:(OI)(CI)F" "*S-1-5-18:(OI)(CI)F" "*S-1-5-32-544:(OI)(CI)F"
    icacls "F:\Projekte\TV-SMARTTV" /reset

Danach können die Sandbox-Konten in diesem Projekt nicht mehr arbeiten. Der Befehl ist nicht erprobt.

## adb

- adb lädt den persönlichen Schlüssel, unabhängig von `ANDROID_USER_HOME`.
- adb 37.0.3 zeigt keinen Schalter, der diesen Schlüssel ersetzt. `ADB_VENDOR_KEYS` fügt nur hinzu.
  Vollständig trennen lässt es sich nach heutigem Stand mit einem eigenen Windows-Konto.
- Das Android-14-Abbild verlangt diese Anmeldung (`ro.adb.secure=1`).
- Freigabe des Besitzers vom 22.11.2026: nur für Emulatoren. Technisch erzwungen: Der Server läuft mit
  `--one-device` auf eine Kennung, die es nicht gibt, und spricht daher kein USB-Gerät an.
  Ein anders gestarteter Server wird abgelehnt. Netzgeräte verbindet das Projekt nicht.
- Jedes Gerät, das diesem Schlüssel einmal vertraut hat, akzeptiert auch das adb dieses Projekts.
  Geschrieben wird trotzdem nur auf nachgewiesene Emulatoren.

## Verteilung

`npm run paket` baut aus einer Positivliste und bricht ab, wenn es verbotene Dateinamen, einen
privaten PEM-Schlüssel oder Bytes aus `.schluessel/` findet, in den Quellen wie im fertigen Archiv.
Git, Sicherungen und Programmpaket enthalten keinen privaten Schlüssel.
