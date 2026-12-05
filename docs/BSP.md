# Board-Support-Paket (Konzept 0.6.0)

Ein BSP gilt für genau eine Kombination aus Mainboard, Revision, SoC, Speicher und Panelanbindung.
**Es existiert noch keines.** Marke, Modellname oder gleiche SoC-Familie übertragen nichts.

## Aufbau

    bsp/<board-id>/
      bsp.json          Identität, Fähigkeiten, Quellen, Stand
      kernel/           Konfiguration, Patches, Devicetree
      hal/              Umsetzung der Schnittstellen aus LEGACY-OS.md
      blobs.lock.json   Herkunft, Lizenz, Prüfsumme je Fremddatei, keine Dateien
      recovery.md       erprobtes Verfahren für dieses Board
      nachweise/        je Stufe und Gerät getrennt

## Pflichtangaben in bsp.json

| Feld | Inhalt | Regel |
|---|---|---|
| identitaet | Board, Revision, SoC, SoC-Revision, Panelanschluss | am Gerät gelesen oder Foto |
| speicher | RAM, Flashart, Größe, vollständige Aufteilung | zwei unabhängige Belege |
| geschuetzt | Bereiche, die nie geschrieben werden | unbekannter Bereich gilt als geschützt |
| boot | Bootloader, Signaturpflicht, Startwege | unbekannt sperrt |
| faehigkeiten | je HAL-Schnittstelle Stand | `erprobt` nur mit Nachweis |
| quellen | Quellcode, Fassung, Lizenz | ohne Lizenz kein Bau |
| recovery | Verfahren und Testprotokoll | ohne Erprobung keine Installation |

## Aufnahme eines Boards

| Stufe | Bedingung | Ergebnis |
|---|---|---|
| B0 erfasst | Typenschild, Boardfoto, Firmwarestand | Eintrag, keine Aussage |
| B1 klassifiziert | Analysator oder Datenblatt | SoC-Familie mit Beleggrad |
| B2 geeignet | Speicher reicht, Boot und Lizenzen erlauben es | darf entwickelt werden |
| B3 baubar | reproduzierbarer Bau, alle Pflichtschnittstellen übersetzt | nicht gerätegetestet |
| B4 erprobt | jede Schnittstelle am Board gemessen, Recovery erprobt | unterstützbar |
| B5 freigegeben | Installation und Rückweg mehrfach bestanden, Freigabe des Besitzers | installierbar für diese Variante |

## Ausschlussgründe

- Secure Boot verlangt Herstellersignaturen.
- Treiber fehlen oder dürfen nicht genutzt werden.
- Der Speicher reicht nicht für zwei Systemplätze und Recovery.
- Recovery verlangt einen Hardwareeingriff, den der Besitzer nicht freigibt.
- Die Boardrevision lässt sich nicht eindeutig bestimmen.

## Wiederverwendung

Gemeinsam nutzbar sind S3, S5 und S6. Je SoC-Familie lassen sich Kernel und Teile der HAL teilen.
Panel, Standby, Speicheraufteilung und Recovery werden je Board neu belegt.
