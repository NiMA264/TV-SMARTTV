# Phase 2: Prüfung und Wahl der zweiten Plattform (22.11.2026)

Beleggrade: **D** Herstellerdokumentation gelesen, **S** nur Suchauszug oder Dritte, **–** nicht belegt.
Was nicht belegt ist, bleibt leer und wird nicht vermutet.

| | webOS | Tizen | Fire TV (Fire OS) | Roku | VIDAA |
|---|---|---|---|---|---|
| SDK | CLI, webOS Studio (D) | Tizen Studio mit TV-Erweiterung (D) | Android-Werkzeuge, APK (D) | BrightScript, SceneGraph (S) | Zugang nur mit Entwicklerkonto (S) |
| Emulator | Simulator 6.0 und 22–26 unter Windows (D), Emulator bis 6.0 mit VirtualBox (D) | Emulator, unter Windows Intel VT-x und ggf. HAXM (D) | keiner für Fire OS gefunden (S). Vega hat einen eigenen, andere Plattform (D) | kostenpflichtiger Cloud-Emulator, inoffizielle Simulatoren (S) | keiner belegt (S) |
| Paket | IPK (D) | WGT (S) | APK (D) | ZIP oder SquashFS (S) | ZIP oder gehostet, widersprüchlich (S) |
| Installation | Developer Mode, `ares-install` über Netz, Seller Lounge (D) | Entwicklermodus über Netz, Seller Office (D) | ADB, meist nur Netz (D) | Web-Installer im Entwicklermodus (S) | Partnerweg (S) |
| Fernbedienung | Pfeile 37–40, OK 13, Zurück 461 (D) | Pfeile 37–40, OK 13, Zurück 10009 (D) | Android-KeyEvents (D) | – | Codes nicht belegt |
| Start | Vordergrund, Hintergrund mit Suspendierung, Relaunch-Ereignis (D) | – (Seite 404) | Android-Lebenszyklus (S) | – | – |
| Laufzeitgrenzen | eine Web-App, keine UHD-Oberfläche, Simulator ohne DRM und mit anderen Codecs (D) | Engine je Jahrgang, WebKit bis Chromium 130 (D) | Vega führt keine APKs aus (S) | eine Test-App je Gerät (S) | – |
| Befristung | Entwickler-App endet mit der Sitzung (D) | Test-App kann beim Ausschalten entfernt werden (D) | – | – | – |
| Eigene Startoberfläche | kein Verfahren dokumentiert. Zurück an der ersten Seite führt zum System (D) | kein Verfahren belegt | Home ist nicht abfangbar (D) | kein Verfahren belegt | kein Verfahren belegt |
| **Hier testbar** | **ja** | nein: AMD-CPU und aktives Hyper-V | nein | nein, ohne Konto und Kosten | nein |

## Entscheidung: webOS

1. Offizieller Simulator für Windows mit Chromium in der Version des jeweiligen TV.
2. Kein Konto, keine Hardware, keine Änderung der Virtualisierung. Nur der SDK-Lizenzvertrag.
3. Virtuelle Fernbedienung mit echten Tastencodes, dadurch automatisch prüfbar.
4. Offizielles, quelloffenes Paketwerkzeug.
5. Dieselbe Web-Runtime trägt später Tizen und Titan OS.

## Was der Nachweis abdeckt und was nicht

| Belegt | Nicht belegt |
|---|---|
| IPK mit LGs CLI gebaut, Inhalt nachgeprüft | `ares-install` auf einen Fernseher oder Emulator |
| Inhalt des IPK im Simulator 6.0 und 26 ausgeführt | webOS 1.x bis 5.x und 22 bis 25, echte Fernseher |
| Bedienung über LGs virtuelle Fernbedienung | echte Fernbedienung und Magic Remote |
| Netzwerkstatus über Luna, Wiedergabe von Bild, WAV und H.264 | Codecs und Leistung echter Geräte |

## Quellen

- webOS: [Simulator](https://webostv.developer.lge.com/develop/tools/simulator-introduction),
  [Installation](https://webostv.developer.lge.com/develop/tools/simulator-installation),
  [Emulator](https://webostv.developer.lge.com/develop/tools/emulator-installation),
  [appinfo.json](https://webostv.developer.lge.com/develop/references/appinfo-json),
  [Lebenszyklus](https://webostv.developer.lge.com/develop/getting-started/app-lifecycle),
  [Zurück-Taste](https://webostv.developer.lge.com/develop/guides/back-button),
  [Connection Manager](https://webostv.developer.lge.com/develop/references/connection-manager),
  [Application Manager](https://webostv.developer.lge.com/develop/references/application-manager)
- Tizen: [Voraussetzungen](https://developer.samsung.com/smarttv/develop/tools/prerequisites.html),
  [Emulator](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-emulator.html),
  [Tasten](https://developer.samsung.com/smarttv/develop/guides/user-interaction/remote-control.html)
- Fire TV: [ADB](https://developer.amazon.com/docs/fire-tv/connecting-adb-to-device.html),
  [Fernbedienung](https://developer.amazon.com/docs/fire-tv/remote-input.html),
  [Vega](https://developer.amazon.com/docs/vega/0.22/run-apps-overview)
- Roku, nur Auszüge, Herstellerseite antwortete mit 403: [Einrichtung](https://developer.roku.com/dev/docs/developer-setup),
  [inoffizieller Simulator](https://www.github.com/lvcabral/brs-desktop)
- VIDAA, nur Dritte: [Muvi](https://help.muvi.com/help/how-to-create-and-publish-your-vidaa-app),
  [Oxagile](https://www.oxagile.com/video/smart-tv/vidaa/)
