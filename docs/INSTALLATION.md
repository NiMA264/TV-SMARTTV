# Installationssystem 0.6

## Acht Phasen

| Phase | Plattform | Pflicht des Adapters |
|---|---|---|
| Capability Detection | `findeZiele` | `finde` |
| Compatibility Verification | `plane` | `identifiziere`, `kompatibel` |
| Installation Planning | `plane` | `plane`, `grenzen` |
| Package Validation | RSA-Signatur, SHA-256, Plattform | Format, Version, Architektur |
| User Confirmation | wörtlicher Bestätigungstext | - |
| Installation Execution | `ablauf.js` | `sichere`, `installiere`, `entferne` |
| Result Verification | `ablauf.js` | `pruefe`, `pruefeEntfernt`, `status` |
| Rollback | `ablauf.js` | `stelleWiederHer`, `pruefeWiederherstellung` |

Ein Adapter ohne Grenzen oder ohne Wiederherstellungsweg wird nicht ausgeführt.

## Hardwaresperre

- Geschrieben wird nur, wenn der Adapter einen Emulator beweist. Bei Android sind das drei Merkmale:
  adb-Kennung, qemu-Eigenschaft und Emulator-Konsole.
- Geprüft wird beim Planen, direkt vor dem Schreiben und noch einmal im Adapter selbst.
- Es gibt keinen Schalter zum Umgehen. Eine Freigabe für reale Hardware ist eine eigene Entwicklung.
- adb läuft auf eigenem Port, nimmt kein USB-Gerät an (`--one-device` ohne echte Kennung) und verbindet sich nicht selbst mit Netzgeräten.
- **Korrektur 0.6:** Die seit 0.4 behauptete eigene adb-Schlüsselablage gab es nie. adb lädt den
  persönlichen Schlüssel `%USERPROFILE%\.android\adbkey`, belegt mit `ADB_TRACE=auth`.

## Drei Fähigkeiten

| Fähigkeit | Voraussetzung | Ergebnis |
|---|---|---|
| installieren | App fehlt | INSTALLIERT |
| aktualisieren | App vorhanden, andere Version | AKTUALISIERT |
| entfernen | App vorhanden | ENTFERNT |

Jedes dieser Ergebnisse trägt den Vermerk SIMULATION.

## Pipeline

    npm run pipeline:test
    npm run pipeline:release -- --schluesselspeicher PFAD --alias NAME --oeffentlich vertrauen/release-NAME.pem

Der Releasebau ist gesperrt, solange Terminal, sauberer Stand mit Tag, Schlüssel außerhalb des Projekts,
Releaseanker oder abgesicherte Projektrechte fehlen. **Mit einem echten Releaseschlüssel ist er nie gelaufen.**
Test- und Releasepakete tragen verschiedene Schlüssel: Das eine aktualisiert das andere nicht.

## Toolchain und Bau

    powershell -File werkzeuge/toolchain-einrichten.ps1 -LizenzAkzeptiert
    node werkzeuge/android-bauen.mjs --schluessel-erzeugen    (nur einmal)
    npm run android:bauen

- Versionen und Prüfsummen stehen in `werkzeuge/toolchain.lock.json`.
- JDK 17.0.12, Build-Tools 35.0.0 und android-35 kommen aus dem installierten SDK.
  Andere Pfade: `TV_SMARTTV_JDK`, `TV_SMARTTV_SDK`.
- Der Bau braucht weder Gradle noch Netz. Bytegleich ist er bei gleicher Toolchain, gleicher
  Node-Version und gleichem Schlüssel.
- `.schluessel/` enthält den privaten Testschlüssel. Nicht weitergeben. Er ist kein Releaseschlüssel.
  Geht er verloren, lassen sich installierte Testversionen nicht mehr aktualisieren.

## webOS

    node werkzeuge/toolchain-webos.mjs cli
    node werkzeuge/toolchain-webos.mjs testfirmware
    node werkzeuge/toolchain-webos.mjs simulator --lizenz-akzeptiert
    npm run webos:bauen
    npm run webos:abnahme

Die Simulator-ZIPs vorher im Browser laden: LG gibt sie nur über den Lizenzdialog heraus.
Abnahmen immer nacheinander laufen lassen, nie zwei auf demselben Ziel.

## Emulator

    node werkzeuge/emulator.mjs 34      (Port 5580)
    node werkzeuge/emulator.mjs 23      (Port 5582)
    node werkzeuge/emulator-abnahme.mjs emulator-5580

Android TV 6 bleibt beim allerersten Start hängen, weil die Einrichtungs-App des Systemabbilds sich
beendet. Einmal `adb -s emulator-5582 reboot` auf Port 5137 behebt das dauerhaft.

## Platz und Spuren außerhalb des Projekts

- Aktuelle Aufstellung seit 0.5: [Toolchain](TOOLCHAIN.md).
- Stand 0.4.0: 20,6 GB (Systemabbilder 11,4, virtuelle Geräte 6,7, Downloads 1,5, Emulator 1,1).
- Entbehrlich sind rund 5 GB: `downloads/*.zip` (die `.ok`-Dateien behalten) und `avd/*/snapshots`.
- Der Emulator schreibt trotz eigener Ablage kleine Dateien ins Benutzerprofil:
  `.emulator_console_auth_token`, in `.android` `emu-last-feature-flags.protobuf`,
  `emu-update-last-check.ini`, `modem-nv-ram-*` und `userid`, dazu Dateien im Temp-Ordner.
- Das Gastsystem hat Internetzugang. Die Google-Apps des Abbilds kontaktieren Google von selbst.

## Bedienen

    node src/cli.js ziele
    node src/cli.js installieren --plattform androidtv --ziel emulator-5580 --paket DATEI.apk
    node src/cli.js aktualisieren --plattform androidtv --ziel emulator-5580 --paket DATEI.apk
    node src/cli.js entfernen --plattform androidtv --ziel emulator-5580

Im Menü: Punkt 4 Plattform wählen, dann Punkt 1.

## Rückweg

| Fall | Android 6 | Android 14 |
|---|---|---|
| Erstinstallation | App entfernen, getestet | App entfernen, getestet |
| Update | alte APK automatisch, getestet | Android verweigert das Downgrade. Wird gemeldet, nichts gelöscht, manueller Weg: deinstallieren und alte Version installieren (Einstellungen gehen verloren) |

Getestet ist das in userdebug-Abbildern. Seriengeräte können Downgrades auch auf alten Versionen verweigern.
