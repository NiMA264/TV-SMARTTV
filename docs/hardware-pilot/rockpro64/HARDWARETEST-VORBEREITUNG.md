# RockPro64: Vorbereitung des ersten physischen Hardwaretests

Stand 2026-12-01. **Ein erfolgreicher Bau ist kein Hardwarestart.** Alles hier ist vorbereitet, aber nichts davon ist ausgeführt. Kauf, das Schreiben auf eine echte microSD und jede Brücke am Board brauchen deine gesonderte Freigabe.

## 1. Was vor dem ersten Einschalten feststehen muss

| Nr. | Punkt | Stand |
|---|---|---|
| V1 | Bootkette vollständig aus Quellen gebaut (TPL, SPL, TF-A BL31, U-Boot), Wiederholungsbau verglichen | siehe `BL31-GSTREAMER.md` |
| V2 | Hardware nach Einkaufsliste (README Abschnitt 8), vor allem der **USB-UART-Adapter mit 1,5 Mbaud** | **nicht gekauft**, Freigabe nötig |
| V3 | Freigabe zum Schreiben von `disk.img` auf eine eigene microSD | **offen** |
| V4 | Entscheidung zu Test B0b (Brücke SPI-CLK/GND), nur falls der SPI-Flash beschrieben ist | **offen**, erst nach B0 |

## 2. Serielle Konsole (Pflicht für B0 bis B6)

- **Anschluss:** Pi-2-Leiste der RockPro64:
  - Pin 6 an GND;
  - Pin 8 (UART2 TX) an RX des Adapters;
  - Pin 10 (UART2 RX) an TX des Adapters.
- **Signalpegel:** 3,3 V. **Den 5-V-Anschluss des Adapters nicht verbinden.**
- **Einstellungen:** 1.500.000 Baud, 8N1, ohne Flusssteuerung, mit einem beliebigen Terminalprogramm.
- Mitschnitt jeder Sitzung als Datei, später unter `nachweise/hardware/` ablegen.

## 3. microSD schreiben (erst nach Freigabe)

Werkzeug: `werkzeuge/microsd-schreiben.ps1`. Ohne `-Schreiben` macht es nur einen Trockenlauf.

```powershell
.\werkzeuge\microsd-schreiben.ps1 -Abbild <Pfad>\disk.img -Pruefsumme <sha256 aus sha256.txt>
```

Der Trockenlauf listet die zulässigen Wechselmedien, prüft die Prüfsumme des Abbilds und schreibt nichts.

Das Schreiben selbst (PowerShell als Administrator) verlangt:
- Nummer und Seriennummer der Karte;
- die getippte Bestätigung `SCHREIBEN <Nummer>`.

Danach liest das Werkzeug den beschriebenen Bereich zurück und vergleicht ihn mit dem Abbild. Abgelehnt werden System- und Startdatenträger, Datenträger über 128 GB und alles, was nicht SD, MMC oder USB ist.

## 4. Prüfliste für den ersten Start (Erwartung aus dem Bau, am Board zu bestätigen)

| Schritt | Handlung | Erwartete serielle Ausgabe | Bestanden, wenn |
|---|---|---|---|
| B0 | ohne Karte einschalten | nichts, oder ein Bootloader aus dem SPI-Flash | dokumentiert. Startet etwas aus dem SPI, ist Test B0b zu entscheiden; der SPI-Flash wird nie beschrieben |
| B1 | mit Karte einschalten | `U-Boot TPL 2026.01`, danach Meldungen der LPDDR4-Initialisierung | TPL meldet RAM ohne Absturz. **Das ist der Kernnachweis der freien Bootkette** |
| B2 | – | `U-Boot SPL 2026.01`, Laden von `u-boot.itb` von MMC, dann `NOTICE:  BL31: v2.14.0(release):v2.14` | BL31 aus dem eigenen Bau meldet sich, ohne Rockchip-Binärteil |
| B3 | – | `U-Boot 2026.01`, `TVS-UBOOT ziel=A` | microSD ist `mmc 1` |
| B4 | – | `Verified OK` für das FIT `tvs` | Signatur gegen den Schlüssel im U-Boot-Devicetree geprüft |
| B5 | Linux startet | Kernel 6.18.7, Systempartition A, dm-verity aktiv | Oberfläche auf HDMI |
| B6 | Negativtests (manipuliertes, unsigniertes, fremdes FIT; Zähler) | Ablehnung und Rückfall | wie im Emulator |
| RV1 | `tvs-vdec-pruefung` | zwei Request-API-Geräte (H.264/VP9 und VP8/MPEG-2) | `zustandslos 1`, `request_api 1` |
| RV3 | Testvideo H.264 abspielen | Status `dekoder=v4l2request` | 10 min ohne verworfene Bilder, CPU-Last deutlich unter Software |
| RV4 | HEVC-Datei | Status `software-ersatz` | Rückfall arbeitet |

Weitere Schritte (A/T/I/N, R1–R6, D1) wie in README Abschnitt 6.

## 5. Was bis zum ersten physischen Test noch fehlt

1. **Kauf** der Hardware (README Abschnitt 8), Freigabe offen.
2. **Freigabe zum Schreiben** von `disk.img` auf die eigene microSD.
3. Am Board, in dieser Reihenfolge: B0 → B1 → B2 → B3. Erst B1 zeigt, ob die freie LPDDR4-Initialisierung mit dem RAM-Baustein des gelieferten Boards arbeitet. Das ist das größte technische Risiko (Lizenzprüfung, Abschnitt 3).
4. Der Request-Videoweg ist übersetzt und statisch geprüft. Ob GStreamer am Board die Elemente `v4l2sl*` anlegt und die Ausgabe stimmt, zeigen erst RV1 bis RV4.
5. Keine Änderung an SPI-Flash, eMMC oder eFuses; kein produktiver Schlüssel. Die Abbilder tragen den öffentlichen Testschlüssel.
