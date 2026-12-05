# USB-07: Technische Bootfähigkeitsanalyse, Stand 2026-12-03

TV-SMARTTV bleibt eine private, herstellerunabhängige Softwarelösung zur USB-Nachrüstung vorhandener Fernseher. Keine Herstelleranfragen, keine Zusatzhardware, keine Käufe, keine Schutzumgehung, keine Firmwareänderung an echten Geräten. Ausgewertet wird nur vorhandenes, rechtmäßig beschafftes Material (Sony-GPL-Quellpaket, Vestel-Servicehandbücher, Philips-Updatedatei und -Supportseiten), rein lesend.

## Phase 1: Präzisierte Schlussfolgerungen

Grundregel: **Implementierung im Quelltext ≠ Konfiguration eines konkreten Geräts.** Nichts Unbewiesenes wird als bestätigt geführt.

- **Sony MT5880:** Die RSA-Signaturprüfung ist im Bootlader-Quelltext implementiert (`mt5880_secure_rom.c`). Ob sie auf einem konkreten Fernseher per OTP-Fuse erzwungen wird, ist **nicht nachgewiesen**. Das Signaturfeld steht deshalb auf UNGEPRÜFT (vorher fälschlich „nicht erfüllt“).
- **Philips TPN206E:** Schutz bzw. Verschlüsselung ist **wahrscheinlich** (statistischer Befund am Paket), nicht bewiesen. Die tatsächlichen Signatur- und Startbedingungen sind **unbekannt**. Belegt ist nur der USB-Herstellerupdateweg (`autorun.upg`).
- **Vestel (17MB-Reihe):** Das USB-Herstellerupdate ist in den Servicehandbüchern dokumentiert (OK-Taste). Die Bedingungen für ein fremdes Betriebssystem (Signatur, Bootlader, Rückweg) sind **unbekannt**; Bootlader-Quelltext liegt nicht vor.

## Phase 2: Bootfähigkeitsmatrix (Datenbank)

Die Datenbank trägt je Familie eine Matrix aus zwölf Punkten (`bootfaehigkeit` in `data/nachruestung/geraete/*.json`, Definition `BOOTFELDER`/`BOOTSTAND` in `src/nachruestung/felder.js`). Jeder Punkt trennt **Implementierung** (Quelltext/Handbuch/Paket) von **Konfiguration** (konkreter Fernseher):

1. Boot-ROM und Bootloader 2. USB-Boot 3. USB-Update 4. Paketformat 5. Signaturprüfung (implementiert?) 6. Signaturerzwingung (auf dem Gerät) 7. Kernel-Start 8. Display/Audio 9. DVB-Tuner/Demodulatoren 10. Recovery 11. Flash/RAM 12. Herkunft und Qualität der Nachweise.

Anzeige: `node src/cli.js nachruestung pruefen <id>` (volle Matrix) und `… liste` (Bootklasse je Gerät).

## Phase 3: Ausgewertete Quellen

| Quelle | Umfang | Zugriff |
|---|---|---|
| Sony GPL-Paket GN1S_Salvia_FY15 | Linux 3.0, U-Boot 2011.12 (`board/mt5880`, `mt5880_secure_rom.c`, `drv_default.h`) | nur lesend, MD5 geprüft |
| Vestel-Servicehandbücher | 17MB82S/95/95S/97/110, USB-Updateverfahren | nur lesend |
| Philips-Updatedatei + Support | `autorun.upg` (FWVR v2), USB-Anleitung | nur lesend, keine Entschlüsselung |

Untersucht wurden die dokumentierten Start-, Update- und Recoveryverfahren. Keine Schutzmechanismen umgangen; sobald eine Signatur-/Secure-Boot-Prüfung erkennbar war, wurde der Befund festgehalten und nicht weiterverfolgt.

## Phase 4: Installer unterscheidet sechs Ergebnisse

Der Installer und die Prüfansicht geben je Gerät eine von sechs Bootklassen aus (`BOOTSTAND`). **Keine davon ist eine Freigabe** — freigegeben wird ausschließlich nach vollständiger Kompatibilitäts- und Recoveryprüfung (A, B und C erfüllt). Ein Test belegt, dass eine Bootklasse allein keine Freigabe erzeugt.

| Klasse | Bedeutung |
|---|---|
| USB-Start technisch nachgewiesen | Ein eigenes Abbild startet belegbar von USB |
| Herstellerupdate per USB nachgewiesen | Nur der offizielle Updateweg ist belegt (kein Fremdsystem) |
| Fremdsysteminstallation nachgewiesen | Ein eigenes System ist belegbar installierbar |
| Bootmechanismus unbekannt | Keine belastbare Quelle zum Start |
| Schutzmechanismus vorhanden, Aktivierung ungeprüft | Prüfung im Quelltext vorhanden, Erzwingung auf dem Gerät offen |
| Für das aktuelle Systemprofil ungeeignet | Belegte Hardware unterschreitet den gemessenen Bedarf |

## Phase 5: Priorisierte technische Übersicht

Sortiert nach Nähe zu einem belegbaren USB-Installationsweg für ein eigenes System.

| Rang | Familie | Bootklasse | Belegbare Möglichkeit | Offene Voraussetzung | Abbruchkriterium |
|---|---|---|---|---|---|
| 1 | **Sony MT5880** | Schutz vorhanden, Aktivierung ungeprüft | Bootlader-Quelltext offen; USB-Lesen und upgrade.pkg verstanden | OTP-Zustand eines realen Geräts; Treiber für Bild/Tuner/IR | Bestätigte OTP-Erzwingung **oder** fehlende Treiber → zurückgestellt bleiben |
| 2 | **Vestel 17MB97/110** | Herstellerupdate nachgewiesen | USB-Updateweg dokumentiert; Speicher rechnerisch ausreichend | Bootlader-Quelltext/Abbild; Signatur-/Startbedingung; Recovery; Treiber | Signaturpflicht belegt ohne Signierweg → zurückgestellt |
| 3 | **Vestel 17MB95S/95/211** | Herstellerupdate nachgewiesen | USB-Updateweg dokumentiert | RAM-/Flash-Gesamtgröße; wie Rang 2 | wie Rang 2 |
| 4 | **Philips TPN206E** | Herstellerupdate nachgewiesen | USB-Update (`autorun.upg`) dokumentiert | Paket wahrscheinlich verschlüsselt → Inneres unbekannt | Verschlüsselung/Signatur bestätigt ohne offiziellen Weg → zurückgestellt |
| 5 | **Vestel 17MB82S** | Für das aktuelle Systemprofil ungeeignet | — | verkleinertes Profil oder System auf dem Stick | bleibt ungeeignet, solange Profil 248,9 MB verlangt |
| 6 | **LG, Samsung, Android TV, RCA, 17MB130** | Bootmechanismus unbekannt | — | belastbare Quelle zu Boot/Update überhaupt | kein vorhandenes Material → zurückgestellt |
| — | **ORION, DYON** | Bootmechanismus unbekannt | eigene Geräte, direkt ablesbar | Typenschild und Infomenü ablesen, dann Familie zuordnen | führt auf eine Familie der Ränge 1–6 |

**Gesamtergebnis:** Für keine Familie ist ein USB-Weg zur Installation eines eigenen Systems **nachgewiesen**. Am weitesten reicht Sony (offener Bootlader-Quelltext), gerade dort zeigt sich aber die implementierte Signaturprüfung, deren Erzwingung offen ist. Der vollständige Installer bleibt für reale Fernseher gesperrt.

## Allgemeine Abbruchkriterien

Eine Familie wird nicht weiterverfolgt (zurückgestellt), sobald eines zutrifft:
1. Eine Signatur- oder Secure-Boot-Prüfung ist als **erzwungen** belegt und es gibt keinen offiziellen Signierweg.
2. Treiber für Anzeige, Videoverarbeitung, Tuner, Demodulator oder Fernbedienung sind nicht zugänglich.
3. Kein Rückweg (Recovery) ohne Zusatzhardware ist belegt.
4. Die belegte Hardware unterschreitet dauerhaft den gemessenen Systembedarf.

Jeder dieser Punkte ist ein **fehlender Nachweis bzw. ein belegtes Hindernis**, keine allgemeine Unmöglichkeit: Entfällt der Grund (z. B. veröffentlichte Treiber, abschaltbares Secure Boot), wird neu geprüft.

## Erhalt

- 430 Tests grün (429 Regressionstests erhalten, 1 neuer Bootmatrix-Test), `npm run validieren` 0 Fehler.
- Releases und Sicherungen unverändert; kein Push, Merge, Tag, Download oder Löschen.

## Nachweise

- `docs/nachweise/0.10.0/quellcode-sony-gn1s-fy15/` (inkl. `uboot-usb-analyse.txt`), `docs/nachweise/0.10.0/handbuecher-vestel/`, `docs/nachweise/0.10.0/firmware-philips-43pus7505/`.
- Datenbankeinträge mit `bootfaehigkeit`: `sony-gn1s-fy15`, `philips-43pus7505`, `vestel-17mb82s/95/95s/97/110/211`.
