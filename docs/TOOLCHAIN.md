# Toolchain-Untersuchung (22.11.2026)

`.toolchain/` belegt rund 21,3 GB (0.4.0: 20,6). **Für diese Untersuchung wurde nichts davon gelöscht.**

## Im Projekt

| Komponente | GB | Nötig für | Entbehrlich? |
|---|---|---|---|
| Systemabbild Android 14 | 8,2 | Abnahme API 34 | nein. `system.img` liegt unkomprimiert vor, NTFS-Komprimierung wäre möglich (ungetestet) |
| Systemabbild Android 6, ohne `userdata.img` | 1,2 | Abnahme API 23 | nein |
| `userdata.img` von Android 6 | 2,0 | Vorlage für neue virtuelle Geräte | nur solange das Gerät besteht, sonst nein |
| Virtuelle Geräte ohne Schnappschüsse | 3,2 | Zustand der Emulatoren | ja, werden neu erzeugt. Android 6 braucht dann wieder einen Neustart |
| **Schnappschüsse** `avd/*/snapshots` | 3,5 | nichts, gestartet wird mit `-no-snapshot` | **ja, ohne Nachteil** |
| **Android-ZIPs** `downloads/*.zip` | 1,5 | nichts nach dem Entpacken | **ja**, die `.ok`-Dateien behalten |
| Emulator | 1,05 | beide Android-Abnahmen | nein |
| platform-tools | 0,02 | adb | nein |
| webOS-Simulatoren, entpackt | 0,3 | webOS-Abnahme | nein |
| webOS-ZIPs | 0,17 | Prüfsummenkontrolle | bedingt, LG liefert nur über den Lizenzdialog |
| webOS CLI | 0,08 | IPK-Bau | nein |
| **npm-Cache** | 0,02 | nichts | **ja** |
| **Diagnoseordner** `webos/probe`, `diagnose`, `profil-*` | unter 0,3 | nichts | **ja** |
| Testfirmware | 0,01 | Analysator-Nachweis | nein |

**Ohne Funktionsverlust frei: rund 5,0 bis 5,3 GB.** Mit Neuerzeugung der virtuellen Geräte weitere 3,2 GB.

## Außerhalb des Projekts (nur mit ausdrücklicher Freigabe löschen)

| Ort | Größe | Herkunft |
|---|---|---|
| `%TEMP%\nsd4E56.tmp`, `nse768B.tmp`, `nseF9B3.tmp`, `nsf6AB0.tmp`, `nshB7AC.tmp`, `nsiBC17.tmp`, `nslC654.tmp`, `nsp8120.tmp`, `nspA7A6.tmp`, `nsr147E.tmp`, `nsvEB0A.tmp` | je 258 MB | hart beendeter webOS-Simulator 6.0. Inhalt geprüft: `app-64.7z` und Simulator |
| `%TEMP%\2ef5pckJLOEHZVYSisFAqlWwigP` | 203 MB | entpackter Simulator 6.0 |
| `Downloads\7a3150e1-46ab-4bb5-a800-25f2187eb698.tmp` | 58 MB | LG-Download, ins Projekt kopiert |
| `Downloads\a33cb9cc-1b75-4abb-a9a7-51ad2a698618.tmp` | 125 MB | LG-Download, ins Projekt kopiert |
| `%APPDATA%\.webos` | 2 KB | webOS CLI oder Simulator |
| `.emulator_console_auth_token`, Dateien in `.android` | wenige KB | Android-Emulator, siehe [Installation](INSTALLATION.md) |

Zusammen rund 3,1 GB.

**Nachtrag, nach Freigabe des Besitzers:**

- Die zwölf Temp-Ordner (2,97 GB) liegen im Papierkorb von C:. Der Platz wird erst frei, wenn sie
  dort entfernt werden. **Nur diese Einträge markieren und nicht „Papierkorb leeren“:** das leert
  alle Laufwerke, und im Papierkorb von F: liegt das alte Projekt.
- Die zwei `.tmp` in Downloads gab es nicht mehr. Dort liegen mit gleichem SHA-256
  `webOS_TV_6.0_Simulator_1.4.1_win.zip` und `webOS_TV_26_Simulator_1.5.0_win.zip`, erstellt 11:42.
  Wer sie so benannt oder gespeichert hat, ist nicht geklärt. Nach gesonderter Freigabe liegen
  auch sie (183 MB) im Papierkorb von C:. Die Projektkopien in `.toolchain/webos/downloads` bleiben.
- `%APPDATA%\.webos` und die Emulatordateien im Benutzerprofil sind unverändert.

Seit der Korrektur bekommt der Simulator in der Abnahme ein TEMP im Projekt,
das danach gelöscht wird. Wer den Simulator von Hand startet, sollte ihn über sein Fenster schließen.

## Stand 0.6

Die Tabelle oben ist von 0.5. Gemessen in 0.6: 22,9 GB, siehe [P0](P0-0.6.md).
`webos/diagnose` belegt 596 MB, nicht „unter 0,3“ GB. Gelöscht wurde in 0.6 nichts davon.
