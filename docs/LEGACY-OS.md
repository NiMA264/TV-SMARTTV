# Technische Spezifikation: eigenständiges Legacy-Smart-TV-System

Stand 0.6.0. **Spezifikation, keine Implementierung. Es gibt kein bootfähiges Abbild.**
Grade: **Q** belegt durch Quelle, **M** hier gemessen, **E** Entwurf ohne Messung.

## 1. Geltungsbereich

Das System ersetzt das Betriebssystem eines Fernsehers. Es ist weder App noch Launcher.
Es ist hardwareabhängig: ein Abbild je Board-Support-Paket (BSP), nie je Marke.

| | App | Launcher | Betriebssystem |
|---|---|---|---|
| läuft in | Herstellersystem | Herstellersystem | eigenem Kernel |
| Treiber kommen von | Hersteller | Hersteller | BSP |
| Rückweg | deinstallieren | Original wählen | Recovery nach [RECOVERY](RECOVERY.md) |
| Stand | Emulator, Simulator | nicht implementiert | spezifiziert |

## 2. Schichten

| Schicht | Aufgabe | Wahl | Hardwareabhängig |
|---|---|---|---|
| S0 Boot-ROM, Secure Boot | erste Stufe | unverändert. Verlangt es Herstellersignaturen, endet das Projekt für dieses Board | ja |
| S1 Bootloader | Platz wählen, Versuche zählen | vorhandener Bootloader, nur wenn er das unverändert kann | ja |
| S2 Kernel | SoC, Speicher, Treiber | Linux aus Mainline oder Herstellerquellen mit geklärter Lizenz | ja |
| S3 Basissystem | Start, Überwachung, Gerätedateien | Buildroot, musl, BusyBox (E) | nein |
| S4 HAL | feste Schnittstellen zum BSP | siehe Abschnitt 3 | Schnittstelle nein, Umsetzung ja |
| S5 Dienste | Medien, Netz, Updates, Einstellungen | je ein Prozess ohne root (E) | nein |
| S6 Oberfläche | Bereiche, Fokus, Texte | schlank: LVGL und C. Web: WPE WebKit mit Cog | nein |

Bedienlogik und Texte kommen aus derselben Quelle wie heute (`runtime/kern.js`, `runtime/texte.json`).
Eine dritte Umsetzung muss denselben Vergleichstest bestehen wie Java.

## 3. Schnittstellen der Hardwareabstraktion

| Schnittstelle | Operationen | Bevorzugte Kernel-API | Pflicht |
|---|---|---|---|
| anzeige | modi, setzeModus, zeige | DRM/KMS, sonst fbdev | ja |
| panel | an, aus, helligkeit | Backlight-Klasse | ja |
| eingabe | ereignisse als links, rechts, hoch, runter, ok, zurueck, seite_vor, seite_zurueck | evdev, rc-core | ja |
| ton | ausgaenge, oeffne, lautstaerke, stumm | ALSA | ja |
| energie | standby, aufweckgrund, watchdog | Herstellerprotokoll | ja |
| speicher | zustand, aktiverPlatz | MTD, Blockgeräte | ja |
| netz | zustand, adressen | rtnetlink, nl80211 | für Smart-Funktionen |
| decoder | formate, oeffne, gib, pause | V4L2 mem2mem | für Video |
| eingaenge | liste, waehle (HDMI, AV) | herstellereigen | für den TV-Ersatz |
| tuner | suche, waehle | DVB-API | für den TV-Ersatz |

Regeln:

- Jede Operation meldet `ok`, `nicht-vorhanden` oder `fehler`, nie stillen Erfolg.
- Das BSP beschreibt seine Fähigkeiten maschinenlesbar, die Oberfläche zeigt nur diese.
- Ohne eine Pflichtschnittstelle wird kein Abbild gebaut.

## 4. Startablauf

1. S0 prüft und startet S1 unverändert.
2. S1 liest den aktiven Platz und den Versuchszähler.
3. Der Kernel startet, der Watchdog läuft vor allen Diensten.
4. Anzeige und Eingabe starten, danach die Oberfläche.
5. Gesund heißt: Bild gesetzt, Taste verarbeitbar, Watchdog bedient. Erst dann wird der Versuch bestätigt.
6. Sonst schaltet S1 auf den anderen Platz, danach in die Recovery.

## 5. Speicheraufteilung

| Bereich | Schreibbar | Anmerkung |
|---|---|---|
| Boot-ROM, Bootloader, Sicherheitsdaten | nie | Herstellerbesitz |
| Panel, Kalibrierung, MAC, Geräteschlüssel | nie | nur sichern, nie veröffentlichen |
| Recovery | nie durch normale Updates | eigenständig startbar |
| System A und System B | nur der inaktive Platz | gleich groß, nur lesend eingehängt |
| Daten | ja | Verlust darf den Start nicht verhindern |
| Startzustand | ja, ausfallsicher | redundant gespeichert |

## 6. Hardwareanforderungen

| Funktion | Mindestens nötig | Grad |
|---|---|---|
| TV-Oberfläche, schlank | 1280x720 Framebuffer (rund 3,7 MB je Puffer bei 32 Bit), keine GPU | E, Puffer berechnet |
| TV-Oberfläche, Web | OpenGL ES 2 und Pufferweitergabe | Q, WPE-Vortrag, siehe Quellen |
| Netzwerk | Schnittstelle mit Treiber und Firmware, TLS, gültige Uhrzeit | E |
| Medien | Hardwaredecoder für H.264 1080p, Audiopfad. Referenzbilder können über 10 Puffer zu je rund 3,1 MB brauchen | E, Puffer berechnet |
| Fernbedienung | IR-Empfänger mit dekodierbaren Codes, Aufwecken aus Standby | E |
| Gesamt schlank | 128 MB RAM, 128 MB Flash | E |
| Gesamt Web | 768 MB RAM, 1024 MB Flash | E |

Vergleichswerte von 0.5, nur für die App auf Android: PSS nativ 7 und 19 MB, WebView 45 und 65 MB
(API 23 und 34, M). Sie enthalten weder Kernel noch Systemdienste und sind kein Gesamtbedarf.

Folge: Boards mit 8 oder 16 MB Flash erreichen auch das schlanke Profil nicht.

## 7. Untersuchung: schlankes Linux

| Variante | Vorteil | Hindernis | Urteil |
|---|---|---|---|
| Buildroot, LVGL, Mediendienst | klein, keine GPU nötig | Decoder, Panel, Standby | bevorzugter Entwurf |
| Buildroot, WPE und Cog | vorhandene Web-Runtime | RAM, GLES-Treiber, Sicherheitsupdates der Engine | nur große Boards |
| eigene Oberfläche auf Herstellerkernel und -system | Treiber bleiben | verändert Firmware, Schnittstellen unbekannt | gesperrt |
| Mainline-Linux | wartbar | für TV-SoCs höchstens Grundstützung gefunden | noch nicht tragfähig |
| Linux für TV-Boxen übernehmen | fertige Systeme | anderer SoC-Aufbau, kein Panel, kein Tuner | nicht übertragbar |

## 8. Sicherheit

- Kein Umgehen von Secure Boot, Signaturen, HDCP, CI+ oder DRM.
- Kein Kopieren von Geräteschlüsseln. DRM-Dienste gelten als nicht verfügbar.
- Updates sind signiert. Test- und Releasekanal sind getrennt, Rückstufung nur als definierte Recovery.
- Kein Fernzugang und keine Debug-Schnittstelle im Release.

## 9. Abnahmestufen eines späteren Systems

| Stufe | Nachweis | Gerät wird verändert | Stand |
|---|---|---|---|
| O0 | Spezifikation | nein | erreicht |
| O1 | reproduzierbares Abbild in QEMU, Oberfläche und Eingabe | nein | offen |
| O2 | BSP auf Entwicklerboard desselben SoC | nur Entwicklerboard, nach Freigabe | offen |
| O3 | flüchtiger Start ohne Schreiben | nach Freigabe | offen |
| O4 | Vollsicherung und erprobte Wiederherstellung | nach Freigabe | offen |
| O5 | Installation auf Opfergerät | nach gesonderter Freigabe | offen |

QEMU beweist keinen TV-Treiber. O1 macht keine Hardware unterstützbar.

## Quellen

- [LVGL: Anforderungen](https://docs.lvgl.io/9.5/introduction/requirements.html), gelesen als Suchauszug: ab 64 kB Flash. Sie gelten für die Bibliothek allein.
- [Digi: Cog und Speicher](https://docs.digi.com/resources/documentation/digidocs/embedded/dey/3.0/cc8x/yocto_t_webkit-use), Suchauszug.
- [Vortrag zu WPE auf Embedded](https://www.slideshare.net/slideshow/embedding-wpe-webkit-from-bringup-to-maintenance/267644796), Suchauszug.
- [U-Boot Startzähler](https://docs.u-boot-project.org/en/latest/api/bootcount.html) und [RAUC](https://rauc.readthedocs.io/en/v1.12/integration.html), Suchauszüge.
- Einen offiziellen Mindest-RAM für WPE, Cobalt oder Buildroot fand die Recherche nicht.
- Hardwarebelege: [Matrix](HARDWAREMATRIX.md).
