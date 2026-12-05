# Kompatibilität – TV-SMARTTV 0.9.0-beta.1

> Kompatibel heißt in dieser Testversion nur: **im genannten Emulator oder Simulator erfolgreich geprüft.**
> Für keinen realen Fernseher besteht eine Freigabe.

## Geprüfte Umgebungen

| Komponente | Umgebung | Ergebnis |
|---|---|---|
| APK 0.9.0 | Android-TV-Emulator API 34 (Android 14, x86, 1920×1080) | 118 PASS / 0 FAIL |
| APK 0.9.0 | Android-TV-Emulator API 23 (Android 6, x86, 1280×720) | 118 PASS / 0 FAIL |
| IPK 0.9.0 | webOS TV Simulator 6.0 (1.4.1, Chromium 79) | 85 PASS / 0 FAIL |
| IPK 0.9.0 | webOS TV Simulator 26 (1.5.0, Chromium 132) | 85 PASS / 0 FAIL |
| System x86_64 | QEMU q35, TCG, 2 vCPU, 512 MB | 145 PASS / 0 FAIL |
| System aarch64 | QEMU virt, Cortex-A72, TCG, 2 vCPU | 129 PASS / 1 FAIL (Prüfverfahren), Wiederholung Härtung 17 PASS / 0 FAIL |
| Universal Installer | Windows 10 Pro 22H2, Node.js 22 oder neuer | Sperren und Prüfungen bestanden, siehe `TESTERGEBNISSE.md` |

**Nicht geprüft:** echte Fernseher, echte TV-SoCs, Fire OS, Tizen, Roku, VIDAA, Titan OS sowie Linux-basierte und proprietäre TV-Systeme.

## Plattformadapter im Installer

Der Installer lädt 10 Adapter, 4 Transportwege (USB, HDMI, LAN, WLAN) und 23 Herstellerdatensätze. `validieren` meldet 0 Fehler.

| Adapter | Runtime | Installation durch den Installer |
|---|---|---|
| androidtv | nativ | **nur Emulator** (ADB), mit Bestätigung |
| firetv | nativ | gesperrt |
| webos | web | nicht implementiert (IPK nur im Simulator geprüft) |
| tizen | web | nicht implementiert |
| roku | nativ | gesperrt |
| vidaa | unbekannt | gesperrt |
| titanos | unbekannt | gesperrt |
| linux-tv | unbekannt | gesperrt |
| proprietaer | unbekannt | gesperrt |
| legacy | keine | gesperrt |

## Gerätedatenbank und Sperren

- Die Datenbank enthält genau **ein** Geräteprofil: `orion-clb32b700`. Das ist ein Testdatensatz für ein Testgerät, nicht der Umfang des Projekts.
- **Ergebnis für das Profil:**
  - Status `UNGEPRÜFT`, keine Prüfstufe T1–T5 bestanden.
  - Alle vier Wege (USB, HDMI, LAN, WLAN) sind **gesperrt**.
  - Für USB gilt zusätzlich die Sperre „Firmwareverfahren ist nicht vom Hersteller freigegeben“.
- **Jedes andere Modell:**
  - Status `UNBEKANNT` („Das Modell steht nicht in der Datenbank“).
  - Alle Wege gesperrt, Freigaben 0.
  - Geprüft wurden LG, Sony, Samsung, Hisense, DYON, ORION (anderes Modell) und eine unbekannte Marke.
  - Nennt man eine Plattform ausdrücklich, ändert das nur die Runtime-Einordnung, nicht die Sperre.
- **Ziele, die kein Emulator sind:** Die Installation endet mit `GESPERRT: Reale Hardware ist gesperrt, bis eine separate Freigabe vorliegt`, Exitcode 1.
- **adb:** Der Installer spricht kein per USB angeschlossenes Gerät an und verbindet sich nicht selbst mit Netzgeräten.

## Mindestanforderungen

| Komponente | Anforderung |
|---|---|
| APK | Android API 21 oder höher (Ziel-API 35), Leanback-Launcher |
| IPK | webOS TV, getestet mit 6.0 und 26 |
| System x86_64 | x86-64-CPU, BIOS-Start mit GRUB, virtio-Datenträger. Getestet mit 512 MB RAM, Mindest-RAM nicht gemessen |
| System aarch64 | Cortex-A72 oder kompatibel, U-Boot, virtio. Getestet mit 512 MB RAM, Mindest-RAM nicht gemessen |
| Installer | Windows mit Node.js 22 oder neuer. Für Emulatortests zusätzlich adb (`TV_SMARTTV_ADB`) |
