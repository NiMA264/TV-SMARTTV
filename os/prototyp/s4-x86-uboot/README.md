# S4-Prototyp: U-Boot als x86-Firmware im Emulator

Das ist ein isolierter Machbarkeitsprototyp für S4, Weg A in `docs/S4-X86-HAERTUNG-0.9.md`, und kein Produktstand.

- **Was unberührt bleibt:** das Profil `tvsmart_qemu_x86_64` mit GRUB, seine Board-Dateien und die Abbilder in `dist/`.
- **Wo gebaut wird:** nur in `/opt/tvsmart/s4-proto` in der WSL-Distribution TVSMART-Bau.
- **Schlüssel:** Es wird kein neuer Schlüssel erzeugt. Signiert wird mit dem vorhandenen Testschlüssel `/opt/tvsmart/schluessel/start`, demselben wie bei qemu-aarch64.

| Datei | Zweck |
|---|---|
| `uboot.fragment` | Ergänzung zu `qemu-x86_64_defconfig`. Sie enthält dieselben Grundsätze wie qemu-aarch64: nur signierte FIT-Abbilder, die Umgebung nur aus dem Abbild, kein Abbruch per Taste, dazu den CFI-Zählerspeicher. |
| `tvsproto.env` | Startskript des Prototyps. Es enthält vier Prüfschritte: Zählerspeicher, FIT von Partition 2, signierte Eigenschaft, Linux-Start. |
| `tvs-x86.its` | FIT für x86 nach `doc/usage/fit/x86-fit-boot.rst` von U-Boot. Es enthält den flachen Kernel (gzip) und `setup.bin`, signiert wird die Konfiguration `tvs` mit `required = conf`. |
| `bau.sh` | Baut die Hilfswerkzeuge (Buildroot, nur Host-Pakete), dann U-Boot (Kreuzcompiler aus `/opt/tvsmart/bau`) und die Test-FIT-Abbilder: gut, unsigniert, manipuliert. |
| `test.sh` | Fälle im Emulator mit q35 und pc (i440fx) unter TCG. Je Fall läuft genau ein eigener QEMU-Prozess, beendet wird nur dieser. |

Aufruf in TVSMART-Bau:

```sh
sh bau.sh
sh test.sh AUSGABEORDNER
```

Die Ergebnisse stehen in `docs/S4-X86-HAERTUNG-0.9.md`, die Nachweise unter `docs/nachweise/0.9.0/os/s4-proto-*`.
