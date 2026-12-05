# USB-08: Bootfähigkeitsmatrix und Projektkonsolidierung, Stand 2026-12-03

TV-SMARTTV bleibt ein rein privates Softwareprojekt zur direkten USB-Nachrüstung vorhandener Fernseher ohne Zusatzhardware. Keine Herstelleranfragen, keine Käufe, keine Downloads, keine Schutzumgehung, keine Firmwareänderung an echten Geräten.

## Phase 1: Matrix trägt mehrere Befunde gleichzeitig

Die zwölf technischen Merkmale (`BOOTFELDER`) und sechs Anzeigeklassen (`BOOTSTAND`) bleiben erhalten. Zusätzlich leitet die Auswertung je Gerät eine Liste **gleichzeitig zutreffender Merkmale** ab (`boot.merkmale`), mit festen Regeln aus belastbaren Feldständen. Die zusammenfassende Klasse verdeckt keinen Befund:

- Jedes Gerät zeigt alle zwölf Matrixpunkte mit getrennter **Implementierung** (Quelle) und **Konfiguration** (Gerät).
- Wo die Profil-Ungeeignetheit die Anzeigeklasse überschreibt (17MB82S), bleibt die **gespeicherte** technische Klasse sichtbar (`boot.gespeichert`).
- Beispiel Sony: „Signaturprüfung implementiert“ **und** „Signaturerzwingung unbekannt“ **und** „USB-Boot eines eigenen Kernels unbekannt“ **und** „Hardwaretreiber unvollständig“ — vier Befunde nebeneinander.

## Phase 2: Abschließend geprüfte offene Punkte

Nur konkrete Restpunkte in bereits vorhandenem Material, rein lesend, keine neue Rechercheserie.

- **Sony U-Boot, Recovery:** Der Lader nutzt **A/B-Slots** (`kernelA/rootfsA` gegenüber `kernel/rootfs`) und kennt eine Rückfalldatei **`upgrade.golden`**. Beides gilt der **Originalfirmware** (Herstellerstand). Ein Rückweg **nach** einem fremden System ist nicht dokumentiert; `dm-verity` schützt die Originalpartition. Verdikt unverändert.
- **Philips:** Keine neuen Punkte ohne Entschlüsselung des Pakets; nicht durchgeführt. Verschlüsselung bleibt *wahrscheinlich*, Signatur-/Startbedingungen unbekannt.
- **Vestel:** Ohne Bootlader-Quelltext keine weitere Aussage möglich; nur das USB-Herstellerupdate bleibt belegt.

Kein offener Punkt verändert ein Verdikt. Alle Befunde sind im jeweiligen Datenbankeintrag vermerkt.

## Phase 3: Technische Entscheidungslogik je Gerät

Automatisch aus den Feldständen und dem Profilabgleich (`entscheidungslogik`), sichtbar unter `node src/cli.js nachruestung pruefen <id>`. Vier Fragen je Gerät: **(1)** nachgewiesen, **(2)** unbekannt, **(3)** fürs Systemprofil nicht erfüllt, **(4)** auslösender neuer Beleg.

Die **Installationsfreigabe** hängt ausschließlich von den vollständig nachgewiesenen Voraussetzungen **A, B und C einschließlich Recovery** ab. Keine Bootklasse und kein Einzelmerkmal erzeugt eine Freigabe (durch Test abgesichert).

## Kompakte Entscheidungsmatrix

| Familie | Bootklasse | (1) Nachgewiesen | (2) Unbekannt (Kern) | (3) Profil | (4) Auslösender neuer Beleg |
|---|---|---|---|---|---|
| **Sony MT5880** | Schutz vorhanden, Aktivierung ungeprüft | Betriebssystem (Linux 3.0/U-Boot); USB-Lesen und Updateweg im Quelltext | Signaturerzwingung (OTP); Treiber Bild/Tuner/IR; Installationsweg; Recovery für Fremdsystem | offen (keine belegten Kennzahlen) | OTP-/Secure-Boot-Zustand eines realen Geräts (Güte A) **und** veröffentlichte Treiber |
| **Vestel 17MB97** | Herstellerupdate nachgewiesen | USB-Herstellerupdate; SoC; Speicher (knapp) | Signatur, Bootlader, Recovery, Treiber | rechnerisch knapp (268,4 MB ≥ 248,9 MB) | Bootlader-Quelle, die USB-Start ohne erzwungene Signatur zeigt, + Treiber + Recovery |
| **Vestel 17MB110** | Herstellerupdate nachgewiesen | USB-Herstellerupdate; SoC; Speicher ausreichend | wie 17MB97 | ausreichend | wie 17MB97 |
| **Vestel 17MB95S/95/211** | Herstellerupdate nachgewiesen | USB-Herstellerupdate; SoC | RAM/Flash-Gesamtgröße; wie oben | offen/teilweise | wie 17MB97 |
| **Philips TPN206E** | Herstellerupdate nachgewiesen | USB-Update (`autorun.upg`); Modell | Paketinneres (wahrscheinlich verschlüsselt); Signatur; Treiber; Recovery für Fremdsystem | offen | Offizieller Weg für ein eigenes/signierbares Paket, ohne den Schutz zu umgehen |
| **Vestel 17MB82S** | Für das Systemprofil ungeeignet (technisch: Herstellerupdate) | USB-Herstellerupdate; SoC (security boot) | Signatur, Treiber, Recovery | **Flash 10,5 MB < 248,9 MB** | Verkleinertes Profil oder System, das auf dem USB-Stick verbleibt |
| **LG, Samsung, Android TV, RCA, 17MB130** | Bootmechanismus unbekannt | (Android TV: App über ADB) | Boot-/Updateweg, Treiber, alles Weitere | offen | Belastbare Quelle (Servicehandbuch, GPL-Quellcode) zu Boot- und Updateweg |
| **ORION, DYON** | Bootmechanismus unbekannt | eigene Geräte | Modell, Mainboard, alles Weitere | offen | Typenschild und Infomenü ablesen, dann Familie zuordnen |

**Freigegeben: 0 von 16.** Keine Familie erfüllt A + B + C einschließlich Recovery.

## Verbleibende Nachweislücken (projektweit)

1. **Signaturerzwingung auf realen Geräten** (Sony): ob die im Quelltext vorhandene RSA-Prüfung per OTP erzwungen wird — nur am Gerät feststellbar, kein Material vorhanden.
2. **Treiber für ein eigenes System**: Anzeige/Videoverarbeitung, Tuner, Demodulator und Fernbedienung sind bei allen Familien unveröffentlicht. Ohne sie kann TV-SMARTTV die Hardware nicht ansprechen.
3. **USB-Start eines eigenen Kernels**: für keine Familie belegt (nur Hersteller-Updatewege).
4. **Recovery nach einem fremden System**: nirgends dokumentiert; vorhandene Rückfallwege (Sony `upgrade.golden`, A/B) gelten nur der Originalfirmware.
5. **Bootlader-Quelltext Vestel/Philips**: liegt nicht vor; ohne ihn bleibt der Fremdsystem-Boot unbestimmbar.
6. **Profil 17MB82S**: untergrenzt den gemessenen Bedarf dauerhaft, solange das Systemprofil 248,9 MB verlangt.

Jede Lücke ist ein fehlender Nachweis oder ein belegtes Hindernis, keine allgemeine Unmöglichkeit.

## Bestand (Phase 4)

| Erhalten | Stand |
|---|---|
| Regressionstests | **430 bestanden, 0 fehlgeschlagen** |
| Release `v0.9.0-beta.1` | unverändert (`bb7035f`) |
| Entwicklungsabbilder x86_64 und ARM64 | vorhanden (`dist/os/0.10.0/`, Prüfsummen stimmen) |
| DVB-Empfangsschicht | unverändert (`os/oberflaeche/empfang/`) |
| Kompatibilitätsdatenbank | 16 Einträge, `validieren` 0 Fehler |
| USB-Installationssperren | unverändert; Test belegt, dass keine Bootklasse eine Freigabe erzeugt |

Keine unnötigen Neubauten. Kein Push, Merge, Release-Tag, Download oder Löschen.
