# ODROID-C4: Bootloader-Binärdateien, Herkunft und Lizenzen

Stand 2026-11-30. **Nichts davon ist heruntergeladen.** Alle Angaben unten stammen aus der U-Boot-Doku im vorhandenen Quellarchiv (`u-boot-2026.01/doc/board/amlogic/`) und aus dem Wissensstand. Die markierten Punkte sind nach einem Download zu prüfen.

## 1. Warum Fremdbausteine nötig sind

Amlogic-SoCs starten nach einer Startkette von Amlogic, einer abgewandelten ARM Trusted Firmware:

1. **BL1** liegt im Boot-ROM des SoC. Es ist fest eingebaut und wird nicht verändert.
2. **BL2** richtet Takt und Arbeitsspeicher ein. Dazu gehören die DDR-Trainingsdateien `*.fw` und die Tabelle `acs.bin`.
3. **BL30 und BL301** sind die Firmware des Sicherheits-Koprozessors (SCP). Sie steuern Takt, Spannung und Bereitschaft.
4. **BL31** ist der Secure Monitor (PSCI).
5. **BL33** ist U-Boot. **Das ist unser Teil:** `u-boot-tvs.bin` aus diesem Bau, mit dem Prüfschlüssel der Startkette.

Laut U-Boot-Doku veröffentlicht Amlogic **keine Quellen** für BL2, BL30 und BL31 und kein Werkzeug zum Verpacken. Ohne diese Binärdateien gibt es keinen startfähigen Bootloader auf der microSD.

## 2. Benötigte Dateien (Board `odroid-c4`)

| Datei | Aufgabe | Art | Prüfen nach Download |
|---|---|---|---|
| `bl2.bin` | SoC- und DDR-Initialisierung | Amlogic-Binärdatei | SHA-256 festhalten |
| `acs.bin` | Boardtabelle für BL2 | Amlogic/Hardkernel | SHA-256 |
| `bl30.bin`, `bl301.bin` | SCP-Firmware | Amlogic/Hardkernel | SHA-256 |
| `bl31.img` | Secure Monitor | Amlogic-Binärdatei | SHA-256 |
| `ddr4_1d.fw`, `ddr4_2d.fw`, `ddr3_1d.fw`, `lpddr4_1d.fw`, `lpddr4_2d.fw`, `diag_lpddr4.fw`, `piei.fw`, `aml_ddr.fw` | DDR-Training | Amlogic-Binärdateien | Liste gegen das Archiv prüfen |
| `aml_encrypt_g12a` | Verpackungswerkzeug | **x86-Programm von Amlogic** | wird auf dem Bauhost **ausgeführt**, siehe Risiko |
| `blx_fix.sh` | Hilfsskript zum Auffüllen | Skript | lesen vor Gebrauch |

Die Dateiliste stammt aus dem Wissensstand. Maßgeblich ist der Inhalt des Ordners `odroid-c4/` nach dem Download.

## 3. Herkunft

| Quelle | Inhalt | Bewertung |
|---|---|---|
| `https://github.com/LibreELEC/amlogic-boot-fip`, Ordner `odroid-c4/`, Skript `build-fip.sh` | gesammelte FIP-Dateien vieler Boards; in der U-Boot-Doku 2026.01 genannt | **empfohlen**, weil U-Boot es dokumentiert. Zur Prüfung einen festen Commit verwenden |
| Hardkernel `u-boot`, Zweig `odroidg12-v2015.01`, Ordner `fip/` | Ursprung der C4-Dateien (Hersteller-U-Boot) | Gegenprobe: Prüfsummen vergleichen |

Die U-Boot-Doku beschreibt den Bau so:

```
./build-fip.sh odroid-c4 /pfad/u-boot-tvs.bin ausgabe/
```

Danach `ausgabe/u-boot.bin.sd.bin` in die Kopie des Abbilds eintragen:

```
sh os/br2-external/board/tvsmart-odroid-c4/fip-einsetzen.sh disk.img u-boot.bin.sd.bin disk-c4.img
```

## 3a. D1 vorbereitet (2026-11-30, nicht ausgeführt)

Die Angaben unten stammen aus den Metadaten der GitHub-API. Die Textdateien `LICENSE`, `build-fip.sh`, `g12a.inc` und `blx_fix.sh` wurden gelesen. Keine Binärdatei ist geladen.

| Punkt | Wert |
|---|---|
| Quelle | `https://github.com/LibreELEC/amlogic-boot-fip`, Commit `c592f26d9927719ec68096538dc19b1cf4d031c2` (2026-11-25) |
| Letzte Änderung an `odroid-c4/` | `b107eea` vom 2026-09-23: `bl301.bin` auf Hardkernel-Stand `47fb8f9a0`. Davor `0f123bb` (2020) |
| Umfang | 21 Dateien, **2.443.892 Bytes**. Davon ist `aml_encrypt_g12a` 1.750.647 B groß; ohne dieses Programm sind es 693.245 B |
| Nicht geladen | `acs_tool.py`, `bl31.bin` (nicht benötigt), alle anderen Boards |
| Skript | `E:\DevTools\tvsmart-arbeit\d1-amlogic-fip-laden.sh`. Fester Commit, nur HTTPS, Größe und Git-Blob-SHA-1 je Datei gegen vorab erfasste Werte, danach `SHA256SUMS`, kein Ausführungsrecht |
| Ziel | `E:\DevTools\tvsmart-arbeit\fremd\amlogic-boot-fip-c592f26`, nicht im Projekt, nicht im Git, nicht im Release |
| Offline-Probe des Skripts | Syntax geprüft; die Blob-Prüfsumme stimmt mit `git hash-object` überein |

**Ohne Amlogic-Programm (D3):** `g12a.inc` unterstützt `GXLIMG_PATH=…`. Dann verpackt das quelloffene `gxlimg` die Bausteine, und `aml_encrypt_g12a` wird weder gebraucht noch ausgeführt. D1 käme dann ohne diese Datei aus (693.245 B).

## 4. Lizenzen

**Befund D1 (gelesen am 2026-11-30):** Die `LICENSE` des Repositorys ist ein Amlogic-Vermerk von 2018. Sinngemäß sagt er:
- Der Inhalt ist vertraulich.
- Er wird nur unter einer Softwarelizenzvereinbarung (SLA) mit Amlogic bereitgestellt.
- Weitergabe **und Nutzung** sind ohne vorherige schriftliche Genehmigung von Amlogic untersagt.

Eine freie Lizenz für BL2, BL30, BL31, die DDR-Firmware und `aml_encrypt_g12a` gibt es damit nicht. Diese Dateien sind trotzdem verbreitet, unter anderem in LibreELEC, Armbian und der U-Boot-Doku. Das ändert aber nichts am Wortlaut.

**Folge:** Ob TV-SMARTTV diese Dateien auch nur intern nutzt, ist eine rechtliche Entscheidung des Projektinhabers. Sie fällt vor dem Download. Eine Weitergabe ist in jedem Fall ausgeschlossen. Ein Abbild mit eingetragenem FIP ist eine Weitergabe dieser Dateien.

| Punkt | Stand |
|---|---|
| Amlogic-Binärdateien (BL2, BL30, BL31, DDR-Firmware) | **Amlogic-Vermerk:** vertraulich, Nutzung und Weitergabe nur mit schriftlicher Genehmigung. Keine Weitergabe im Release, nicht ins Git-Projekt; die interne Nutzung entscheidet der Projektinhaber |
| `aml_encrypt_g12a` | proprietär, gleicher Vermerk; nicht weitergeben. Mit `gxlimg` vermeidbar |
| `build-fip.sh` und `blx_fix.sh` (LibreELEC) | Lizenz im Repository nach dem Download prüfen |
| U-Boot (BL33, unser Bau) | GPL-2.0+, Quelle liegt in `legal-info` |

**Folge für Releases:** Ein Release darf `disk.img` **ohne** Bootloader enthalten, so wie dieser Bau. Wer das Abbild startfähig macht, lädt die Bausteine selbst. Ein Abbild mit eingetragenem FIP darf erst nach geklärter Lizenz weitergegeben werden.

## 5. Risiken und Gegenmaßnahmen

| Risiko | Gegenmaßnahme |
|---|---|
| `aml_encrypt_g12a` ist ein fremdes x86-Programm und läuft auf dem Bauhost | in eigenem, leerem Ordner in WSL ausführen, ohne Netz, nicht als root. Alternativ das quelloffene `gxlimg` prüfen, das G12A/SM1-FIP ohne Amlogic-Programm erzeugen soll (**ungeprüft**, ebenfalls ein Download) |
| Manipulierte Dateien | festen Commit verwenden, SHA-256 aller Dateien festhalten, gegen den Hardkernel-Zweig vergleichen |
| Bootloader größer als der freie Bereich | `fip-einsetzen.sh` lehnt mehr als 3 MiB ab. Der Zählerbereich ab 3 MiB und die Partitionstabelle werden vorher und nachher verglichen |
| Secure Boot des SoC (eFuse) | wird **nicht** eingeschaltet. Kein Befehl schreibt eFuses; der eFuse-Treiber ist im Kernel abgeschaltet |

## 6. Benötigte Downloads (Freigabe nötig)

| Nr. | Download | Umfang (Schätzung) | Zweck |
|---|---|---|---|
| D1 | `LibreELEC/amlogic-boot-fip`, nur Ordner `odroid-c4` und `build-fip.sh` (fester Commit) | wenige MB | startfähiger Bootloader |
| D2 (optional) | Hardkernel `u-boot`, nur `fip/` des Zweigs `odroidg12-v2015.01` | wenige MB | Gegenprobe der Prüfsummen |
| D3 (optional) | `gxlimg` (Quellcode) | < 1 MB | FIP ohne Amlogic-x86-Programm |
| D4 (für den Videotest) | kurze H.264- und VP9-Testdateien bekannter Herkunft, z. B. die Testsequenzen der Kodi/LibreELEC-Community | je < 50 MB | H6 mit echten Spuren |

Für den Bau dieses BSP waren **keine** Downloads nötig. Alle Quellen lagen schon in `/opt/tvsmart/dl`.
