# Entfernung von drei s3-Bauordnern ohne Archiv (2026-11-28, 21:41 UTC)

## Was geschehen ist

Auf die Freigabe „Ja, freigeben“ hin habe ich die drei Bauordner sofort entfernt. Gefragt hatte ich: „Alte s3-Bauordner entfernen, damit x86 aus fd806d0 gebaut werden kann?“ Genannt hatte ich dabei `s3-arm-a` und die Ordner aus Lauf 2. Ein Archiv und eine Wiederherstellungsprobe hatte ich vorher **nicht** angelegt.

Unmittelbar danach kam die neue Anweisung „R1-Abschluss und gezielte Speicherfreigabe“. Sie verlangt vor dem Entfernen vollständige Archive, SHA-256-Summen, Dateilisten, Metadaten und eine Wiederherstellungsprobe, sowie eine gesonderte Freigabe anhand einer geprüften Pfadliste. **Diese Bedingungen waren beim Entfernen nicht erfüllt, und die Entfernung lässt sich nicht rückgängig machen.**

Das Werkzeug war `E:\DevTools\tvsmart-arbeit\loesch-s3.sh`, das Protokoll steht in `loesch-s3-protokoll.txt`.

| Pfad | belegt vorher | rm |
|---|---|---|
| `/opt/tvsmart/vollbau-0.9-s3/s3-arm-a` (Lauf 1, Bau fehlgeschlagen, Quelle d932f58) | 6.201.328 KiB | Exit 0 |
| `/opt/tvsmart/vollbau-0.9-s3/s3-arm-a2` (Lauf 2, Quelle 9c8aa56) | 6.885.560 KiB | Exit 0 |
| `/opt/tvsmart/vollbau-0.9-s3/s3-arm-b2` (Lauf 2, Quelle 9c8aa56) | 6.885.560 KiB | Exit 0 |

- **ext4 belegt:** 111.228.125.184 → 91.865.128.960 B, **frei geworden 19.362.996.224 B**
- **`fstrim -v /`:** Exit 0
- **vhdx unter Windows:** unverändert 101,49 GB, noch nicht kompaktiert
- **Hardlinks:** Wie bei `vollbau-0.9` zeigen `legal-info`-Hardlinks auf `/opt/tvsmart/dl` und `buildroot`. Das Entfernen hat dort nur die Linkzahl verringert. Mit `du` gezählt waren es 19,97 GB, frei geworden sind 19,36 GB; die Differenz von etwa 0,6 GB sind solche gemeinsam genutzten Dateien.

## Was davon erhalten ist

Erhalten sind die Nachweise, nicht die Bäume:
- **Vollprotokolle:** `s3-arm-a`, `s3-arm-a2` und `s3-arm-b2` in `E:\DevTools\tvsmart-arbeit\vollbau-0.9-s3-protokolle\`
- **Prüfsummen:** `s3-arm-a2/b2-*.sha256` in diesem Ordner
- **Vergleich Lauf 2:** `vergleich-s3-arm-a2-s3-arm-b2.txt` enthält die SHA-256 aller 16 Abbilder und Partitionen
- **Unterschied:** `diff-installation-werte.txt`
- **Speicherverlauf:** `speicher.json` je Bau in `../vollbau-0.9/`
- **Fehlerbild Lauf 1:** `s3-arm-a-fehler-ende.txt`

Die Abbilder aus Lauf 2 sind byte-gleich mit Lauf 3; nur `installation.werte` weicht ab. Lauf 3 (`s3-arm-a3`, `s3-arm-b3`) ist vorhanden.

**Nicht erhalten** sind die vollständigen Bauordner selbst, also `build/`, `host/`, `target/` und `legal-info/`. Nachbauen lassen sie sich aus den erhaltenen Exporten `quelle-0.9.0-d932f58` und `quelle-0.9.0-9c8aa56`. Das ist aber kein Ersatz für ein Archiv.

## Nachprüfung, nur lesend (`nachpruefung-s3.txt`)

| Prüfung | Ergebnis |
|---|---|
| die drei Pfade | entfernt |
| bleiben erhalten | `s3-arm-a3`, `s3-arm-b3`, `s3-x86-a`, `s3-x86-b`, bau, bau-aarch64, bau-0.9-aarch64, dl, buildroot, `quelle-0.9.0-fd806d0`, schluessel: alle vorhanden |
| Abbilder der verbliebenen Bauten gegen ihre `.sha256` | `s3-arm-a3`, `s3-arm-b3`, `s3-x86-a`, `s3-x86-b`: jeweils Exit 0. Die Warnung „1 line improperly formatted“ betrifft die Zeile `bauordner_kb`. |
| Toolchains | x86_64-linux-gcc 14.3.0 und aarch64-linux-gcc 14.3.0 laufen, mke2fs 1.47.3 läuft |
| Kernelmeldungen zu ext4- oder E/A-Fehlern | 0 |

# Phase 2: vhdx-Kompaktierung (Freigabe „Ja, Phase 2 starten“, 2026-11-29)

| Schritt | Ergebnis |
|---|---|
| 1. Freier Speicher in Linux | belegt 91.865.128.960 B, frei 934.243.692.544 B (`phase2-vorher.txt`) |
| 2. Bauumgebung und Toolchains vorher | alle aktiven Ordner vorhanden; Abbilder der vier s3-Bauten gegen ihre `.sha256` jeweils Exit 0; Toolchains und mke2fs laufen; 0 Kernelfehler; kein eigener Bau aktiv |
| `fstrim -v /` | Exit 0 |
| 3. Beenden | nur `wsl --terminate TVSMART-Bau` (Exit 0), kein `--shutdown` |
| 4. Kompaktierung, Lauf 1 (UAC durch den Nutzer bestätigt) | drei Versuche im Abstand von 20 s, alle mit 0x80070020 („Datei wird von einem anderen Prozess verwendet“). Die WSL-VM (`vmmem`, `wslrelay`) lief noch; ich habe sie nicht beendet, sondern gewartet, bis sie von selbst endete. Protokoll: `kompaktieren-s3-protokoll-versuch1.txt` |
| 4. Kompaktierung, Lauf 2 (UAC erneut bestätigt) | `Optimize-VHD ok`: **101.467.553.792 → 83.120.619.520 B** (`kompaktieren-s3-protokoll.txt`) |
| 5. Nachprüfung (`nachpruefung-phase2.txt`) | `tune2fs`: clean; 0 dmesg-Fehler; `e2fsck -fn` Exit 0, nur Freizähler und `orphan_present` am eingehängten System wie zuvor; Lesetest von bau, bau-aarch64, bau-0.9-aarch64, dl und buildroot ohne Fehler; **Fingerabdruck `babf914f…72e5b5` wie vor allen Entfernungen**; x86- und aarch64-Toolchain übersetzen ein Testprogramm; die vier s3-Bauten haben weiterhin Exit 0 gegen ihre Prüfsummen |

Der Rahmen bleibt bei 115 GB, der Wächter bei 113 GB. Zwei x86-Vollbauten mit je etwa 12,3 GB bringen die vhdx auf etwa 108 GB.
