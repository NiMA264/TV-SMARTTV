# Legacy-System, erster Prototyp (0.7.0)

Ziel: ein eigenständiges, schlankes Linux-System mit TV-Oberfläche, gebaut aus Quellen, startfähig in einer
definierten emulierten Hardware. **Ein x86_64-Prototyp ist nur der erste Systemnachweis. Für TV-SoCs ist
die Übertragbarkeit nicht belegt.**

## Grundlagen, nach technischer Eignung gewählt

| Frage | Gewählt | Verworfen | Grund |
|---|---|---|---|
| Bausystem | Buildroot 2026.02.3 (LTS) | Yocto | Buildroot baut ein kleines, festes Abbild mit einer Konfigurationsdatei; Yocto lohnt sich für Paketfeeds und viele Varianten, braucht aber deutlich mehr Platz und Bauzeit. Für A/B-Updates kann später RAUC oder SWUpdate in Buildroot dazukommen. |
| C-Bibliothek | musl | glibc | kleiner, reicht für alle Pakete des Abbilds |
| Init | BusyBox init | systemd | ein Dienst im Vordergrund, wenige Skripte, geringer Speicher |
| Grafik | DRM/KMS | fbdev | fbdev ist im Kernel veraltet; DRM ist die Schnittstelle, die auch TV-SoC-Treiber anbieten, wenn überhaupt |
| Oberfläche | LVGL 9.6 | Qt, WPE/Chromium | LVGL braucht wenige MB RAM und keine GPU; ein Browser-Stack passt nicht auf Geräte mit 256–512 MB |
| Schrift | DejaVu Sans über Tiny-TTF | eingebaute Bitmapschriften | Umlaute und weitere europäische Zeichen |
| Medien | FFmpeg (Software), ALSA | GStreamer | FFmpeg ist in LVGL bereits angebunden; auf TV-SoCs müsste ein Hardware-Dekoder dazukommen |
| Bootloader | GRUB 2 (BIOS) | U-Boot | passt zum Emulator; ein TV-Board bringt meist seinen eigenen Lader mit |

## Aufbau

    os/
      bauhost/        Skripte für die WSL-Distribution: Buildroot holen, bauen, QEMU starten
      br2-external/   eigener Buildroot-Baum: Konfiguration, Board, Pakete lvgl und tvs-oberflaeche
      oberflaeche/    TV-Oberfläche in C: app/ (Kern), hal/ (Umsetzungen), medien/erzeuge.py

Datenträger: MBR mit GRUB, Partition 1 System (ext4, nur lesend eingehängt), Partition 2 Daten (ext4,
16 MB). Ohne Datenpartition läuft das System mit tmpfs weiter und sagt, dass nichts gespeichert wird.

Start: GRUB (2 s Menü, auch auf der seriellen Konsole) → Linux 6.18.7 → BusyBox init → Datenpartition,
Bootprotokoll (die letzten fünf in `/daten/protokoll/`), Netzwerk per DHCP → Oberfläche. Kein Anmelden,
keine Shell, kein Netzdienst. Stürzt die Oberfläche ab, startet init sie neu; der Ausstieg landet in
`/daten/protokoll/fehler.log` und als Ereignis auf der Konsole.

Bedienung: Pfeile, OK, Zurück, Start, Programm vor und zurück, Menü. Ansichten: Start, Medien (Bild, Ton,
Video), Netzwerk, Einstellungen (Sprache Deutsch/Englisch, Schriftgröße, Lautstärke), System (mit dem
Zustand aller neun Schnittstellen), Neustart und Ausschalten mit Rückfrage, Wiederherstellung (eigener
GRUB-Eintrag, setzt Einstellungen zurück).

## Bauen und prüfen

```
wsl -d TVSMART-Bau -u root -- sh /mnt/f/Projekte/TV-SMARTTV/os/bauhost/buildroot-holen.sh
wsl -d TVSMART-Bau -u root -- sh /mnt/f/Projekte/TV-SMARTTV/os/bauhost/bauen.sh /opt/tvsmart/bau
node werkzeuge/os-abnahme.mjs --lauf NAME
```

Gebaut wird auf ext4 in der WSL-Distribution (E:), Abbild und Protokolle kommen nach `dist/os/` und
`docs/nachweise/0.7.0/os/` (F:). Alle Fremdquellen sind mit SHA-256 festgelegt (`BR2_DOWNLOAD_FORCE_CHECK_HASHES`).
