# Vorbereitete Prüfungen an echten Geräten

**Nur vorbereitet. Keine davon wurde ausgeführt.** Jede braucht eine gesonderte Freigabe des Besitzers
für genau dieses Gerät. Boxen und Sticks werden als externe Geräte protokolliert, nie als Fernseher.

## Vor jeder Prüfung

| Schritt | Nachweis | Verändert das Gerät |
|---|---|---|
| Typenschild, Modell, Firmware, Plattform erfassen | Foto | nein |
| Freigabe mit Gerät, Paket-SHA-256 und Aktion einholen | Wortlaut | nein |
| `npm run rechte` | Ausgabe | nein |
| Rückweg erklären, Bedienbarkeit ohne unsere App bestätigen | Protokoll | nein |

## Android TV und Google TV

Technische Sperre heute: Der Installer schreibt nur in Emulatoren, adb nimmt kein USB-Gerät an.
Ein Gerätetest braucht daher zuerst eine eigene Entwicklung samt Freigabe, außerdem ein getrenntes
Windows-Konto oder die ausdrückliche Erlaubnis für den persönlichen adb-Schlüssel an diesem Gerät.

| Nr. | Prüfung | Bestanden, wenn | Verändert |
|---|---|---|---|
| A1 | Identität lesen | Modell, API, ABI, Leanback stimmen mit dem Protokoll überein | Debug-Freigabe am Gerät |
| A2 | Installieren | zurückgelesene APK ist bytegleich | App |
| A3 | Bedienung | alle acht Tastenfunktionen, Fokus aus 3 m erkennbar | nein |
| A4 | Medien | Video, Ton, Bild mit Zurück | Testdateien |
| A5 | Aktualisieren | neue Version, Einstellungen erhalten | App |
| A6 | Stromausfall und Standby | Originalsystem startet, App bleibt benutzbar | nein |
| A7 | Deinstallieren | App fort, Startbildschirm unverändert | App |
| A8 | Messen | Kaltstart, PSS, p95 Taste bis Bild | nein |
| A9 | Entwickleroptionen aus | kein Debug-Zugang mehr | Einstellung zurück |

## LG webOS

Ein Installer ist nicht implementiert. Developer Mode verlangt ein LG-Entwicklerkonto des Besitzers,
gilt nur befristet und ist [nicht für dauerhafte Nutzung gedacht](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app).

| Nr. | Prüfung | Bestanden, wenn | Verändert |
|---|---|---|---|
| W1 | Developer Mode durch den Besitzer | Sitzung und Restzeit sichtbar | Einstellung |
| W2 | IPK mit LGs CLI installieren | App gelistet, Inhalt passt zum Manifest | App |
| W3 | Bedienung mit echter Fernbedienung | alle Tasten, auch Programm vor und zurück (33 und 34 sind unbelegt) | nein |
| W4 | Medien, Standby, Neustart | wie A4 und A6 | nein |
| W5 | Aktualisieren und entfernen | getrennt nachgewiesen | App |
| W6 | Sitzung endet | Verhalten protokolliert, Developer Mode aus | Einstellung zurück |

## Fernseher ohne App-System (darunter die beiden Testgeräte)

| Nr. | Prüfung | Bestanden, wenn | Verändert |
|---|---|---|---|
| L1 | Typenschild und Servicedaten fotografieren, ohne etwas zu verstellen | Board oder SoC belegt | nein |
| L2 | vom Besitzer gelieferte Originaldatei analysieren | Befunde mit Güte | nein |
| L3 | Einordnung in Klasse, Matrix und Recovery-Stufe | dokumentiert, auch negativ | nein |

Kein Flashen, kein Service-Menü-Schreiben, kein Öffnen des Geräts, kein USB-A-auf-A-Kabel.

## Ablage

`docs/nachweise/<version>/geraet/<plattform>/<klasse>-<kurzkennung>/`, ohne Seriennummern und MAC-Adressen.
Emulator- und Simulatorprotokolle kommen nie in diesen Ordner.
