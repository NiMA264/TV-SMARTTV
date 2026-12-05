# Eigenes TV-System 0.8.0: Emulatornachweise (2026-11-25)

Abbild `dist/os/0.8.0/disk.img`, SHA-256 `592142bf4353c874f73a1386e03eb2aa7dedc79efab455a02796688bda144827`
(Bauprotokoll `bau/bau-20261125T074241Z.log` und `.sha256`; sechs inkrementelle Bauten an diesem Tag, jeder
mit eigenem Protokoll). Emulator QEMU x86_64 per TCG (ohne KVM),
512 MB RAM, 2 vCPU. **Ein Emulatorerfolg ist kein Nachweis für einen Fernseher oder TV-SoC.**

Werkzeug: `node werkzeuge/os-abnahme-08.mjs` (`npm run os-abnahme`), Teile `start`, `einstellungen`, `medien`,
`update`, `fehler`. Bedient wird nur über simulierte Fernbedienungstasten (QMP `send-key`). Ausgewertet werden
die Ereigniszeilen `TVS:…` der seriellen Konsole, Bildschirmfotos und die Tonaufnahme am Audioausgang.

## Ergebnis

| Lauf | Testskript | Ergebnis |
|---|---|---|
| `abnahme-02` | endgültig | **84 PASS, 0 FAIL**, 1 021 s |
| `abnahme-01` | vorletzte Fassung | 80 PASS, 3 FAIL: siehe „Abweichungen der Läufe“ |
| `probe-01` … `probe-09` | Entwicklung des Testskripts | Teilläufe; siehe „Probeläufe“ |

## Nachweise je Anforderung (`abnahme-02`)

### A1 Persistente Einstellungen

| Prüfung | Ergebnis |
|---|---|
| Sprache, Schrift, Lautstärke, Darstellung, Netz (statisch 10.0.2.50) gespeichert | PASS, jeweils `gespeichert=1`, `bestaendig=1` |
| kontrollierter Neustart über init | PASS: alle Werte aus der Datei, Darstellung fest „flach“, statische Adresse wieder aktiv |
| hartes Ausschalten (QMP `quit`, kein Herunterfahren), danach Kaltstart | PASS: Quelle `datei` |
| Abbruch mitten im Schreiben (halbe temporäre Datei, Prozess endet mit 70) | PASS: alte Fassung bleibt gültig (Lautstärke 60 vor und nach dem Abbruch) |
| Hauptdatei beschädigt (ein Zeichen ersetzt) | PASS: Prüfsumme erkennt es, Quelle `sicherung` mit Fehlermeldung |
| Haupt- und Sicherungsdatei beschädigt | PASS: Quelle `vorgabe_nach_fehler`, Standardwerte |
| ohne Datenpartition (Superblock in der Schreibschicht genullt) | PASS: Fehler gemeldet, flüchtiger Betrieb, Vorgaben |
| Wiederherstellungsmodus setzt Datei und Sicherung zurück | PASS |

### A2 Netzwerk

| Prüfung | Ergebnis |
|---|---|
| Schnittstellen aus dem Kernel | PASS: `eth0` (ethernet, MAC 52:54:00:12:34:56); zusätzlich `sit0` (Tunnel des Kernels, als „sonstige“ angezeigt) |
| DHCP-Adresse, Präfix, Gateway, DNS, Status | PASS: 10.0.2.15/24, Gateway 10.0.2.2, DNS 10.0.2.3, `dhcp=1` |
| Verbindungsdiagnose | PASS: Schnittstelle, Leitung, Adresse ok; Gateway antwortet auf Ping; DNS `example.org` aufgelöst (abhängig vom Internetzugang des Prüfrechners, keine Abnahmebedingung) |
| Leitung getrennt (`set_link off`) | PASS: Status `verbindung=0`, Diagnose meldet `leitung=fehler`, Gateway nicht erreichbar |
| Leitung wieder da | PASS: dieselbe Adresse |
| statische Adresse per Fernbedienung eingegeben (Ziffernfelder) und übernommen | PASS: `ip` meldet 10.0.2.50/24, DHCP-Dienst beendet |
| falsches Gateway 10.0.2.99 | PASS: Diagnose meldet `gateway=fehler … nicht erreichbar` |
| statisch übersteht Neustart, Rückkehr zu DHCP | PASS: nach Neustart 10.0.2.50, danach wieder 10.0.2.15 vom DHCP-Server |

Kein Zustand ist simuliert: Jede Angabe stammt aus sysfs, `getifaddrs`, `/proc/net/route`, `ip`, `udhcpc`, `ping`
oder `nslookup` im Gast.

### A3 Echte Medienwiedergabe

| Prüfung | Ergebnis |
|---|---|
| Mediathek aus `/usr/share/tvs/medien` und `<daten>/medien` | PASS: 7 Dateien |
| Film MPEG-4 Part 2 + AAC 48 kHz Stereo, 480x270, 25 Bilder/s | PASS: dekodiert, 106 Bilder in 4,3 s angezeigt, 3 verworfen |
| Bild ändert sich, eingebrannter Zeitstempel passt zur Position | PASS (`j01`, `j02`) |
| Pause (OK) | PASS: Position 5 830 → 5 830 ms, 0,000 % Bildänderung |
| Fortsetzen (Wiedergabetaste `audioplay`), 10 s vor (rechts), Stopp (`audiostop`) | PASS |
| FLAC ohne Bild; AVI mit MJPEG und MP2 44,1 kHz Mono | PASS |
| abgeschnittene Datei | PASS: `medien_unvollstaendig` (6 933 von 20 000 ms), kein Absturz |
| unbekanntes Format; Datei nur mit Untertitelspur | PASS: `medien_unbekannt`; `medien_keine_spur` |
| **Ton am Audioausgang des Emulators** | PASS: Tonfolge 1000 Hz (Film) 10,5 s → 660 Hz (FLAC) 3 s → 440 Hz (AVI) 2,5 s → 1000 Hz (abgeschnittener Film) 6,5 s (Goertzel je 0,5 s) |
| Ressourcen beim Film | CPU 52 % (Summe über 2 vCPU, TCG), RSS 18 MB |

Der Ton-Nachweis zeigt, dass genau die gewählten Dateien dekodiert und ausgegeben wurden: Jede Datei hat einen
eigenen Ton, den der Prüfer am Ausgang wiederfindet. Keine Vorschau und keine Animation.

### A4 Adaptive grafische Oberfläche (LVGL 9.6, Software-Rendering)

Fähigkeitsprüfung beim Start per Probezeichnung (`lv_snapshot`): Deckkraft 1, Unschärfe 1 (Streifenmuster
geglättet: Spanne 37 statt 255), Schatten 1, Transformation 1, höchste Stufe 3.

| Stufe | Taste bis Bild p95, Fokus (24 Proben) | Bildaufbau p95 | Ansichtswechsel p95 | RSS |
|---|---|---|---|---|
| 0 flach | 83 ms | 39 ms | 148 ms | 4 900 kB |
| 1 Glas | 74 ms | 36 ms | 116 ms | 4 904 kB |
| 2 Milchglas | 74 ms | 34 ms | 190 ms | 4 908 kB |
| 3 räumlich | 139 ms | 77 ms | 155 ms | 4 924 kB |

- Startmessung (nur Bildaufbau, 8 Fokuswechsel): räumlich p95 59 ms → Stufe 3 gewählt.
- Im Betrieb (automatische Wahl, Fokus und Ansichtswechsel): p95 161 ms → **ein Rückfall auf Milchglas**, beständig
  gespeichert. Ein Rückfall kam nur nach gemessener Überschreitung (Prüfung B0).
- 20 Tasten in 81 ms gesendet: alle 20 verarbeitet, Ziel erreicht, kein Absturz.
- Fotos: `b00-stufe-flach.png` … `b03-stufe-raum.png`.

Unter TCG liegt die Zeit von Taste bis Bild nahe an der Grenze von 100 ms. Die Werte gelten für die
Emulation, nicht für einen Fernseher.

### A6 Aktualisierung A/B und Wiederherstellung

| Prüfung | Ergebnis |
|---|---|
| gültiges Paket (`0.8.0-u1`) über die Oberfläche | PASS: prüfen → schreiben → kontrollieren → fertig in 12,4 s |
| kontrollierter Neustart in Partition B, Probestart, Bestätigung | PASS: GRUB `ziel=B probe=B rest=2`, `bestaetigt` mit Version 0.8.0-u1 |
| Einstellungen über das Update | PASS |
| weiterer Neustart bleibt auf B | PASS: `aktiv=B`, kein Probestart |
| hart ausgeschaltet in der Schreibphase | PASS: danach startet A unverändert (`ziel=A probe=`); erneuter Versuch gelingt vollständig |
| ein Byte der Nutzdaten gekippt | PASS: `update_pruefsumme`, nichts umgeschaltet, kein Neustart |
| Update ohne Oberfläche (startet, wird nie bereit) | PASS: 3 Probestarts, 3 Fehlstarts der Überwachung (je 90 s), Rückfall auf A nach 333 s; Einstellungen erhalten; Oberfläche zeigt den Rückfall |
| Update ohne init (Kernel-Panik) | PASS: 3 Probestarts, 3 Kernel-Paniken (`panic=5`), Rückfall auf A nach 64 s |
| Absturz der Oberfläche | PASS: protokolliert, init startet neu |

## Abweichungen der Läufe

- `abnahme-01`, B: Die flache Stufe hatte bei 12 Proben einen Ausreißer von 157 ms. Bei 12 Proben ist p95 der
  Höchstwert. Das Testskript misst seitdem 24 Proben je Stufe, also mindestens das Fenster der Rückfallregel (20);
  die Grenze von 100 ms blieb unverändert. In `abnahme-02` lag flach bei 83 ms.
- `abnahme-01`, F/G: Das Testskript las beim Öffnen der Netzwerkansicht den Fokus aus der Zeit vor dem Neustart,
  weil die Ansicht ihr Ereignis `netz` vor `ansicht` meldet. G scheiterte als Folge (DHCP war nicht wiederhergestellt).
  Behoben durch Warten auf `ansicht` und `fokus` ab dem Tastendruck.
- Die Rechnerlast über `Win32_Processor.LoadPercentage` lieferte durchgehend 0 %. Der Wert ist unbrauchbar; die
  Last des Prüfrechners ist für diese Läufe **nicht** belegt (Planung P0.4 bleibt offen).

## Probeläufe

Während der Entwicklung fanden die Probeläufe zwei echte Fehler im System, beide behoben:

1. **Spieler (`probe-06`)**: Bild und Ton blockierten sich gegenseitig. Der Tonpuffer lief 2 s voraus, die
   Bildwarteschlange war voll, und eine Notregel verwarf fast jedes Bild (2 von 490 angezeigt). Der Spieler wurde
   auf einen Lesefaden mit getrennten Paketwarteschlangen und je einen Dekoderfaden umgebaut (`probe-07`: 103
   angezeigt, 5 verworfen).
2. **Aktualisierungsansicht (`probe-08`)**: Absturz mit Code 139 beim Öffnen. `update_ab.c` las den 4-KiB-Kopf
   des Mediums in einen 2-KiB-Puffer. Behoben.

Die übrigen Fehlschläge der Probeläufe lagen im Testskript: Ereignisreihenfolge, veraltete Fokusereignisse,
Menütaste in den Einstellungen, eine Kernelmeldung in derselben Zeile wie ein Ereignis. Die Kernelkonsole meldet
seitdem nur noch ab `loglevel=5`, und der Parser liest JSON auch mit angehängtem Text.

## Speicher

| | Wert |
|---|---|
| WSL-vhdx nach allen Läufen | 38,90 GB (Rahmen 55 GB); vor Phase 2: 37,80 GB |
| `/opt/tvsmart/laeufe` (Schreibschichten und Medien aller Läufe seit 0.7.0) | 2,7 GB |
| `dist/os/0.8.0` | 318,5 MB (disk.img, bzImage, rootfs.ext2, Lizenzen) |
| `docs/nachweise/0.8.0/os` | 33 MB, davon 25,6 MB Tonaufnahmen |
