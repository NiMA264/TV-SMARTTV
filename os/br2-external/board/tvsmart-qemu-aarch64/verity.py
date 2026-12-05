#!/usr/bin/env python3
"""dm-verity-Hash-Baum (Format 1, SHA-256) fuer ein Dateisystemabbild, ohne veritysetup.

Format nach Linux Documentation/admin-guide/device-mapper/verity.rst und drivers/md/dm-verity-target.c:
  - Datenbloecke und Hashbloecke je 4096 Byte, Digest SHA-256 (32 Byte), 128 Digests je Hashblock
  - Version 1: Salz wird vor die Daten gestellt (sha256(salz || block)), Rest des Hashblocks mit Nullen
  - Ebene 0 haelt die Digests der Datenbloecke; Ebene i+1 die Digests der Bloecke von Ebene i
  - Anzahl Ebenen: kleinste L mit (datenbloecke - 1) >> (7 * L) == 0 (wie der Kernel)
  - Ablage ab hash_start: zuerst die oberste Ebene, zuletzt Ebene 0 (hash_level_block im Kernel)
  - Wurzel = sha256(salz || einziger Block der obersten Ebene)
Ohne Superblock: alle Angaben stehen in der Kernel-Befehlszeile (dm-mod.create), die aus dem signierten FIT kommt.

Aufruf:
  verity.py ABBILD AUSGABE SALZ_HEX     schreibt ABBILD (aufgefuellt auf 4096) + Hash-Baum nach AUSGABE und gibt
                                         datenbloecke, hash_start (in Bloecken), wurzel, salz als key=value aus
  verity.py --pruefe AUSGABE DATENBLOECKE HASH_START WURZEL SALZ   prueft einen vorhandenen Baum (Exitcode 1 bei Fehler)
"""
import hashlib
import sys

BLOCK = 4096
JE_BLOCK = BLOCK // 32  # 128
BITS = 7


def ebenen(datenbloecke):
    n = 0
    while BITS * n < 64 and (datenbloecke - 1) >> (BITS * n):
        n += 1
    return n


def digest(salz, daten):
    return hashlib.sha256(salz + daten).digest()


def baue(daten, salz):
    """daten: Bytes, Laenge Vielfaches von BLOCK. Liefert (ebenenliste von unten nach oben, wurzel)."""
    anzahl = len(daten) // BLOCK
    stufe = [digest(salz, daten[i * BLOCK:(i + 1) * BLOCK]) for i in range(anzahl)]
    liste = []
    for _ in range(ebenen(anzahl)):
        bloecke = []
        for i in range(0, len(stufe), JE_BLOCK):
            inhalt = b''.join(stufe[i:i + JE_BLOCK])
            bloecke.append(inhalt + b'\0' * (BLOCK - len(inhalt)))
        liste.append(bloecke)
        stufe = [digest(salz, b) for b in bloecke]
    # Bei genau einem Datenblock gibt es keine Ebene; die Wurzel ist dann dessen Digest.
    wurzel = stufe[0]
    return liste, wurzel


def schreibe(abbild, ausgabe, salz_hex):
    salz = bytes.fromhex(salz_hex)
    with open(abbild, 'rb') as f:
        daten = f.read()
    if len(daten) % BLOCK:
        daten += b'\0' * (BLOCK - len(daten) % BLOCK)
    liste, wurzel = baue(daten, salz)
    with open(ausgabe, 'wb') as f:
        f.write(daten)
        for bloecke in reversed(liste):
            for b in bloecke:
                f.write(b)
    hash_bloecke = sum(len(b) for b in liste)
    print(f'datenbloecke={len(daten) // BLOCK}')
    print(f'hash_start={len(daten) // BLOCK}')
    print(f'hash_bloecke={hash_bloecke}')
    print(f'wurzel={wurzel.hex()}')
    print(f'salz={salz_hex}')


def pruefe(ausgabe, datenbloecke, hash_start, wurzel_hex, salz_hex):
    salz = bytes.fromhex(salz_hex)
    with open(ausgabe, 'rb') as f:
        alles = f.read()
    daten = alles[:datenbloecke * BLOCK]
    liste, wurzel = baue(daten, salz)
    erwartet = b''.join(b for bloecke in reversed(liste) for b in bloecke)
    vorhanden = alles[hash_start * BLOCK:hash_start * BLOCK + len(erwartet)]
    ok = wurzel.hex() == wurzel_hex and vorhanden == erwartet
    print('verity: gleich' if ok else 'verity: ABWEICHUNG')
    return 0 if ok else 1


if __name__ == '__main__':
    if len(sys.argv) == 7 and sys.argv[1] == '--pruefe':
        sys.exit(pruefe(sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6]))
    if len(sys.argv) == 4:
        schreibe(sys.argv[1], sys.argv[2], sys.argv[3])
        sys.exit(0)
    print(__doc__)
    sys.exit(2)
