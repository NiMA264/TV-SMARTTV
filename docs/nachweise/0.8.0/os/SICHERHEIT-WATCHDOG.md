# 0.8.0 Phase 3: Aufbau von Update-Sicherheit und System-Watchdog

Beschreibt, was gebaut wurde und warum. Ergebnisse stehen in `AUSWERTUNG-P3.md`.

## Signierte Aktualisierungen

**Paketformat `TVS-UPDATE-2`.** Das Manifest steht im ersten 4-KiB-Block, die Nutzdaten ab 1 MiB:

```
format=TVS-UPDATE-2
geraet=tvsmart-qemu-x86_64
version=0.8.0-u1
folge=801
ziel=system
bytes=100663296
sha256=<Nutzdaten>
art=gut
schluessel=8d229a5c82f4e392
signatur=<Ed25519, 128 Hex-Zeichen>   (letzte Zeile, signiert ist alles davor)
```

**Kryptografie.** Es gibt keine eigene Kryptografie.

- Im Gerät prüft `tvs-signatur` (`os/oberflaeche/dienste/signatur.c`) mit libsodium 1.0.22: `crypto_sign_verify_detached` für Ed25519 und `crypto_hash_sha256` für die Schlüsselkennung.
- Signiert wird auf dem Bauhost mit OpenSSL 3.5 (`genpkey -algorithm ed25519`, `pkeyutl -sign -rawin`).
- libsodium wurde von Buildroot gegen dessen Hash-Datei geprüft (1,65 MB Download).

**Prüfschlüssel.** Der öffentliche Schlüssel ist fest im nur lesbar eingehängten System hinterlegt (`/etc/tvs/update-schluessel`).

- Es ist ein **Testschlüssel** (Kennung `8d229a5c82f4e392`).
- Der private Teil liegt nur in der Bau-Distribution auf E: (`/opt/tvsmart/schluessel`, Rechte 0600), nicht im Projekt und nicht in Git. Ein Test prüft, dass im Projekt kein privater Schlüssel steht.
- Ein zweiter Schlüssel (`fremd.key`) dient nur zum Prüfen nicht autorisierter Pakete.
- **Es wurde kein produktiver Schlüssel erzeugt.**

**Reihenfolge in `tvs-update installiere`.** Vor Schritt 7 wird nichts geschrieben:

1. Format. Format 1 ohne Signatur wird abgewiesen (`update_unsigniert`).
2. Signatur des Manifests (`update_signatur`, `update_schluessel`).
3. Gerät (`update_geraet`) und Angaben des Manifests.
4. Kein Versionsrückschritt (`update_rueckschritt`). Die Folge muss größer sein als die des laufenden Systems und mindestens `min_folge` erreichen. `min_folge` steigt beim Bestätigen eines Updates.
5. Kein offener Probestart, Partition vorhanden, Größe passt.
6. SHA-256 der Nutzdaten auf dem Medium gegen die signierte Prüfsumme.
7. Erst dann wird geschrieben:
   - Zielpartition als ungültig markieren (`gut_X=`) und ihren Anfang nullen.
   - Nutzdaten schreiben.
   - Geschriebene Partition erneut prüfen.
   - Probestart setzen.

**Bootsteuerung gegen Stromausfall.** Die Bootsteuerung liegt doppelt vor: `grubenv` und `grubenv.b`, beide mit dem Kennzeichen `tvs_env=1`.

- Geschrieben wird je Datei über eine neue Datei mit `rename`, zuerst die Hauptdatei, dann die Sicherung. Ein Stromausfall trifft höchstens eine von beiden.
- GRUB nimmt die Sicherung, wenn die Hauptdatei ungültig ist. Sind beide ungültig, startet A, und das System schreibt beide neu.

## System-Watchdog

**Hardware.** Intel 6300ESB, im Emulator `-device i6300esb -action watchdog=reset`, Kerneltreiber `CONFIG_I6300ESB_WDT`. Ohne `nowayout`: Die Wiederherstellung öffnet `/dev/watchdog` nicht und läuft daher ohne Watchdog.

**Dienst `tvs-wache`** (`os/oberflaeche/dienste/wache.c`, gestartet von `S08wache`). Er bedient den Watchdog nur, solange zwei Bedingungen gelten:

- Die Oberfläche war bis `wache.start_s` (60 s) bereit (`/run/tvs/bereit`).
- Danach ändert sich ihr Puls mindestens alle `wache.puls_max_s` (10 s). Der Puls `/run/tvs/puls` ist ein Zähler, den nur die laufende Hauptschleife erhöht.

Ist eine Bedingung verletzt, geschieht Folgendes:

1. Ereignis `ausloesung` melden.
2. Zähler `wache` in der Bootsteuerung erhöhen (Helfer mit Zeitlimit).
3. Den Watchdog nicht mehr bedienen. Die Hardware setzt nach 20 s zurück.
4. Wirkt die Hardware nicht, startet der Dienst selbst neu und meldet `wirkungslos`.

Bekam der Dienst selbst länger keine Rechenzeit (angehaltenes System, Emulator ohne Rechenzeit auf dem Wirt), zählt diese Lücke nicht als Hänger. Echte Hänger des ganzen Systems fängt dann die Hardware, weil niemand sie bedient.

**Keine Endlosschleife.** GRUB zählt jeden Start der aktiven Partition (`zaehler` 1, 2, 3, dann `voll`); drei Auslösungen (`wache=3`) gelten ebenfalls als voll. Bei voll gilt:

- Ist die andere Partition gültig (`gut_A`/`gut_B`) und wurde noch nicht gewechselt (`wechsel`), wechselt GRUB einmal dorthin (`rueckfall=2`).
- Sonst startet die Wiederherstellung mit `tvs.wache=0` und `panic=0`, also ohne Watchdog und ohne Neustart bei Kernel-Panik. Dort endet jede automatische Neustartfolge.

**Beschädigte Systempartition.** Der Kernel liegt auf der Systempartition. Kann GRUB ihn nicht lesen, startet kein Linux und damit auch kein Watchdog. Diesen Fall fand die Abnahme `abnahme-04` (W5): GRUB blieb mit „Failed to boot both default and fallback entries“ im Menü stehen. Seitdem prüft GRUB vor dem Start `[ -f (hd0,msdos$teil)/boot/bzImage ]`:

- Fehlt der Kernel im Probestart, bricht GRUB den Probestart ab (`rueckfall=1`).
- Fehlt er auf der aktiven Partition, wechselt GRUB sofort auf die andere gültige Partition (`rueckfall=2`).
- Gibt es kein startfähiges System, meldet GRUB `kein_system` und startet nichts automatisch. Das ist ein Stillstand, keine Schleife; die Wiederherstellung braucht dann einen externen Weg.

Zurückgesetzt wird so:

- Nach 30 s gesundem Betrieb setzt `tvs-update gesund kurz` den Startzähler zurück.
- Nach 30 min gesundem Betrieb oder in einer bereiten Wiederherstellung setzt `tvs-update gesund lang` auch den Watchdog-Zähler zurück.

Die Logik ist in `test/legacy-os-08.test.js` nachgestellt. Dort ist belegt: Aus jedem Zustand führen höchstens sechs normale Starts in die Wiederherstellung, danach folgt kein weiterer automatischer Start.

**Testeingriffe** (nur Emulatorprofil, nur im Normalmodus, über QEMU `fw_cfg`):

- `einfrieren`: Die Hauptschleife hängt 5 s nach „bereit“.
- `ui-startet-nicht`: Die Oberfläche endet sofort mit Code 4.
- `kein-bereit`: Die Oberfläche läuft, meldet sich aber nie bereit.
- `last`: Zwei Rechenfäden belegen beide vCPU.
