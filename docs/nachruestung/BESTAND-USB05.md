# Bestandssicherung nach USB-05, Stand 2026-12-03

Die Arbeit am Betriebssystem-Installer für echte Fernseher ruht seit USB-05. Alle bisherigen Funktionen und Testergebnisse bleiben erhalten. **Nichts wurde gelöscht.** Release `v0.9.0-beta.1` ist unverändert (Tag zeigt auf `bb7035f`).

## 1. Kompatibilitätsdatenbank: drei Einstufungen

Jeder der 16 Einträge erhält zusätzlich zum Status eine Einstufung:

| Einstufung | Bedingung | Einträge |
|---|---|---|
| **Technisch nachgewiesen kompatibel** | Freigabe: A (USB-Erkennung per Gerätetest), B (Installationsfähigkeit) und C (Funktion) erfüllt, und das Profil nicht unterschritten | 0 |
| **Ungeprüft** | Alles, was weder nachgewiesen kompatibel noch nachweislich ungeeignet ist | 15 |
| **Für das aktuelle Systemprofil nachweislich ungeeignet** | Belastbar belegte Hardwaredaten unterschreiten den gemessenen Bedarf des aktuellen Systemprofils, oder ein Pflichtfeld ist belegt nicht erfüllt | 1 (Vestel 17MB82S) |

**Regeln:**
- **Herstellerupdate reicht nie.** Ein Hersteller-Updateverfahren per USB ergibt keine Kompatibilität; A bleibt ohne Gerätetest UNGEPRÜFT (unverändert seit USB-02).
- **Profilbezogen, nicht allgemein.** „Ungeeignet für das aktuelle Systemprofil“ ändert den Gesamtstatus nicht auf NICHT UNTERSTÜTZT; das folgt aus der USB-05-Regel, keine Familie allein wegen der heutigen Systemgröße auszuschließen. Es sperrt aber jede Freigabe. Für ein anderes, kleineres Profil wird neu geprüft.
- **Nur belastbare Belege.** Nur ein belastbarer Beleg (Herstellerhandbuch) kann „ungeeignet“ ergeben. Fehlt eine Kennzahl, bleibt der Abgleich offen.

**Aktuelles Systemprofil** (`SYSTEMPROFIL` in `src/nachruestung/felder.js`): TV-SMARTTV 0.10.0 mit A/B-Systempartitionen und Wiederherstellung.

| Bedarf | Wert | Quelle |
|---|---|---|
| Flash | 248,9 MB (Datenträger 247 463 936 + U-Boot 1 448 256 Bytes) | [GROESSEN-0.9.md](../GROESSEN-0.9.md), Nachtrag S3, gemessen |
| RAM | 121 MB höchster gemessener Bedarf des Gesamtsystems (HD-Wiedergabe, ARM64) | [USB-02](USB-02-BERICHT.md); Mindest-RAM nicht gemessen |

Treiber echter Hardware sind in diesen Zahlen nicht enthalten. „Ausreichend“ ist deshalb immer nur rechnerisch.

**Belegte Kennzahlen (`kennzahlen`, aus den Vestel-Servicehandbüchern):**

| Eintrag | Flash | RAM | Abgleich |
|---|---|---|---|
| 17MB82S | 10,5 MB SPI | offen | **ungeeignet**: 10,5 MB < 248,9 MB; sogar das xz-komprimierte Wurzeldateisystem (13,6 MB) ist größer |
| 17MB97 | 268,4 MB NAND | 268,4 MB | rechnerisch ausreichend, aber knapp; Speicherfeld deshalb auf UNGEPRÜFT gesetzt |
| 17MB110 | 536,9 MB NAND | 536,9 MB | rechnerisch ausreichend |
| 17MB95S | 268,4 MB NAND | offen | offen |
| 17MB211 | 1 073,7 MB NAND | offen | offen |

**Korrektur:** In USB-04 und in den Speicherhinweisen der Einträge stand „52–61 MB belegter Systemspeicher“. Das war falsch: 52–61 **kB** betrafen nur die TV-Systemdienste. Gemessen sind 47–56 MB je Systemslot und 248,9 MB für das ganze Layout. Die Hinweise sind berichtigt.

**Auswirkung:**
- Für 17MB82S ändert sich nichts an Status und Entscheidung (UNGEPRÜFT, zurückgestellt).
- Für 17MB97 ist die frühere Einschätzung „ausreichend“ jetzt „knapp“. Das Speicherfeld ist auf UNGEPRÜFT zurückgenommen, der Gesamtstatus war schon UNGEPRÜFT.

Anzeige: `node src/cli.js nachruestung liste` (Einstufung je Eintrag und Summen) und `node src/cli.js nachruestung pruefen <id>` (Einstufung und Profilabgleich).

## 2. Erhaltene Funktionen und letzte Nachweise

| Funktion | Code | Automatische Prüfung | Letzter Abnahmenachweis |
|---|---|---|---|
| USB-Installationsmanager (Profilwahl, Sperren, Wiederherstellungsprüfung, Bestätigungsdialog, Medium) | `src/nachruestung/installer.js`, `src/cli-nachruestung.js` | `test/nachruestung.test.js` | Simulation in den Tests; kein echtes Gerät freigegeben |
| Eigenes Linux-TV-System (x86_64, ARM64) | `os/` | `npm run os-einheit` (Einstellungen 25, Aktualisierung 80, Watchdog 19, Empfang, 30 Skripte), `test/legacy-os*.test.js` | [Regression x86 145/145](../nachweise/0.10.0/os/regression-x86-010), [ARM64 130/130](../nachweise/0.10.0/os/arm64-1796187960570) |
| Senderverwaltung und EPG | `os/oberflaeche/app/fernsehen.c`, `ansichten.c` | `npm run os-einheit` (Empfangsschicht) | [Fernsehen x86 29/29](../nachweise/0.10.0/os/fernsehen-x86-usb02), [ARM64 29/29](../nachweise/0.10.0/os/fernsehen-aarch64-usb02), [Prüfstand 7/7](../nachweise/0.10.0/pruefstand-usb02) |
| DVB-Empfangsschicht (S/S2, C, T/T2) | `os/oberflaeche/empfang/` (Linux-DVB-API `tuner_linuxdvb.c`, simulierte Anlage `tuner_sim.c`, Transportstrom `ts.c`) | `npm run os-einheit` (`empfang_test.sh`), `test/nachruestung.test.js` (Empfangsschicht) | wie oben, simulierte Empfangsanlage |
| Geräteerkennung | `src/erkennung/` (EDID, mDNS, SSDP, Netzwerk, Dateien), `src/kern/kompatibilitaet.js`, `src/usb/manager.js` | `test/erkennung.test.js`, `test/einordnung.test.js`, `test/geraete-usb.test.js`; `npm run validieren` (10 Adapter, 4 Transportwege, 23 Hersteller, 0 Fehler) | – |
| Kompatibilitätsdatenbank | `data/nachruestung/geraete/` (16 Einträge), `src/nachruestung/` | `test/nachruestung.test.js` | – |
| Android-TV-App | `dist/androidtv/tv-smarttv-androidtv-0.9.0.apk` | `test/plattform.test.js`, `test/pipeline.test.js` | [API 23 118/118](../nachweise/0.9.0-beta.1/android-api23), [API 34 118/118](../nachweise/0.9.0-beta.1/android-api34) |
| webOS-App | `dist/webos/tvsmarttv.app_0.9.0_all.ipk` | wie oben | [webOS 6.0 85/85](../nachweise/0.9.0-beta.1/webos-6.0), [webOS 26 85/85](../nachweise/0.9.0-beta.1/webos-26) |

## 3. Prüfung am 2026-12-03

| Prüfung | Ergebnis |
|---|---|
| `npm test` | **429 bestanden, 0 fehlgeschlagen** (vorher 428; neu: Test der drei Einstufungen) |
| `npm run os-einheit` (WSL TVSMART-Bau) | alle Einheitstests bestanden |
| `npm run validieren` | 0 Fehler |
| `git fsck --connectivity-only` | in Ordnung (nur lose, unerreichbare Objekte) |
| Prüfsummen `dist/os/0.10.0` (x86_64 und aarch64) | alle vorhandenen Abbilder stimmen. `daten.ext4` und `steuerung.*` stehen in den Summenlisten, wurden aber nie nach `dist` kopiert (auch 0.9.0 nicht); sie sind in `disk.img` enthalten |
| `dist/programm/TV-SMARTTV-0.9.0.zip` | stimmt mit der hinterlegten `.sha256` überein |

**Nicht neu ausgeführt:**
- Die Emulator- und Simulatorabnahmen (Android, webOS, QEMU). Ihre Ergebnisse stammen aus den verlinkten Läufen.
- Kein neuer großer Build.

## 4. Sicherung

`sicherung/usb-05-bestand/` (nicht im Repository, wie die übrigen Sicherungen):

- **`tv-smarttv-usb05.bundle`:** Git-Bündel aller Zweige und Tags, einschließlich dieses Stands. Mit `git bundle verify` geprüft.
- **`SHA256SUMS.txt`:** Prüfsummen des Bündels sowie von APK, IPK und Programmpaket 0.9.0.

Wiederherstellen:

    git clone sicherung/usb-05-bestand/tv-smarttv-usb05.bundle TV-SMARTTV-wiederhergestellt
