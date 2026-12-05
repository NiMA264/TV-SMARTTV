# USB-03: Zielgeräte und reale Nachrüstbarkeit, Stand 2026-12-02

> **Weiterhin ist kein Fernseher nachweislich mit TV-SMARTTV nachrüstbar.** Alle elf Einträge sind UNGEPRÜFT, keine Installation ist freigegeben.
> Untersucht wurden nur öffentliche Herstellerunterlagen: Supportseiten, Servicehandbücher und Quellcodeangebote.
> Community-Wege für Bootlader-Zugriff, Rooting oder das Umgehen von Schutzmechanismen sind weder recherchiert noch bewertet.
> Es gab keinen neuen Download und keine Änderung an einem Fernseher.

## Phase 1: Philips-Befund (abgeschlossen)

**Gegenstand:** offizielle Datei `43pus7505_12_fus_aen.zip` (Plattform TPN206E, Version 203.002.225.011), nur lesend ausgewertet.

**Nachweis:** `docs/nachweise/0.10.0/firmware-philips-43pus7505/` mit `analyse.txt` und den drei Leseskripten.

| Mechanismus | Befund | Einordnung |
|---|---|---|
| **Verschlüsselung** | Ab Byte 512 statistisch nicht von Zufall unterscheidbar: Entropie 8,00 Bit/Byte; Chi-Quadrat gesamt 276,6, und 339 von 343 MiB-Blöcken liegen im 99-%-Bereich der Gleichverteilung (bei Zufall wären etwa 3 von 343 außerhalb zu erwarten). Serielle Korrelation ≈ 0. Die Länge ist ein Vielfaches von 16 Bytes. Der Kopf sagt `SWType:secure`. | **Wahrscheinlich**, nicht bewiesen. Die Länge passt zu einer 128-Bit-Blockverschlüsselung, beweist sie aber nicht. |
| **Kompression** | Keine bekannte Kennung (gzip, xz, bzip2, squashfs, UBI, uImage) an einer plausiblen Stelle. Einzelne Treffer entsprechen der Zufallserwartung. | Als alleinige Erklärung unwahrscheinlich; komprimiert und dann verschlüsselt ist möglich. |
| **Signatur** | Kein abgesetzter Prüfblock im Klartext; das Dateiende ist ebenso zufällig. | **Nicht feststellbar.** Eine Signatur kann im verschlüsselten Teil liegen. |
| **Unbekannter Schutzmechanismus** | Bedeutung von `SWType:secure` und `upgrade_xboot:yes` ist nicht öffentlich dokumentiert. | Unbekannt. |

**Installation eigener Software:** UNGEPRÜFT. Es gab keine Entschlüsselungs- oder Umgehungsversuche und keinen weiteren Download.

## Phase 2: Nicht-smarte Fernseher mit USB-Update (Recherche)

**Ergebnis:** Der einzige Hersteller, der für **ältere, einfache** Fernseher die Software offenlegt, ist **Sony**. Der Source Code Distribution Service bietet Kernel und Bootlader je Modellfamilie zum freien Download.

### Sony BRAVIA R-Serie 2015

| | |
|---|---|
| Quellpaket | `GN1S_Salvia_FY15`, Europa |
| Modelle | 21 Modellnummern, u. a. KDL-32R400C, KDL-32R403C, KDL-40R450C, KDL-40R453C (einfache Geräte) und KDL-32R500C/40R550C/48R550C (mit Internetfunktionen) |
| Angebotene Quellen (nicht heruntergeladen) | `linux-3.0-archive.tar.gz` (114 563 004 Bytes), `u-boot-2011.12-archive.tar.gz` (77 986 514 Bytes), busybox, glibc, mtd-utils u. a.; je Datei mit MD5 |
| Eintrag | `sony-gn1s-fy15` (Familie; die Profilwahl erkennt nur exakt diese Modellnummern) |

### Weitere Funde

| Fund | Einordnung |
|---|---|
| Sony BRAVIA W-Serie 2013 (KDL-32W600A u. a.) | Quellpaket mit `kernel26.tgz`; Geräte mit Internetfunktionen. |
| Vestel 17MB-Familien (17MB70, 17MB82, 17MB95, 17MB97, 17MB110, 17MB171, 17MB185 u. a.) | Servicehandbücher mit Blockschaltbild, Tuner (z. B. XC5200, S2156) und USB-Updateverfahren existieren. Viele Kopien liegen auf Drittseiten, die Herkunft ist je Datei zu prüfen. Firmware und Quellcode sind nicht öffentlich. |
| Sharp | Quellpakete für AQUOS gibt es nur für japanische Modelle (ISDB-Empfang). Für DVB-Geräte nicht geeignet. |
| RCA 55AN3D | US-Modell (ATSC-Empfang). Für DVB-Empfang nicht geeignet, als MStar-Beispiel aber weiter erfasst. |

## Phase 3: Realisierbarkeit je Hardwarefamilie

Legende: **ja / nein** nur mit Herstellerbeleg; sonst **ungeprüft**.

| Familie | 1 USB-Start | 2 Eigene Software | 3 Bootlader | 4 Treiber (Anzeige, Ton, Tuner) | 5 Speicher | 6 Recovery ohne Zusatzhardware | 7 Rechtlich |
|---|---|---|---|---|---|---|---|
| **Sony GN1S_Salvia_FY15** (KDL-32R400C, 40R450C u. a.) | ungeprüft: USB-Update für BRAVIA allgemein dokumentiert, für diese Modelle keine Datei gefunden | ungeprüft | Quelltext von U-Boot 2011.12 vom Hersteller verfügbar; ob er zugänglich ist, ungeprüft | ungeprüft: Kernel 3.0 als Quelltext verfügbar, ob Anzeige-, Ton- und Tunertreiber enthalten sind, erst nach Analyse | ungeprüft | ungeprüft | GPL-Quellen dürfen gelesen und ausgewertet werden; Installation auf eigenen Geräten ungeklärt |
| **Philips TPN206E** (43PUS7505/12) | ja (Herstellerupdate, automatisch) | ungeprüft; nach eigener Analyse Paket wahrscheinlich verschlüsselt | ungeprüft; Paket aktualisiert laut Kopf den Bootlader | ungeprüft (verschlüsselt) | ungeprüft | nur für Originalfirmware beschrieben | ungeklärt |
| **Vestel 17MB211** | ja (Herstellerupdate, manuell) | ungeprüft | ungeprüft | ungeprüft (Servicehandbuch nennt SoC NT72563) | widersprüchlich im Handbuch | ungeprüft | Firmware nur für Servicepartner |
| **Weitere Vestel 17MB** (82, 95, 97, 110 u. a.) | laut Servicehandbüchern ja (Herstellerupdate) | ungeprüft | ungeprüft | Hardware im Handbuch beschrieben, Treiber nicht verfügbar | in Handbüchern teils angegeben | ungeprüft | Firmware nur für Servicepartner |
| **Vestel 17MB130** | nur Forenangaben | ungeprüft | ungeprüft | ungeprüft | ungeprüft | ungeprüft | ungeklärt |
| **MStar/MBoot** (RCA 55AN3D) | ja (Herstellerupdate, manuell) | ungeprüft | ungeprüft | ungeprüft | ungeprüft | ungeprüft | ungeklärt; Gerät mit ATSC-Empfang |
| **LG webOS** | ja (Herstellerupdate) | ungeprüft | ungeprüft | GPL-Paket laut SFC unvollständig (C) | ungeprüft | ungeprüft | ungeklärt |
| **Samsung Tizen** | ja (Herstellerupdate) | ungeprüft | ungeprüft | ungeprüft | ungeprüft | ungeprüft | ungeklärt |
| **Android TV** | App über ADB dokumentiert | nur als App, kein Systemaustausch | – | – | – | – | – |

**Zu Punkt 7:** Ob die Installation eigener Software auf einem eigenen Fernseher zulässig ist (Herstellerbedingungen, Gewährleistung, Funkzulassung), ist eine Rechtsfrage. Ich beantworte sie nicht. Sie bleibt für alle Familien ungeklärt.

## Phase 4: Datenbank: Befunde getrennt von der Freigabe

- **Befunde:** Neu ist der Abschnitt `befunde` je Eintrag mit Art, Stand, Gegenstand, Ergebnis und Beleg (`src/nachruestung/felder.js`).
  - Arten: Firmwareanalyse, Quellcodeangebot, Dokumentation.
  - Stände: analysiert, verfügbar und nicht heruntergeladen, nicht rechtmäßig verfügbar.
- **Kein Einfluss:** Befunde ändern nie Felder, A/B/C-Bewertungen oder die Freigabe. Das ist mit einem Test belegt.
- **Philips:** `philips-43pus7505` trägt die Firmwareanalyse als **analysiert**. Die Installation bleibt UNGEPRÜFT.
- **Sony:** `sony-gn1s-fy15` trägt das Quellcodeangebot als **verfügbar, nicht heruntergeladen**.
- **Familien mit Modellnummern:** Eine Familie darf jetzt Modellnummern führen, wenn der Hersteller sie selbst zuordnet (hier: gemeinsames Quellpaket). Plattformen nie.
- **Anzeige:** `node src/cli.js nachruestung pruefen ID` zeigt die Befunde gesondert. `liste` zählt analysierte Befunde.

## Phase 5: Priorisierte Liste

Aussichtsreich heißt hier: Offene Punkte lassen sich mit Herstellerunterlagen klären, rechtmäßig und ohne Eingriff an einem Fernseher. Eine Nachrüstbarkeit ist damit nicht belegt.

| Rang | Modelle / Familie | Warum aussichtsreich | Nächster Schritt (Freigabe nötig) | Was offen bleibt |
|---|---|---|---|---|
| 1 | **Sony KDL-32R400C, KDL-32R403C, KDL-40R450C, KDL-40R453C** (Familie GN1S_Salvia_FY15, einfache Geräte; Empfangsteile noch nicht belegt) | Einziger Fund mit offiziellem Kernel- **und** Bootlader-Quelltext. Daraus lassen sich SoC, Startablauf, USB-Verhalten des Bootladers und vorhandene Treiber belegen. | Download von `linux-3.0-archive.tar.gz` (115 MB) und `u-boot-2011.12-archive.tar.gz` (78 MB) von Sonys Server `prodgpl.blob.core.windows.net`, Lizenz GPL. Dann nur lesende Analyse. | Ob die Firmware eigene Software annimmt (B), Signatur, Recovery, Speicher. Eine Updatedatei für die Modelle ist nicht gefunden. |
| 2 | Sony KDL-32W600A, KDL-32W650A u. a. (Paket RB1, 2013) | Kernelquelltext verfügbar | Paketliste und Größen erfassen, danach Freigabe | Bootlader-Quelltext nicht gesehen; Geräte mit Internetfunktionen |
| 3 | Vestel-17MB-Familien mit öffentlichem Servicehandbuch (17MB82, 17MB95, 17MB97, 17MB110) | Hardware (SoC, Tuner, Speicher, USB-Update) in Herstellerhandbüchern beschrieben; deckt die Funktionsseite (C) teilweise ab | Handbücher von vestelservice.com online lesen (kein Download nötig, wo lesbar) | Firmware und Quellcode nicht öffentlich: B nicht klärbar |
| 4 | ORION CLB32B700, DYON (Testgeräte) | Vorhanden; mit Typenschild und Infomenü lässt sich Mainboard und Software ablesen, ohne etwas zu ändern | Typenschild und Infomenü ablesen (durch dich) | Alles andere |
| – | Philips TPN206E | Analysiert: Paket wahrscheinlich verschlüsselt | – (keine weiteren Downloads für dieses Paket) | B ohne Herstellerschlüssel nicht erreichbar |
| – | LG, Samsung | Updatepakete laut Community signiert und verschlüsselt, Quellpakete teils unvollständig | – | – |
| – | Sharp, RCA 55AN3D | Falscher Empfangsstandard (ISDB, ATSC) für DVB-Geräte | – | – |

## Nachtrag: Analyse der Sony-Quellpakete (Rang 1)

**Dateien:** Download freigegeben und durchgeführt; beide MD5 stimmen mit Sonys Angabe überein.
- `linux-3.0-archive.tar.gz`: 114 563 004 Bytes.
- `u-boot-2011.12-archive.tar.gz`: 77 986 514 Bytes.
- Die Pakete liegen unter `E:\DevTools\tvsmart-arbeit\quellcode\sony-gn1s-fy15\`. Entpackt sind sie nur als Daten; nichts wurde übersetzt oder ausgeführt.

**Nachweis:** `docs/nachweise/0.10.0/quellcode-sony-gn1s-fy15/`.

| Frage | Befund im Herstellerquelltext |
|---|---|
| SoC | **MediaTek MT5880** (`CONFIG_ARCH_MT5880=y`), Kernel 3.0.13, U-Boot 2011.12 mit MediaTek-Treiberbibliothek und Sony-Paneltabellen („Salvia“). |
| Netzwerk | Ethernet-Treiber `star_mac` als Quelltext. |
| Ton | ALSA-Hülle (`sound/drivers/mtk`) als Quelltext; ob sie geschlossene Audiotreiber braucht, ist ungeprüft. |
| Anzeige und Bildverarbeitung | Paneltabellen (`panel_table.c`, 3 122 Zeilen) im Lader. Die Bildverarbeitung `nptv` liegt nur als 138 Kopfdateien bei, **ohne Bibliothek**. |
| Tuner und Demodulator | **Nicht veröffentlicht.** Die Kernelkonfiguration enthält weder DVB-Kern noch Tuner- oder Fernbedienungstreiber; der Empfang läuft über MediaTeks eigene Treiberschicht. |
| Schutz der Startkette | `dm-verity` ist in der Kernelkonfiguration aktiv (Integritätsprüfung des Systems). Die Laderkopfdateien kennen einen Secure-Boot-Modus des SoC; ob er bei diesen Geräten aktiv ist, ist unbekannt. Das habe ich nicht weiter untersucht und nichts umgangen. |
| USB | Der Herstellerlader enthält ein USB-Updateverfahren; für diese Modelle ist keine Anleitung oder Datei gefunden. |

**Folgerung:** Auch wenn die Installation gelänge, könnte TV-SMARTTV auf diesen Geräten **weder den Tuner noch die Videoverarbeitung** nutzen, weil deren Treiber nicht veröffentlicht sind. Die Funktionsseite (C) ist damit praktisch nicht erfüllbar. Installierbarkeit (B) bleibt UNGEPRÜFT, und die Startkette prüft die Integrität. Der Eintrag `sony-gn1s-fy15` führt die Analyse als **analysiert**; alle Felder bleiben UNGEPRÜFT, weil eine eigene Analyse nach den Regeln kein Beleg ist.

**Neue Rangfolge:**
1. Vestel-17MB-Familien mit öffentlichem Servicehandbuch: nur Hardwareseite klärbar.
2. ORION und DYON: Typenschild und Infomenü ablesen.
3. Sony GN1S_Salvia_FY15: Rang 1 → 3, weil die TV-Treiber fehlen.

Damit ist für keine untersuchte Familie absehbar, dass Tuner und Videoverarbeitung unter einem eigenen System nutzbar wären. Typisch für TV-SoCs (MediaTek, MStar, Novatek) ist genau dieses Muster: Kernel offen, TV-Funktionen in geschlossenen Herstellertreibern.

**Klar gesagt:** Auch Rang 1 kann höchstens die Hardware- und Treiberseite klären. Ob ein Gerät TV-SMARTTV per USB annimmt, zeigen nur eine Herstellerdokumentation dazu oder ein freigegebener Gerätetest.
