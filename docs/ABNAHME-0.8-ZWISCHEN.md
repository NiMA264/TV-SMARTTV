# Zwischenabnahme TV-SMARTTV 0.8.0, Phase 2: eigenständiges TV-Betriebssystem

Stand 2026-11-25. Branch `entwicklung/0.7.0`, nur lokale Commits. Kein Merge nach `main`, kein Push, kein Tag,
keine Installation auf realen Fernsehern, keine Änderung an realer TV-Hardware.

Nummern wie im Auftrag: A1 Einstellungen, A2 Netzwerk, A3 Medien, A4 Oberfläche, A6 Aktualisierung.
In `docs/PLANUNG-0.8.md` sind dieselben Punkte anders nummeriert (dort A4, A3, A2, A1, A6).

## Ergebnis auf einen Blick

| Abnahmekriterium aus dem Auftrag | Ergebnis | Beleg |
|---|---|---|
| Einstellungen überstehen einen vollständigen QEMU-Neustart | erfüllt: kontrollierter Neustart und hartes Ausschalten | `abnahme-02` D, F, G |
| Netzwerkschnittstelle wird tatsächlich erkannt, realer Status angezeigt | erfüllt: Werte aus Kernel und `ip`, Kabel ab/an, falsches Gateway erkannt | `abnahme-02` E, F |
| echte Audio- und Videodatei nachweislich dekodiert und wiedergegeben | erfüllt: MPEG-4/AAC, MJPEG/MP2, FLAC; Ton der Dateien am Audioausgang nachgewiesen | `abnahme-02` J |
| Oberfläche mit simulierten Fernbedienungstasten zuverlässig bedienbar | erfüllt: alle Abläufe nur per Tasten; 20 schnelle Tasten ohne Verlust | `abnahme-02` C und alle Teile |
| adaptive Darstellung auf Basis gemessener Fähigkeiten | erfüllt: Probezeichnung je Effekt, Startmessung, Rückfall im Betrieb nach Messung | `abnahme-02` A, B0, B |
| fehlgeschlagenes Update wird automatisch auf die vorige Version zurückgeführt | erfüllt: Update ohne Oberfläche und Update ohne init kehren nach drei Probestarts zurück | `abnahme-02` N, O |
| bisherige Android- und webOS-Funktionalität unverändert | erfüllt: Quellen unverändert; webOS 6.0 85/0, Android TV 14 118/0 | siehe „Softwaretests“ |

**Gesamt:** Alle Kriterien der Phase sind im Emulator erfüllt. Die offenen Abweichungen stehen unten. Für
Fernseher oder TV-SoCs ist damit nichts belegt.

## 1. Softwaretests

| Prüfung | Ergebnis |
|---|---|
| `npm test` (Node, Windows) | **355/355**: 345 bisherige unverändert bestanden, 10 neue in `test/legacy-os-08.test.js` |
| `npm run os-einheit` (Bauhost WSL) | **69/69**: Einstellungsdatei in C 25, Aktualisierungshelfer gegen Dateien 35, Syntax aller Skripte 9 (`docs/nachweise/0.8.0/os/einheit/einheit-1.txt`) |
| Übersetzung der Oberfläche mit `-Wall -Wextra` | ohne Fehler; Warnungen nur zu möglichem Abschneiden in `snprintf` und zu veralteten LVGL-Aufrufen, die schon 0.7.0 nutzte |

Die neuen Node-Tests prüfen unter anderem die GRUB-Logik in einer Nachbildung (drei Probestarts, dann Rückfall),
die Partitionen (Steuerung, A, B gleich groß, Daten zuletzt), die Übereinstimmung von Profil, GRUB und
Partitionen, die Reihenfolge im Aktualisierungshelfer (Medium prüfen, schreiben, Partition prüfen, erst dann
Probestart), einen Text für jeden Fehlergrund und den eigenen Ton jeder Testdatei.

Die Einheitstests des Helfers prüfen auch: Abbruch durch `kill -9` mitten im Schreiben (kein Probestart, Anfang
der Zielpartition sichtbar ungültig, erneuter Versuch gelingt), abgeschnittenes Medium, Bestätigung,
Rückfallmeldung mit Rücksicherung der Einstellungen und Fehlstart-Überwachung. Außerhalb des Geräts wird nie
ein Neustart ausgelöst (`TVS_NEUSTART`).

**Android und webOS:** `runtime/`, `apps/`, `src/` und die Abnahmewerkzeuge für webOS und Android sind seit
`931d556` unverändert (`git diff --stat 931d556` leer). Zur Kontrolle liefen je ein Lauf:

- webOS 6.0: 85 PASS, 0 FAIL (`docs/nachweise/0.8.0/webos-6.0-os08-regression`)
- Android TV 14: 118 PASS, 0 FAIL (`docs/nachweise/0.8.0/android-erststart/34-34-os08-regression`)

webOS 26 und Android TV 6 liefen in dieser Phase nicht erneut. Ihr letzter Stand ist B3 (je bestanden), und
der Quellstand ist derselbe.

## 2. Emulatornachweise (QEMU x86_64, TCG)

Einzelheiten und Messwerte: `docs/nachweise/0.8.0/os/AUSWERTUNG.md`. Endgültiger Lauf `abnahme-02`:
**84 PASS, 0 FAIL**, Abbild `592142bf…`.

### A1 Persistente Einstellungen
- **Gespeicherte Werte:** Sprache, Schriftgröße, Lautstärke, Darstellung (automatisch oder fest), gemessene
  Stufe mit p95, Netz (DHCP oder statisch mit Adresse, Präfix, Gateway, DNS).
- **Dateiformat:** Format 2 mit CRC-32-Prüfsumme in der letzten Zeile. Geschrieben wird atomar (temporäre
  Datei, `fsync`, `rename`, `fsync` des Ordners). Die vorige gültige Fassung bleibt als `einstellungen.alt`.
- **Laden:** Ist die Hauptdatei gültig, gilt sie. Sonst gilt die gültige Sicherung, sonst die Standardwerte.
  Jeder Rückfall wird gemeldet. Dateien aus 0.7.0 werden übernommen.
- **Im Emulator bestätigt:** Neustart, hartes Ausschalten, Abbruch mitten im Schreiben, eine oder beide Dateien
  beschädigt, fehlende Datenpartition.

### A2 Netzwerk
- **Anzeige:** alle Schnittstellen außer `lo` mit Art und MAC. Für die bevorzugte Schnittstelle kommen Leitung,
  IPv4/Präfix, Gateway, DNS und laufender DHCP-Dienst dazu.
- **Verwaltung:** DHCP oder statisch, mit Ziffernfeldern per Fernbedienung. Die Einstellung wird gespeichert und
  beim Start angewandt.
- **Diagnose:** Schnittstelle, Leitung, Adresse, Gateway (Ping, sonst ARP), Namensauflösung eines im Profil
  genannten Namens. Zum Ziel wird keine Verbindung aufgebaut.
- **Ausführung:** Alles läuft im Hintergrund über `/usr/libexec/tvs-netz`, die Oberfläche bleibt bedienbar.
- **Im Emulator bestätigt:** Kabel ab und an, falsches Gateway, statisch über einen Neustart, Rückkehr zu DHCP.

### A3 Echte Medienwiedergabe
- **Spieler:** FFmpeg aus Buildroot mit Software-Dekodierung. Ein Lesefaden verteilt die Pakete, je ein
  Dekoderfaden arbeitet für Bild und Ton. Der Ton ist die Uhr, verspätete Bilder werden verworfen.
- **Bedienung:** OK oder Wiedergabetaste für Wiedergabe und Pause, runter oder Stopptaste für Stopp,
  links/rechts für ±10 s, Zurück beendet.
- **Fehlerfälle:** Datei fehlt, Format unbekannt, beschädigt, unvollständig, keine Spur, Kodierung oder Bildgröße
  nicht unterstützt. Jeder Fall erscheint als Text und als Ereignis.
- **Testmedien:** Sie entstehen beim Bau aus Testquellen von FFmpeg, ohne fremde Dateien. Jede Datei hat einen
  eigenen Ton.
- **Ressourcen beim Film:** CPU 52 % (Summe über 2 vCPU), RSS 18 MB, 106 Bilder angezeigt, 3 verworfen.

### A4 Adaptive grafische Oberfläche
- **Stufen:** 0 flach (unverändert), 1 Glas (Deckkraft, Verlauf, Lichtkante, Lichtkugeln im Hintergrund),
  2 Milchglas (Hintergrundunschärfe der Engine), 3 räumlich (Schatten, Vergrößerung, Anhebung der fokussierten
  Kachel).
- **Freigabe:** Jede Stufe wird nur freigegeben, wenn eine Probezeichnung beim Start den Effekt tatsächlich
  zeigt. Gewählt wird nach Messung: beim ersten Start der Bildaufbau, im Betrieb die Zeit von Taste bis Bild
  über 20 Tasten.
- **Rückfall:** bei p95 ab 100 ms um eine Stufe. Er wird gespeichert, und die Grundstufe bleibt der sichere
  Rückfall.
- **Einstellung:** Automatisch, Flach, Glas, Milchglas oder Räumlich. Angeboten wird nur, was die Engine kann.
- **Messwerte je Stufe:** Latenz, Bildaufbau, Ansichtswechsel und Speicher, siehe Auswertung.

### A6 Aktualisierung und Wiederherstellung
- **Datenträger:** MBR mit Steuerpartition (GRUB-Konfiguration und `grubenv`), System A, System B (je 96 MB)
  und Daten.
- **Paket:** `TVS-UPDATE-1`, Kopf mit Version, Größe und SHA-256, Nutzdaten ab 1 MiB. Das Medium hängt als
  zweiter Datenträger an.
- **Ablauf:**
  1. das Paket auf dem Medium prüfen;
  2. den Anfang der inaktiven Partition ungültig machen;
  3. in 8-MiB-Schritten schreiben;
  4. die geschriebene Partition erneut prüfen;
  5. die Einstellungen sichern;
  6. erst dann den Probestart in `grubenv` setzen;
  7. kontrolliert über init neu starten.
- **Probestart:** GRUB zählt jeden Probestart vor dem Start herunter (3, 2, 1). Das neue System bestätigt sich
  erst, wenn die Oberfläche bereit ist. Ohne Bereitschaft nach 90 s löst die Überwachung einen Neustart aus;
  eine Kernel-Panik startet nach 5 s neu. Nach drei Versuchen startet GRUB wieder die vorige Partition, meldet
  den Rückfall und stellt die Einstellungen vom Stand vor dem Update her.
- **Im Emulator bestätigt:**
  - gültiges Update mit Bestätigung und dauerhaftem Start von B;
  - Ausschalten mitten im Schreiben, danach startet A, der erneute Versuch gelingt;
  - falsche Prüfsumme wird abgewiesen;
  - Update ohne Oberfläche und Update ohne init kehren automatisch zurück.

## 3. Hardwarekompatibilität

**Auf realer Hardware wurde nichts geprüft.** Es wurde nichts installiert und keine Firmware verändert.

| Bereich | Stand im eigenen System | Was ein TV-SoC zusätzlich bräuchte |
|---|---|---|
| Anzeige | DRM/KMS mit Dumb-Buffern, Software-Rendering | DRM-Treiber des SoC im Kernel; die Stufen 2/3 würden erst auf dem Gerät gemessen |
| Eingabe | evdev; Tastenzuordnung nur im Profil (inkl. Wiedergabe/Stopp) | IR-Empfänger über rc-core mit Keymap |
| Ton | ALSA, Tonstrom 16 Bit | ALSA-Treiber des SoC, ggf. HDMI-Ausgabe |
| Video | FFmpeg Software, bis 1920x1080 laut Profil | Hardware-Dekoder (V4L2 M2M o. ä.) als eigene Umsetzung der Video-Schnittstelle |
| Netz | Kernel-Schnittstellen, BusyBox `udhcpc`/`ip` | WLAN-Verwaltung (wpa_supplicant) fehlt; WLAN wird nur als Art erkannt |
| Speicher und Update | GRUB (BIOS), grubenv, virtio-Blockgeräte | auf ARM-Geräten meist U-Boot mit Bootzähler; dieselbe Logik wäre dort umzusetzen |

Der Kern der Oberfläche nennt weiter keine Geräte, Treiber oder Emulatoren (Test bestanden). Alles
Gerätespezifische steht im Profil `/etc/tvs/profil.conf`.

## Offene Abweichungen

1. **Latenz unter TCG:**
   - Fest auf „räumlich“ liegt Taste bis Bild bei p95 139 ms, über der Grenze von 100 ms.
   - Ansichtswechsel liegen in allen Stufen bei 116–190 ms.
   - Die automatische Wahl fällt deshalb im Betrieb von räumlich auf Milchglas zurück. Das ist so vorgesehen,
     zeigt aber, dass die Emulation keine Aussage über TV-Hardware erlaubt.
2. **Startmessung und Betriebsmessung messen Verschiedenes:**
   - Beim Start wird nur der Bildaufbau gemessen (p95 59 ms für räumlich), im Betrieb die Zeit von Taste bis
     Bild.
   - Deshalb startet ein frisches System mit Stufe 3 und fällt nach etwa 20 Tasten auf Stufe 2 zurück.
3. **Keine Signaturprüfung der Pakete:** nur SHA-256 gegen Beschädigung, nicht gegen Manipulation. Ein
   Signaturschlüssel wurde ohne Freigabe nicht erzeugt.
4. **Kein Watchdog:** Erkannt werden Kernel-Panik und Oberfläche nicht bereit. Ein Hänger vor den Startskripten
   ohne Panik würde nicht erkannt. Dafür bräuchte es einen Hardware-Watchdog (in QEMU z. B. `i6300esb`).
5. **Wiederherstellungsmodus:** Er startet die aktive Partition. Einen Menüeintrag, der gezielt die andere
   Partition startet, gibt es nicht.
6. **Bau:**
   - 0.8.0 wurde inkrementell im Ordner `/opt/tvsmart/bau` gebaut, dem bisherigen Prüfbau von 0.7.0. Der
     Erstbau von 0.7.0 liegt unverändert in `bau-1`; gelöscht wurde nichts.
   - Die Reproduzierbarkeit von 0.8.0 ist nicht geprüft; dafür wäre ein zweiter Vollbau nötig, rund 12 GB.
   - Der alte Paketordner `tvs-oberflaeche-0.7.0` liegt weiter im Bauordner.
7. **Testmedien:** Sie werden mit dem FFmpeg des Zielsystems über den musl-Lader erzeugt. Das geht nur, wenn
   der Bauhost dieselbe Architektur hat. Für ARM64 wäre `host-ffmpeg` oder eine andere Lösung nötig.
8. **Rechnerlast nicht belegt:** `Win32_Processor.LoadPercentage` lieferte immer 0 %. Ob fremde Last die
   Zeitmessungen beeinflusst hat, ist offen (P0.4).
9. **DNS-Prüfung:** Sie hängt am Internetzugang des Prüfrechners und ist darum keine Abnahmebedingung. In
   allen Läufen wurde `example.org` aufgelöst.
10. **Netz:** WLAN-Verwaltung und IPv6-Anzeige fehlen. `sit0` (ein Tunnel des Kernels) erscheint als
    Schnittstelle „sonstige“.
11. **Werkzeug von 0.7.0 geändert:** `werkzeuge/os-abnahme.mjs` exportiert jetzt seine Bausteine und liest
    Ereignisse robuster. Die Standardwerte für 0.7.0 sind unverändert. Die 0.7.0-Abnahme wurde danach nicht
    erneut ausgeführt.

## Speicher

| | vor Phase 2 | nach Phase 2 |
|---|---|---|
| WSL-vhdx (E:) | 37,80 GB | 38,90 GB (Rahmen 55 GB) |
| E: frei | 316,5 GB | 316,1 GB |

Für ARM64 (nächster Schritt) wären nach Planung 12–13 GB nötig. Damit läge die vhdx bei rund 52 GB, im Rahmen, aber mit
wenig Reserve. Vor jeder Installation zusätzlicher Werkzeuge folgt erst der genaue Bedarfsnachweis.

## Nicht Teil dieser Phase

ARM64-Profil (A5), Signaturen, Watchdog, WLAN, Installation auf realen Geräten, Merge, Push, Tag.
