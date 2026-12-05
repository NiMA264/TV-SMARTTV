# Sichere Recovery als Voraussetzung (0.6.0)

Definition, kein ausführbares Verfahren. **Für keinen Fernseher ist eine Stufe ab R1 nachgewiesen.**

## Stufen

| Stufe | Bedeutung | Reicht für |
|---|---|---|
| R0 | kein belegter Rückweg | nichts außer Lesen |
| R1 | App entfernen oder Vorversion einspielen, am Gerät erprobt | App |
| R2 | Originaloberfläche ohne den Launcher erreichbar, erprobt | Launcher |
| R3 | Originalsystem über vom Schaden unabhängigen Startweg herstellbar, erprobt | Systempartition, nach Freigabe |
| R4 | Vollabbild samt Bootloader extern rückspielbar, auf baugleichem Opfergerät erprobt | Betriebssystem, nach Freigabe |

Ein herstellereigenes USB-Update allein ist nicht R3: Es setzt einen heilen Bootloader voraus
und kann ältere Versionen ablehnen. Eine Partition namens Recovery ist ebenfalls kein Nachweis.
Im Emulator ist der Rückweg einer App erprobt. Das zählt nicht als R1 eines Geräts.

## Bedingungen vor jedem späteren Schreiben

1. Identität: Board, Revision, Speicherkennung und Firmware am Gerät gelesen.
2. Sicherung: jeder Speicher zweimal vollständig gelesen, Prüfsummen gleich, zweite Kopie getrennt.
3. Geschützte Bereiche: benannt und aus dem Schreibplan ausgeschlossen.
4. Originalfirmware: genau diese Variante, rechtmäßig bezogen, mit Prüfsumme.
5. Rückweg: auf baugleicher Hardware dreimal hintereinander vom zerstörten System aus bestanden.
6. Unterbrechung: Stromausfall in jeder Schreibphase getestet.
7. Startwächter: Watchdog und Versuchszähler belegt, der andere Platz wird selbsttätig gewählt.
8. Versorgung: stabile Spannung, kein Schreiben über eine unzuverlässige Verbindung.
9. Schlüssel: Geräteschlüssel bleiben im Gerät und in der privaten Sicherung des Besitzers.
10. Freigabe: gesondert, für dieses eine Gerät und diesen einen Plan.

Fehlt ein Punkt, bleibt das Betriebssystem gesperrt. Ein Schalter zum Übergehen ist nicht vorgesehen.

## Ablauf eines Updates im späteren System

1. Paket prüfen: Kanal, Signatur, Board, Version.
2. Inaktiven Platz schreiben und zurücklesen.
3. Platz als Versuch markieren, aktiven Platz unverändert lassen.
4. Neu starten, Gesundheitsprüfung.
5. Erst nach Erfolg bestätigen. Sonst zurück auf den alten Platz.
6. Scheitern beide Plätze, startet die Recovery. Sie schreibt nichts ohne Bestätigung.

U-Boot kennt dafür `bootcount`, `bootlimit` und `altbootcmd`. Ohne gesetztes `altbootcmd`
bleibt es nach dem Limit in der Konsole stehen, das wäre am Fernseher ein Totalausfall.
([U-Boot](https://docs.u-boot-project.org/en/latest/api/bootcount.html), Suchauszug)
