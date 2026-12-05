# Rechtliches: Impressum und Datenschutz

> **Hinweis zum öffentlichen Quellcode.**
> - Dieses Repository enthält **bewusst keine** Impressums-, Kontakt-, Adress- oder Personendaten.
> - Vor einer Veröffentlichung mit echten Kontaktdaten wird das Impressum **lokal** ergänzt und **nicht eingecheckt**.
> - Dieser Text ist keine Rechtsberatung. Vor einer Veröffentlichung bitte rechtlich prüfen lassen.
> - Die Angaben stammen aus `data/rechtliches.json`. Ein Test prüft, dass README, Apps, Assistent und Systemoberfläche dieselben Angaben zeigen.

## Impressum

Angaben gemäß § 5 DDG

Impressums- und Kontaktangaben (Anbieter, Anschrift, vertretungsberechtigte Person, E-Mail) werden
**lokal** gepflegt und sind **nicht Teil des öffentlichen Quellcodes**. Sie sind vor einer
Veröffentlichung in `data/rechtliches.json` auf dem Gerät/Build einzutragen und dürfen nicht
in das Repository eingecheckt werden.

## Datenschutzhinweis

### 1. Verantwortlicher

Anbieter: NIMAIUM. Die vollständigen Kontaktangaben werden lokal gepflegt und sind nicht Teil des öffentlichen Quellcodes.

### 2. Grundsatz

TV-SMARTTV überträgt **keine Daten an Server von NIMAIUM oder von TV-SMARTTV**. Das gilt für alle Teile: die Apps für Android TV und webOS, das Systemabbild und den Universal Installer.

TV-SMARTTV enthält:
- keine Nutzungsstatistik;
- keine Telemetrie;
- keine Werbung;
- kein Benutzerkonto;
- keine Cookies.

### 3. Was lokal auf dem Gerät gespeichert wird

| Daten | Wo | Zweck |
|---|---|---|
| Sprache, Schriftgröße, Darstellungsstufe | lokaler Speicher der App oder Einstellungsdatei des Systems | Bedienung |
| Medienadressen, die Sie selbst eingeben | lokaler Speicher der App | Medienbibliothek |
| Betriebsprotokolle der Systemoberfläche (Ereignisse, Fehler, Messwerte) | Datenspeicher des Geräts | Fehlersuche |
| Netzwerkeinstellung | Einstellungsdatei des Systems | Verbindung |

Diese Daten verlassen das Gerät nicht. Sie lassen sich löschen, indem Sie die App-Daten löschen oder die Datenpartition neu einrichten.

### 4. Verbindungen zu Dritten

Spielen Sie Medien von einer selbst eingegebenen Adresse ab, verbindet sich das Gerät direkt mit diesem Server. Dabei erhält der Betreiber des Servers technisch nötige Daten, zum Beispiel die IP-Adresse. Für diese Verarbeitung ist der jeweilige Betreiber verantwortlich.

### 5. Universal Installer (Windows)

Der Installer läuft lokal auf Ihrem PC.
- **Gerätesuche:** Sie sendet Suchanfragen nur ins **lokale Netz** (SSDP und mDNS). Gefundene Geräte im lokalen Netz fragt sie nach ihrer Gerätebeschreibung. Die Ergebnisse werden nur angezeigt und nicht übertragen.
- **Installationsassistent:** Er läuft im Browser über eine lokale Verbindung (127.0.0.1). Er speichert ein Sitzungskennzeichen nur für die Dauer der Browsersitzung.

### 6. Ihre Rechte

Sie haben das Recht auf:
- Auskunft (Art. 15 DSGVO);
- Berichtigung (Art. 16 DSGVO);
- Löschung (Art. 17 DSGVO);
- Einschränkung der Verarbeitung (Art. 18 DSGVO);
- Datenübertragbarkeit (Art. 20 DSGVO);
- Widerspruch (Art. 21 DSGVO).

Da NIMAIUM über TV-SMARTTV keine personenbezogenen Daten erhält, liegen in der Regel keine Daten über Sie vor.

Beschwerden richten Sie an eine Datenschutz-Aufsichtsbehörde, zum Beispiel an den Landesbeauftragten für Datenschutz und Informationsfreiheit Mecklenburg-Vorpommern.

### 7. Stand

2026-11-30, gültig ab Version 0.9.1. Das interne Test-Release 0.9.0-beta.1 bleibt unverändert.
