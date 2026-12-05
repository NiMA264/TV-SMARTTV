# Hardwaretestplan ODROID-C4 (0.9.1, M1 bis M5)

Voraussetzungen: Kauf (F1), Download der Bootloader-Bausteine (F2) und Schreiben auf die **eigene** microSD-Karte (F4), jeweils gesondert freigegeben. Bis dahin wird nichts davon ausgeführt.

## Grundregeln

- Gestartet wird **nur** von der eigenen microSD-Karte. Es steckt kein eMMC-Modul.
- Auf dem Board wird nichts beschrieben:
  - kein eFuse;
  - kein SPI-Flash;
  - kein Secure Boot.
- Der Devicetree des Systems schaltet den eMMC-Steckplatz ab. Im Kernel sind eFuse-Treiber, SPI-Flash und `/dev/mem` abgeschaltet.
- Jede Prüfung hinterlässt einen Nachweis:
  - serielles Protokoll (115200 8N1, USB-UART 3,3 V an der Debug-Leiste);
  - Foto;
  - Messdatei.

  Nachweise kommen nach `docs/nachweise/0.9.1/odroid-c4/`.
- Ein Fehlschlag bleibt dokumentiert. Grenzen und Zeiten werden ohne Messung nicht geändert.
- Strom wird immer am Netzteil getrennt, die Karte nie im Betrieb gezogen. Ausnahme ist R3, dort gehört das zum Test.

## Aufbau

| Teil | Anschluss |
|---|---|
| Netzteil 12 V / 2 A | DC-Buchse |
| USB-UART 3,3 V | Debug-UART-Leiste (GND, TX, RX; **VCC nicht verbinden**) |
| Bildschirm oder Fernseher | HDMI. Ein Fernseher dient nur als Anzeige, es wird nichts darauf installiert |
| Netzwerk | Ethernet an einen Router mit DHCP |
| IR-Fernbedienung | NEC, Tastenbelegung `rc-odroid` |
| USB-Stick | nur für die Tests R2/R4 (Wiederherstellung und Installation) |

## B: Start

| Nr. | Prüfung | Durchführung | Bestanden, wenn |
|---|---|---|---|
| B0 | Lieferzustand, ohne Karte | Board ohne microSD einschalten, seriell mitschreiben | Das Boot-ROM meldet sich und startet **kein** System, weil kein Bootloader im Bordspeicher liegt. Damit ist offener Punkt V7 (SPI-Flash) geklärt. Fotos von Ober- und Unterseite, Revision notiert |
| B1 | U-Boot von microSD | Karte mit `disk-c4.img` einstecken, einschalten | Seriell erscheint `U-Boot 2026.01` mit Kennung `odroid-c4/hc4`, ohne Wartezeit und ohne Abbruchmöglichkeit |
| B2 | SD ist `mmc 0` | Protokoll von B1 | Die Zeile `TVS-UBOOT ziel=A ...` erscheint. Steht stattdessen `kernel_fehlt`, ist `tvs_mmc` falsch: offener Punkt O3 |
| B3 | Signaturprüfung | vier vorbereitete Karten: FIT gültig, manipuliert, unsigniert, fremd signiert | Nur das gültige FIT startet. Die anderen zeigen `kernel_fehlt` und wechseln auf B oder in die Wiederherstellung, wie in der QEMU-Abnahme |
| B4 | Anti-Rollback | Karte mit Folge 700 bei Mindestzähler 799 | `TVS-UBOOT veraltet`, kein Start |
| B5 | Kernel und dm-verity | Protokoll | `TVS:wurzel` meldet Gerät `dm-0`, nur lesbar, und die Verity-Wurzel aus `system.werte` |
| B6 | Startzeit | vom Einschalten bis zum Startbildschirm | gemessen und dokumentiert, ohne Sollwert |

## A: Bild

| Nr. | Prüfung | Bestanden, wenn |
|---|---|---|
| A1 | HDMI-Ausgabe | Die Oberfläche zeigt den Startbildschirm. Die Ansicht System nennt `odroid-c4 (referenzhardware)` und Kernel `6.18.7-tvsmart` |
| A2 | Auflösungen | Ergebnis an einem 1080p- und einem 4K-Bildschirm: gewählte Betriebsart laut Protokoll (DRM) |
| A3 | Darstellungsstufe | Messwert der Bildzeit ist im Protokoll; die Stufe wird ohne Eingriff gewählt |

## T: Ton

| Nr. | Prüfung | Bestanden, wenn |
|---|---|---|
| T1 | Tonkarte | `aplay -l` (Wiederherstellungskonsole oder Protokoll der Oberfläche) zeigt die AXG-Karte mit HDMI-Ausgang |
| T2 | Testton | „Ton abspielen“ ist am HDMI-Gerät hörbar; Pegel und Dauer stehen im Protokoll |
| T3 | Ton zum Video | Ton zur Videodatei läuft synchron, Abweichung laut Protokoll der Wiedergabe |

## V: Video (Hardware-Dekoder)

| Nr. | Prüfung | Bestanden, wenn |
|---|---|---|
| V1 | Schnittstelle | `tvs-vdec-pruefung`: ein Gerät mit `treiber "meson-vdec"`, `zustandsbehaftet 1`, `dec_cmd_stop 1`, `source_change 1`, `ffmpeg_v4l2m2m 1` |
| V2 | Ende-zu-Ende MPEG-2 | `tvs-vdec-pruefung --dekodiere`: `nachgewiesen 1`, gleiche Bildzahl, `psnr_y_min` mindestens 40 dB |
| V3 | H.264 1080p | `tvs-vdec-pruefung --datei h264-1080p.mp4 --bilder 300` (Testdatei aus D4): `nachgewiesen 1`; `ms_hw` und `ms_sw` dokumentiert |
| V4 | VP9 1080p | wie V3 mit einer VP9-Datei |
| V5 | Wiedergabe in der Oberfläche | Das Ereignis `medien_oeffnen` meldet `dekoder "v4l2m2m"`; 10 min ohne verworfene Bilder; CPU-Last im Protokoll |
| V6 | Rückfall | HEVC-Datei: `dekoder "software-ersatz"`, Wiedergabe in Software, Leistung gemessen |

## N: Netzwerk

| Nr. | Prüfung | Bestanden, wenn |
|---|---|---|
| N1 | Verbindung | Die Ansicht Netzwerk zeigt `eth0` mit Adresse per DHCP, Gateway und DNS |
| N2 | Namensauflösung | Die Prüfung gegen `netz.pruefname` gelingt |
| N3 | Neu verbinden | Kabel ab und wieder an: Zustand wird erkannt, Oberfläche bleibt bedienbar |

## I: Fernbedienung

| Nr. | Prüfung | Bestanden, wenn |
|---|---|---|
| I1 | IR-Empfänger | Hoch, Runter, Links, Rechts, OK, Zurück und Home bedienen die Oberfläche. Unbekannte Tasten sind im Protokoll notiert und werden im Profil ergänzt |
| I2 | Zuverlässigkeit | 100 Tastendrücke aus 3 m ohne verlorene oder doppelte Taste |
| I3 | HDMI-CEC | **offener Punkt O5:** CEC braucht eine Einrichtung im System, die noch fehlt. Geprüft wird nur, ob das CEC-Gerät vorhanden ist |
| I4 | USB-Tastatur | Pfeiltasten, Enter und Esc wirken wie die Fernbedienung |

## R: Recovery und Aktualisierung

| Nr. | Prüfung | Bestanden, wenn |
|---|---|---|
| R1 | A/B-Aktualisierung | Testpaket (Ed25519-Testschlüssel) vom USB-Stick auf B, Probestart, Bestätigung, Mindestzähler steigt (`TVS-UBOOT zaehler`) |
| R2 | Rückfall | defektes System B: nach drei Versuchen zurück auf A, Meldung in der Oberfläche |
| R3 | Watchdog | erzwungener Hänger der Oberfläche: Neustart durch den Watchdog, Zählung `wache` |
| R4 | Wiederherstellung | A und B unbrauchbar: U-Boot startet die Wiederherstellung aus Partition 6. Werkseinstellungen stellen die Datenpartition her |
| R5 | Installation | Wiederherstellung vom USB-Stick (`installation.img`) richtet eine leer gemachte Kopie der Karte ein. Bootloaderbereich und Zählerbereich der Karte bleiben dabei unverändert (SHA-256 vorher und nachher) |
| R6 | Unberührtheit | Karte entfernt: Das Board verhält sich wie in B0 |

## E: Erweiterung HDMI, IR, CEC, Ton (Stand 2026-11-30, offline vorbereitet)

Werkzeuge im C4-Abbild:
- `/usr/libexec/tvs-hw-bericht`: nur lesend, Zeilen `TVS:hw`;
- `tvs-cec`;
- `tvs-vdec-pruefung`;
- Init-Skript `S09cec`, eine Zeile `TVS:cec` beim Start.

| Nr. | Prüfung | Durchführung | Bestanden, wenn |
|---|---|---|---|
| E1 | HDMI-Erkennung | `tvs-hw-bericht` | `TVS:hw anzeige card0-HDMI-A-1 status=connected` mit Modusliste |
| E2 | Hotplug | HDMI ab und wieder an, Oberfläche läuft | Anzeige kehrt ohne Neustart zurück, sonst als Mangel notiert |
| E3 | Modusauswahl | 1080p-Bildschirm, 4K-Bildschirm, Bildschirm ohne EDID (falls vorhanden) | gewählte Auflösung im Protokoll; ohne EDID: definiertes Ersatzverhalten |
| E4 | Overscan und Bildränder | Testbild der Oberfläche an einem Fernseher, nur als Anzeige | Ränder sichtbar oder als Einstellungsbedarf notiert |
| E5 | Ton über HDMI | `tvs-hw-bericht` (`TVS:hw ton`), Testton links/rechts | Karte vorhanden; beide Kanäle hörbar; kein Knacken beim Start/Stopp |
| E6 | Tonformate | Testdateien mit 44,1 kHz und 48 kHz | Wiedergabe ohne Tonhöhenfehler (Abtastratenwandlung) |
| E7 | IR-Protokoll | `tvs-hw-bericht` (`TVS:hw fernbedienung`) | `rc0` mit Treiber `meson-ir`, Tabelle `rc-odroid`, Protokoll NEC aktiv |
| E8 | IR-Tastenzuordnung | jede Taste der Fernbedienung einmal | Protokoll der Oberfläche nennt die Taste; nicht zugeordnete Codes für `profil.conf` notiert |
| E9 | IR-Reichweite und Winkel | 1 m, 3 m, 5 m; 0° und 30° | je 20 Tastendrücke ohne Verlust |
| E10 | CEC-Adapter | Zeile `TVS:cec` beim Start | `zustand "eingerichtet"`, gültige physische Adresse (z. B. `1.0.0.0`), `rc_weiterleitung 1` |
| E11 | CEC-Tasten | Fernbedienung des Fernsehers: Pfeile, OK, Zurück | erscheinen als Eingabe (`TVS:hw eingabe` zeigt ein CEC-Gerät) und bedienen die Oberfläche. Geprüft wird an zwei Fernsehern verschiedener Hersteller, nur als Anzeige, ohne Installation |
| E12 | CEC ohne Fernseher-Unterstützung | Bildschirm ohne CEC | `tvs-cec` meldet einen Fehler oder keine Adresse, die Oberfläche läuft normal weiter |
| E13 | Keine CEC-Befehle an den Fernseher | Protokoll | `tvs-cec` sendet nichts. Der Fernseher schaltet weder ein noch um |

## D: Dauerlauf


| Nr. | Prüfung | Bestanden, wenn |
|---|---|---|
| D1 | 12 h Oberfläche mit Videowiedergabe | kein Absturz, kein Watchdog-Neustart; Temperatur (thermal zone) stündlich im Protokoll |
