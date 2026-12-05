# USB-06: Unabhängige Analyse der USB-Boot- und Installationswege, Stand 2026-12-03

> **Präzisierung USB-07 (2026-12-03):** Die folgenden Schlussfolgerungen trennen jetzt ausdrücklich die **Implementierung im Quelltext** von der **tatsächlichen Konfiguration eines Geräts**. Nichts Unbewiesenes wird als bestätigt geführt.
> - **Sony MT5880:** Die RSA-Signaturprüfung ist im Bootlader-Quelltext *implementiert*. Ob sie auf einem konkreten Fernseher per OTP-Fuse *erzwungen* wird, ist **nicht nachgewiesen**. Einstufung: Schutzmechanismus vorhanden, Aktivierung ungeprüft.
> - **Philips TPN206E:** Verschlüsselung/Schutz ist *wahrscheinlich* (statistischer Befund), nicht bewiesen. Die tatsächlichen Signatur- und Startbedingungen sind **unbekannt**. Der USB-*Herstellerupdate*weg ist dokumentiert.
> - **Vestel:** Das USB-*Herstellerupdate* ist dokumentiert. Die Bedingungen für ein *fremdes* Betriebssystem (Signatur, Bootlader, Rückweg) sind **unbekannt** (kein Bootlader-Quelltext).
> Die vollständige Bootfähigkeitsmatrix steht in [USB-07](USB-07-BERICHT.md).

## Auftrag und Rahmen

TV-SMARTTV ist ein privates Softwareprojekt. Herstelleranfragen und Anträge auf Herstellerfreigaben entfallen (verbindliche Korrektur 2026-12-03); die Entwürfe in [HERSTELLERANFRAGEN.md](HERSTELLERANFRAGEN.md) bleiben unversendet. Der Schwerpunkt liegt auf technischer Machbarkeit.

Ziel bleibt: USB-Stick anschließen → Kompatibilität prüfen → Installation bestätigen → System installieren → Neustart → fernsehen. Es gelten unverändert: keine Zusatzhardware, keine Schutzumgehung, keine unkontrollierten Firmwareänderungen, alle Stände und Tests erhalten. Der vollständige Installer bleibt für reale Fernseher gesperrt, solange Installationsweg, Hardwareunterstützung und Wiederherstellung nicht ausreichend nachgewiesen sind.

Diese Phase wertet ausschließlich **bereits vorhandene, rechtmäßig beschaffte** Unterlagen aus: das Sony-GPL-Quellpaket und die Vestel-Servicehandbücher. Alles nur lesend. Schutzmechanismen wurden nicht umgangen und nicht näher untersucht; sobald eine Analyse auf eine Signatur- oder Secure-Boot-Prüfung stößt, wird der Befund festgehalten und nicht weiterverfolgt.

## 1. USB-Boot: was technisch nachweisbar ist

Für einen USB-Installationsweg eines eigenen Systems müssen vier Dinge zusammenkommen:

1. Der Bootloader liest vom USB-Speicher (Dateisystem, Treiber).
2. Er startet ein geladenes Abbild **ohne** Pflicht zur Herstellersignatur, oder es gibt einen dokumentierten Weg, eigene Pakete zu signieren.
3. Treiber für Anzeige, Ton, Tuner, Fernbedienung und Netz sind verfügbar.
4. Ein Rückweg (Recovery) ist belegt.

Punkt 1 ist bei mehreren Plattformen gegeben. Punkt 2 ist der harte Engpass: Die USB-Updatewege sind durchweg auf Herstellersignaturen ausgelegt.

## 2. Sony / MediaTek MT5880 (GN1S_Salvia_FY15)

Nur lesend ausgewertet: der U-Boot-2011.12-Quelltext aus dem Sony-Quellpaket (`board/mt5880`, `include/configs/mt5880.h`, `drv_lib/mt5880`).

| Merkmal | Befund (Quelltext) |
|---|---|
| USB-Lesen | vorhanden: `CONFIG_CMD_USB`, `CONFIG_CMD_FAT`, `CONFIG_USB_STORAGE`, `CONFIG_DOS_PARTITION`, MediaTek-USB-Host (`CONFIG_USB_MTKHCD`) |
| USB-Updatedatei | `upgrade.pkg` (`EEPROM_USB_UPGRADE_ENABLE=1`, `AUTO_USB_UPGRADE_ENABLE=0`, Sony-Präfix `sony_fw_2015_`) |
| Startverzögerung | `CONFIG_BOOTDELAY 0` mit `CONFIG_ZERO_BOOTDELAY_CHECK` (Tastendruck prüfbar), `CONFIG_SILENT_CONSOLE` |
| Wurzel-Dateisystem | squashfs auf `mmcblk0p7/p8` bzw. `mtdblock6/7`, A/B-Slots |
| **Signaturprüfung** | **ja**, im Lader (`mt5880_secure_rom.c`): `sig_authetication`, `RSADecryption`, `ExtractPKCSblock` (PKCS), `SHA1`/`MD5`, OTP-Flag `getFullVerifyOTP`/`setFullVerifyOTP` für die erzwungene Vollprüfung |

**Schlussfolgerung:** Der offizielle USB-Weg ist vorhanden und technisch gut verstanden, nimmt aber **nur herstellersignierte Pakete** an (Secure Boot, per OTP-Fuse erzwingbar). Ein unsigniertes eigenes System wird über diesen Weg nicht angenommen. Das ist ein belegter Grund, das Gerät gesperrt zu lassen, kein Weg, es zu öffnen. Zusätzlich fehlen Treiber für Bildverarbeitung, Tuner, Demodulator und Fernbedienung (nur Ethernet und eine ALSA-Hülle liegen als Quelltext vor).

**Einstufung Sony:** UNGEPRÜFT, zurückgestellt. Das Signaturfeld ist mit dem Befund belegt, zählt aber als eigene Analyse (Güte E) nicht als belastbarer Beleg und ändert den Status nicht.

## 3. Vestel (MStar/MediaTek, 17MB-Reihe)

Grundlage: die fünf Servicehandbücher (17MB82S/95/95S/97/110), nur lesend, aus USB-04. Zum USB-Boot ergänzend:

| Merkmal | Befund (Handbuch) |
|---|---|
| USB-Updateweg | manuell: Updatedatei (z. B. `MB82.bin`, bei neueren Boards `*_RomBoot.bin`, `*_PM51.bin`, `*mboot*`) in den Stammordner, Stick bei ausgeschaltetem Gerät einstecken, beim Einschalten OK halten |
| Signatur / Prüfung | im Handbuch **nicht beschrieben**; keine Angabe zu Signatur, Verschlüsselung oder Prüfsumme |
| Recovery | kein Wiederherstellungsverfahren beschrieben; Diagnose nur über serielle Ausgabe (bräuchte Zusatzgerät, ausgeschlossen) |
| Bootloader-Quelltext | liegt **nicht** vor (Vestel veröffentlicht keinen); unabhängige Boot-Analyse daher nicht möglich |

**Schlussfolgerung:** Für Vestel lässt sich der Updateweg benennen, aber mangels Bootloader-Quelltext und ohne jede Signaturangabe ist weder belegt, dass unsignierte Pakete angenommen werden, noch dass ein Rückweg existiert. Kein Nachweis eines USB-Installationswegs für ein eigenes System.

**Einstufung Vestel:** unverändert UNGEPRÜFT (17MB82S zusätzlich: für das aktuelle Systemprofil ungeeignet), alle zurückgestellt bzw. offen.

## 4. Gesamtergebnis

| Plattform | USB liest Stick | Startet unsigniert? | Treiber | Recovery | USB-Installationsweg eigenes System |
|---|---|---|---|---|---|
| Sony MT5880 | ja (belegt im Lader) | **RSA-Prüfung implementiert; Erzwingung (OTP) ungeprüft** | unvollständig | nicht dokumentiert | **nicht nachgewiesen** |
| Vestel 17MB-Reihe | ja (Herstellerupdate) | unbekannt (keine Quelle) | nicht veröffentlicht | nicht beschrieben | **nicht nachgewiesen** |
| Philips TPN206E | ja (`autorun.upg`) | nein (Paket wahrscheinlich verschlüsselt) | nicht verfügbar | nur Originalfirmware | **nicht nachgewiesen** |
| LG, Samsung, Android TV, RCA | Herstellerupdate | unbekannt | nicht veröffentlicht | nicht dokumentiert | **nicht nachgewiesen** |

**Für keine Plattform ist ein USB-Weg zur Installation eines eigenen Systems ohne Schutzumgehung nachgewiesen.** Wo die Quellen am tiefsten reichen (Sony), zeigt sich gerade die Signaturpflicht, die den Weg versperrt. Das ist ein belegter, ehrlicher Negativbefund, keine allgemeine Unmöglichkeit: Eine Plattform mit abschaltbarem Secure Boot, offenem Bootloader oder veröffentlichtem Signierweg würde die Prüfung bestehen.

## 5. Was daraus folgt (ohne Genehmigungsverfahren)

- Der vollständige Installer bleibt für reale Fernseher gesperrt. Die Sperre im Ablauf (`installationsablauf`) greift unverändert; Tests belegen das.
- Die Suche nach Zielgeräten richtet sich künftig auf **technische Merkmale, die einen offenen USB-Start belegen**, statt auf eine Herstellerfreigabe: Plattformen mit dokumentiert entsperrbarem Bootloader oder ohne erzwungene Signaturprüfung, deren Treiber zugänglich sind.
- Das Feld `installationsweg` wird über Bootloader- und Firmwareanalyse ermittelt (`BEWERTUNGEN`/`ERMITTLUNG` in `src/nachruestung/felder.js`, Weg `bootloader`), nicht über Anfragen.
- ORION und DYON bleiben die konkreten eigenen Geräte: Typenschild und Infomenü nur ablesen, dann einordnen.

## Nachweise

- Quelltextsichtung Sony (nur lesend): `docs/nachweise/0.10.0/quellcode-sony-gn1s-fy15/`.
- Vestel-Handbücher (nur lesend): `docs/nachweise/0.10.0/handbuecher-vestel/`.
- Datenbankeinträge mit den Befunden: `data/nachruestung/geraete/sony-gn1s-fy15.json`, `vestel-17mb*.json`.
- `npm test` 429/429, `npm run validieren` 0 Fehler, `npm run os-einheit` bestanden.
