# USB-Installationsmanager

| Nr. | Art | Was TV-SMARTTV tut |
|---|---|---|
| 1 | Datenträger für ein App-Paket | geprüftes Paket nach Bestätigung kopieren, kein Autostart, nichts überschreiben |
| 2 | Updateweg des Herstellers | nur anzeigen, schreibt nie Firmware |
| 3 | Boot- oder Installationsweg | nur, wenn die Plattform ihn dokumentiert |
| 4 | USB ohne ausführbare Installationsmöglichkeit | so melden |

Stand je Plattform:

| Plattform | 1 | 2 | 3 | 4 trifft zu |
|---|---|---|---|---|
| Android TV / Google TV | nicht verifiziert | je Hersteller, nicht verifiziert | dokumentiert (ADB am Debug-Anschluss) | nein |
| Samsung Tizen | nicht vorgesehen | dokumentiert | nicht vorgesehen | ja |
| LG webOS | ungeklärt | ungeklärt | ungeklärt | ja |
| Legacy, proprietär | nicht vorgesehen | ungeklärt | ungeklärt | ja |
| übrige | ungeklärt | ungeklärt | ungeklärt | ja |

**Ein automatisches Menü auf dem Fernseher ist für keine Plattform eingeplant**, denn für keine ist
es belegt. Ein Adapter kann es nur mit dokumentiertem Weg der Art 3 anmelden, das Schema erzwingt das.

    node src/cli.js usb --plattform androidtv
    node src/cli.js usb --plattform androidtv --paket DATEI.apk --nach E:\

USB über echte Datenträger und Geräte ist NOT TESTED, das Kopieren nur in Testordnern geprüft.
