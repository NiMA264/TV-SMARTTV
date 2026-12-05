# Referenzgeräte

ORION und DYON dienen ausschließlich der praktischen Validierung. Sie definieren weder Zielgruppe
noch Grenzen der Plattform, siehe [Architektur](../ARCHITEKTUR.md).

## DYON (Modell unbekannt, laut Besitzer ohne Apps)

- Handbücher von Sigma 32 und Start 22 führen ein „Software Upgrade (USB)“. Ob das für das
  vorhandene Modell gilt, ist offen (Beleg: nur Suchauszüge).
  - https://www.manualslib.de/manual/310275/Dyon-Sigma-32.html?page=53
  - https://www.manualslib.de/manual/310270/Dyon-Start-22.html?page=45
- Updatedateien gab es laut einem Forenbericht auf Anfrage beim Support.
- Ein Updatemenü belegt **nicht**, dass eigener Code angenommen wird oder eine Wiederherstellung geht.
- Ein quelloffenes Ersatzsystem für solche TV-Boards wurde in einer ersten Suche nicht gefunden.
- Eine Originaldatei lässt sich am PC untersuchen, ohne den Fernseher zu verändern:
  Chip, Betriebssystem, Signatur, Netzwerktreiber. Sie wird dabei nicht eingespielt.

Abbruchkriterien für den Firmware-Weg, je Gerät:

- Updates sind signiert und nehmen nur Originalsoftware an.
- Es gibt keine Netzwerkhardware und keine Treiber dafür.
- RAM oder Flash reichen nicht für Netzwerk, TLS und Streaming.
- Es gibt keine erprobte Wiederherstellung.

## Tore

| Tor | Nachweis | ORION CLB32B700 | DYON |
|---|---|---|---|
| T1 | Genaue Plattform (Board, Chip, RAM, Flash) | offen | offen, Modell unbekannt |
| T2 | Eigener Code lässt sich starten | offen | offen |
| T3 | Original gesichert, Wiederherstellung erprobt | offen | offen |
| T4 | RAM, Flash, Treiber und Netzwerk reichen aus | offen | offen |
| T5 | Installation an einem Testgerät bestanden | gesperrt | gesperrt |

## Per HDMI beobachtet (22.11.2026)

- ORION meldet Kennung ORN, Modell CLB32B700, Baujahr 2013.
- Ein Bildschirm meldet HKC, „HKC-TV“, Baujahr 2016. Ob das der DYON ist, ist offen.

## ORION CLB32B700

| Merkmal | Befund | Beleg |
|---|---|---|
| Bild | 32 Zoll, 1366 x 768 | hifitest |
| Anschlüsse | 3x HDMI, 1x USB, VGA, CI+ | hifitest |
| USB | Wiedergabe von Foto, Musik, Film | hifitest |
| Hotelmodus | mit USB-Cloning | hifitest |
| HDMI-CEC | vorhanden | hifitest |
| Smart-TV | laut Händlerangebot nicht unterstützt | eBay, nur Suchauszug |
| LAN, WLAN | nicht angegeben | hifitest |
| Betriebssystem, Chip, Board, RAM, Flash | nicht gefunden | - |
| Update per USB | nicht belegt | - |

**Einschätzung (Schlussfolgerung, kein Nachweis):** Ein vollständiges Smart-TV-System ist auf
diesem Gerät unwahrscheinlich. Es gibt keinen Beleg für Netzwerk, Apps oder einen Startweg
für fremden Code. Ohne Netzwerk sind Streaming, IPTV und Online-Updates selbst dann nicht
möglich, wenn eigener Code liefe.

USB-Wiedergabe startet keine Programme. USB-Cloning überträgt üblicherweise Einstellungen
und ist kein belegter Installationsweg. Ein Export könnte aber die Plattform verraten.

## Benötigte Daten (ohne Öffnen des Geräts)

- Foto des Typenschilds, Seriennummer abgedeckt
- Foto von Menü > Information oder Softwareversion, falls vorhanden
- Falls das Handbuch den Hotelmodus beschreibt: Export auf einen leeren Stick.
  **Nur exportieren, nie importieren.** Keine Servicemenü-Werte ändern, keine fremde Firmware.
- Genaue Modellnummer des DYON

Das Gehäuse nicht selbst öffnen: Im Netzteil kann auch ausgesteckt gefährliche Spannung anliegen.

## Quellen

- https://www.hifitest.de/test/ausstattungsliste/fernseher-ultra-hd-und-8k/orion-led-clb32b700--22348
- https://www.ebay.de/p/195253920
