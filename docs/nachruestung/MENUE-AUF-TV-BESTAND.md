# Autostart-Menü auf dem Fernseher — Bestandsaufnahme (2026-12-04)

Verbindliches Endziel (Nutzerentscheidung, Option 3): Der USB-Stick zeigt beim
unterstützten USB-Boot ein Installationsmenü **direkt auf dem Fernseher**, prüft die
Hardware, installiert nach ausdrücklicher Bestätigung TV-SMARTTV und startet danach in
die Smart-TV-Oberfläche mit DVB-Sendersuchlauf. Kein PC-Browser, kein Windows-Terminal
als Endlösung.

Dies ist **nur eine lesende Prüfung** des vorhandenen Codes: Welche Komponenten sind für
dieses Ziel bereits nutzbar, welche technischen Voraussetzungen fehlen. **Kein Neubau,
keine Änderung an echten Geräten.** Die bestehenden Browser- und CLI-Assistenten bleiben
als Entwicklungswerkzeuge erhalten.

## 1. Die sieben Zielschritte gegen den vorhandenen Code

| # | Zielschritt | Vorhandene Komponente | Stand für das On-TV-Ziel |
|---|---|---|---|
| 1 | Stick einstecken, TV erkennt ihn | `src/usb/manager.js` (bereitet höchstens einen Datenträger vor) | Medium-Vorbereitung vorhanden; **legt bewusst keinen Autostart an** und schreibt in `LIESMICH.txt`, dass der Stick nichts von selbst startet. Autostart ist Sache der TV-Firmware → **offen**. |
| 2 | Menü auf dem Fernseher öffnen | `runtime/` (On-Screen-Web-UI, Fernbedienungstasten) und `os/oberflaeche/app/` (C-Oberfläche mit `eingabe_evdev`, `anzeige_drm`) | Ein fernbediengesteuerter On-Screen-Rahmen **existiert**. Es fehlt ein **Vor-Installations-Abbild**, das auf einem realen TV bootet und dieses Menü dort zeigt. Das Datenmodell sieht die Fähigkeit `usb.installation.menue_auf_tv` vor, **kein Gerät/Adapter belegt sie** → **offen**. |
| 3 | Hardware prüfen (Hersteller, Board, Prozessor, Speicher, Firmware, Tuner) | `src/erkennung/` (`beobachtung`, `lokal`, `netzwerk`), `src/nachruestung/bewertung.js` (A/B/C, Einstufung, Systemprofil Flash/RAM), `src/hardware/matrix.js` | Bewertungslogik **vollständig nutzbar**. Sie läuft heute **vom PC aus**. Auf dem Fernseher selbst bräuchte sie die OS-eigene Erkennung (HAL) → hängt an Schritt 2 und an realen Treibern. |
| 4 | Kompatibilität bewerten | `src/nachruestung/` komplett (Einstufung, 12-Punkte-Bootmatrix, 6 Klassen, Freigabe-Gate) | **Vollständig nutzbar**, plattformneutral, durch 430 Tests gedeckt. |
| 5 | Installation bestätigen | `testbestaetigung` / `usbBestaetigung` (wörtliche Bestätigung vor jedem Schreiben) | **Muster vorhanden und nutzbar.** |
| 6 | Neustart in die Smart-TV-Oberfläche | `os/oberflaeche/app/` (`main.c`, `fernsehen.c`, `ansichten.c`, `einstellungen.c`) | **Lauffähig in QEMU und auf Dev-Boards.** Auf einem echten TV hängt es an Boot, Treibern und Signatur. |
| 7 | Einrichtung inkl. DVB-Suchlauf | `os/oberflaeche/empfang/` (`suchlauf.c` = DVB-S/S2, DVB-C, DVB-T/T2 automatisch/manuell/Netzsuche; `senderliste.c`, `epg.c`, `si.c`, `ts.c`, `lnb.c`; `tuner_linuxdvb.c` + `tuner_sim.c`) | **Vorhanden und getestet** gegen die simulierte Anlage und gegen Linux-DVB. Für einen echten TV fehlt der reale Tuner-/Demodulatortreiber. |

## 2. Vorhandenes Installations- und Recovery-Gerüst

- `src/installation/` (`plane` → bestätigen → `fuehrePlanAus` → prüfen → Rollback) mit der
  fest eingebauten Sperre: reale Hardware ist gesperrt, es gibt **keinen Schalter**, der
  sie zulässt (`testinstallation.js`). Erfolg gilt ausdrücklich nur als Simulation.
- `os/bauhost/installation-medium.sh`: baut ein echtes `installation.img` mit
  Wiederherstellungspartition, signiertem FIT, A/B-Slots und U-Boot-Start — **aber nur für
  `qemu-aarch64` bzw. das Dev-Board, nicht für reale Fernseher.**
- `os/prototyp/s4-x86-uboot/`: U-Boot als Firmware mit signiertem Test-FIT — **isoliert, nur
  `qemu-x86_64`.** Seed für eine Bootkette, kein realer TV.

Das Gerüst „signiert booten → Menü → prüfen → bestätigen → installieren → Recovery" ist
also vorhanden, läuft aber nur im Emulator / auf Dev-Boards.

## 3. Fehlende technische Voraussetzungen

Alle offenen Punkte liegen an der Grenze zum **echten Fernseher** (Zielschritte 1–2):

1. **USB-Autostart / Boot auf einem realen TV ist nicht nachgewiesen** (wie USB-05/08). Der
   USB-Manager legt bewusst keinen Autostart an. Ohne eine von der TV-Firmware unterstützte
   USB-Installer-Ausführung oder einen USB-Boot erscheint kein Menü auf dem Fernseher.
2. **Kein Vor-Installations-Abbild für reale TVs**, das dort bootet und das Menü anzeigt.
   `runtime/`, die OS-Oberfläche und `installation-medium.sh` existieren, zielen aber auf
   QEMU/Dev-Boards.
3. **Reale TV-Treiber fehlen**: Panel/DRM, Audio, Fernbedienung (oft kein Standard-`evdev`)
   und vor allem Demodulator/Tuner (selten Standard-`linuxdvb`). Damit ist „vorhandene Tuner
   erkennen und nutzen" auf einem echten Gerät offen.
4. **Signatur / Secure Boot**: Echte TVs erzwingen einen signierten Start (Sony RSA belegt,
   andere wahrscheinlich). Das eigene System/der Installer ist für keinen realen TV signiert;
   eine Umgehung ist ausgeschlossen.
5. **Recovery auf einem echten TV**: A/B + `upgrade.golden` sichern nur das eigene System
   bzw. Sonys Originalfirmware. Ein belegter Rückweg nach einem Fremdsystem fehlt → die
   Installationssperre bleibt (Regel 5).
6. **On-TV-Hardwareerkennung** (Schritt 3 auf dem Gerät selbst) hängt an 2 und 3.

## 4. Fazit

- Die Schritte **4 und 5** (Kompatibilität bewerten, bestätigen) sind als Software
  vollständig vorhanden und plattformneutral.
- Die Schritte **3, 6 und 7** (erkennen, Smart-TV-Oberfläche, DVB-Suchlauf) sind als
  Software vorhanden und in Simulation / auf Dev-Hardware getestet; auf einem echten TV
  hängen sie an Boot, Treibern und Signatur.
- Die Schritte **1 und 2** (Stick erkennen, Menü auf dem TV starten) sind der eigentliche
  offene Kern — dieselben Nachweislücken wie in USB-06/07/08.

**Kein echter Fernseher ist derzeit Kandidat.** Ein plattformspezifischer Bau (signiertes
Installerabbild + reale Treiber + belegte Recovery) würde erst mit einem **konkreten neuen
Beleg** je Zielplattform beginnen, wie im [Referenzpunkt USB-08](REFERENZPUNKT-USB08.md)
aufgeführt, und jeweils gesondert freigegeben. **Hier wurde kein Neubau gestartet.**
