# Herstelleranfragen zu alternativen Betriebssystemen (Entwürfe, USB-05) – ENTFALLEN

> **Entfallen seit 2026-12-03 (verbindliche Korrektur):** TV-SMARTTV ist ein privates Softwareprojekt. Herstelleranfragen und Anträge auf Herstellerfreigaben werden nicht gestellt und nicht weiter bearbeitet. Die Entwürfe bleiben unversendet und werden nur als Verlauf aufbewahrt. Der Weg ist jetzt die unabhängige technische Analyse öffentlich zugänglicher Unterlagen, siehe [USB-06](USB-06-BERICHT.md).

> **Nicht versendet.** Versand nur durch den Gerätebesitzer. Die Platzhalter in [eckigen Klammern] füllst du aus.
> Die Kontaktwege stammen aus Herstellerunterlagen; wo keiner belegt ist, steht „Kontaktformular des Herstellers“.
> Die Anfragen fragen nur nach **offiziell unterstützten** Verfahren. Sie bitten um keine Hilfe zum Umgehen von Schutzmechanismen.

## Gemeinsamer Fragenkatalog

Jede Anfrage stellt diese Fragen, ergänzt um gerätespezifische Fragen.

1. Gibt es ein **vom Hersteller unterstütztes Verfahren**, auf diesem Gerät ein **eigenes oder alternatives Betriebssystem** zu installieren (z. B. Entwicklermodus, entsperrbarer Bootlader, offizielles Installationsabbild)?
2. Akzeptiert das USB-Updateverfahren **nur vom Hersteller signierte bzw. verschlüsselte Pakete**? Falls ja: Gibt es einen offiziellen Weg, eigene Pakete zu signieren?
3. Kann das Gerät ohne zusätzliche Hardware **in die Originalfirmware zurückversetzt** werden (Wiederherstellungsdatei, Verfahren)?
4. Welche **RAM- und Flashgröße** hat das Gerät?
5. Sind **Treiber oder Dokumentation** für Anzeige, Ton, Tuner/Demodulator, Fernbedienung und Netzwerk für Entwickler verfügbar (z. B. GPL-Quellen, SDK)?
6. Gibt es **rechtliche oder garantiebezogene Einschränkungen** für die Installation eigener Software auf einem eigenen Gerät?

## 1. Vestel (Mainboards 17MB97, 17MB110, 17MB82S, 17MB211)

**An:** Vestel Technical Support, Kontaktformular auf vestelservice.com bzw. Servicekontakt der Marke deines Geräts.

> Betreff: Unterstützte Installation eigener Software auf Vestel-Mainboard [17MB…]
>
> Guten Tag,
>
> ich besitze einen Fernseher der Marke [MARKE], Modell [MODELL], mit Vestel-Mainboard [17MB…] (laut Typenschild/Servicemenü), Softwarestand [VERSION].
> Laut Ihrem Servicehandbuch wird die Software per USB-Stick mit den Dateien [z. B. mb110_en.bin, mb110_RomBoot.bin, mb110_PM51.bin, usb_auto_update_G7.txt] aktualisiert.
>
> [Gemeinsamer Fragenkatalog 1–6]
>
> 7. Werden die Dateien RomBoot/PM51/mboot beim Update signiert oder auf Echtheit geprüft?
> 8. Stellen Sie Verbrauchern oder Reparaturbetrieben nach der EU-Ökodesign-Verordnung Firmware und Wiederherstellungsdateien für dieses Mainboard bereit, und wie erhalte ich sie?
>
> Vielen Dank und freundliche Grüße
> [NAME]

## 2. Sony (BRAVIA R-Serie 2015, z. B. KDL-32R400C / KDL-40R450C)

**An:** Sony Source Code Distribution Service, Kontaktformular unter https://oss.sony.net (Contact Us), für technische Fragen der Sony-Kundendienst.

> Subject: Officially supported installation of an alternative operating system on BRAVIA [MODEL]
>
> Dear Sony Support,
>
> I own a BRAVIA [MODEL] (software version [VERSION]). Your Source Code Distribution Service provides linux-3.0 and u-boot-2011.12 for this model (package GN1S_Salvia_FY15, Europe).
>
> [Common questions 1–6]
>
> 7. The kernel configuration enables dm-verity and the published sources do not include the video, tuner or remote control drivers. Is there any official way to use these hardware functions from an independent Linux system?
>
> Kind regards,
> [NAME]

## 3. Philips / TP Vision (z. B. 43PUS7505/12, Plattform TPN206E)

**An:** open.source@tpvision.com (laut Bedienungsanleitung, für Quellcode) und der Philips-TV-Kundendienst.

> Subject: Supported installation of own software on Philips [MODEL] (TPN206E)
>
> Dear TP Vision team,
>
> I own a Philips [MODEL]. The official update file autorun.upg (version 203.002.225.011) is marked "SWType:secure" in its header.
>
> [Common questions 1–6]
>
> 7. Please send me the GPL/LGPL source code for this model as offered in the user manual.
>
> Kind regards,
> [NAME]

## 4. LG und Samsung (falls ein konkretes Gerät vorhanden ist)

**An:** opensource@lge.com (laut LG-Handbüchern) bzw. Kontakt auf opensource.samsung.com. Fragenkatalog 1–6 mit Modell und Softwarestand.

## Was mit Antworten geschieht

- Eine schriftliche Herstellerantwort wird als Quelle mit Güte A in den passenden Datenbankeintrag aufgenommen.
- Bestätigt ein Hersteller einen unterstützten Weg, wird die Familie wieder „weiter untersuchen“. Danach sind ein Installationsadapter und ein freigegebener Gerätetest nötig.
- Eine Absage oder ein Hinweis auf ausschließlich signierte Pakete wird als belegter Ausschluss eingetragen („nicht erfüllt“).
