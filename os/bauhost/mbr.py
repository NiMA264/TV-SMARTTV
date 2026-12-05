#!/usr/bin/env python3
"""MBR-Partitionstabellen mit erweiterter Partition (ab S3, qemu-aarch64). Nur Standardbibliothek, mit python3 -I.

  mbr.py liste ABBILD
      je Partition eine Zeile "pN start=SEKTOR sektoren=ANZAHL typ=0xTT" (primaer und logisch, ohne die erweiterte
      selbst), dazu "ebr SEKTOR" je Verweisblock. Logische Partitionen zaehlen ab 5 wie bei Linux und U-Boot.
  mbr.py vorlage ABBILD AUSGABE
      Vorlage der Partitionstabelle fuer die Erstinstallation (genau 1 MiB):
        0..4095   Text: format=TVS-TABELLE-1, bedarf=BYTES (Ende der letzten Partition), je Stueck "stueck VERSATZ LAENGE"
        ab 4096   die Stuecke hintereinander, in der Reihenfolge der Zeilen
      Vom MBR nur die Bytes 440..511 (Datentraegerkennung, vier Eintraege, 55 AA), damit ein Bootlader im Bereich davor
      (Amlogic, Allwinner) unberuehrt bleibt; von jedem Verweisblock (EBR) der ganze Sektor.
  mbr.py medium AUSGABE SIGNATUR DATEI1 [DATEI2 ...]
      Datentraeger mit je einer primaeren Partition (Typ 0x83) je Datei, ausgerichtet auf 1 MiB, Groesse auf ganze MiB
      aufgerundet, in dieser Reihenfolge (hoechstens vier). SIGNATUR: Datentraegerkennung, z. B. 0x54565349.
"""
import os
import struct
import sys

SEKTOR = 512
MIB = 1048576
ERWEITERT = (0x05, 0x0F, 0x85)


def eintraege(block):
    if block[510:512] != b'\x55\xaa':
        raise SystemExit('keine gueltige Tabelle (55 AA fehlt)')
    for i in range(4):
        e = block[446 + 16 * i: 462 + 16 * i]
        typ = e[4]
        start, anzahl = struct.unpack('<II', e[8:16])
        yield i, typ, start, anzahl


def lies(f, lba):
    f.seek(lba * SEKTOR)
    b = f.read(SEKTOR)
    if len(b) != SEKTOR:
        raise SystemExit(f'Sektor {lba} ausserhalb des Abbilds')
    return b


def liste(pfad):
    teile, ebrs = [], []
    with open(pfad, 'rb') as f:
        mbr = lies(f, 0)
        erw = None
        for i, typ, start, anzahl in eintraege(mbr):
            if anzahl == 0:
                continue
            if typ in ERWEITERT:
                erw = start
            else:
                teile.append((i + 1, start, anzahl, typ))
        nr = 5
        naechster = 0
        while erw is not None:
            lba = erw + naechster
            ebrs.append(lba)
            if len(ebrs) > 64:
                raise SystemExit('zu viele Verweisbloecke (Schleife?)')
            e = list(eintraege(lies(f, lba)))
            _, typ, start, anzahl = e[0]
            if anzahl:
                teile.append((nr, lba + start, anzahl, typ))
                nr += 1
            _, typ2, start2, anzahl2 = e[1]
            if anzahl2 == 0 or typ2 not in ERWEITERT:
                break
            naechster = start2
    return teile, ebrs


def vorlage(pfad, aus):
    teile, ebrs = liste(pfad)
    stuecke = []
    with open(pfad, 'rb') as f:
        stuecke.append((440, lies(f, 0)[440:512]))
        for lba in ebrs:
            stuecke.append((lba * SEKTOR, lies(f, lba)))
    bedarf = max((s + n) * SEKTOR for _, s, n, _ in teile)
    kopf = ['format=TVS-TABELLE-1', f'bedarf={bedarf}'] + [f'stueck {o} {len(d)}' for o, d in stuecke]
    text = ('\n'.join(kopf) + '\n').encode('ascii')
    daten = b''.join(d for _, d in stuecke)
    if len(text) > 4096 or 4096 + len(daten) > MIB:
        raise SystemExit('Vorlage zu gross')
    inhalt = text + b'\0' * (4096 - len(text)) + daten
    with open(aus, 'wb') as f:
        f.write(inhalt + b'\0' * (MIB - len(inhalt)))
    print(f'vorlage {aus} bedarf={bedarf} stuecke={len(stuecke)}')


def medium(aus, signatur, dateien):
    if not 1 <= len(dateien) <= 4:
        raise SystemExit('eine bis vier Dateien')
    mbr = bytearray(SEKTOR)
    struct.pack_into('<I', mbr, 440, int(signatur, 0))
    lage = []
    pos = MIB
    for i, d in enumerate(dateien):
        groesse = os.path.getsize(d)
        mib = (groesse + MIB - 1) // MIB
        e = bytearray(16)
        e[4] = 0x83
        # CHS-Felder ungenutzt (0xFE 0xFF 0xFF wie bei grossen Datentraegern); Linux und U-Boot lesen LBA.
        e[1:4] = b'\xfe\xff\xff'
        e[5:8] = b'\xfe\xff\xff'
        struct.pack_into('<II', e, 8, pos // SEKTOR, mib * MIB // SEKTOR)
        mbr[446 + 16 * i: 462 + 16 * i] = e
        lage.append((d, pos, groesse))
        pos += mib * MIB
    mbr[510:512] = b'\x55\xaa'
    with open(aus, 'wb') as f:
        f.truncate(pos)
        f.seek(0)
        f.write(mbr)
        for d, p, _ in lage:
            f.seek(p)
            with open(d, 'rb') as q:
                while True:
                    b = q.read(MIB)
                    if not b:
                        break
                    f.write(b)
    for i, (d, p, g) in enumerate(lage):
        print(f'p{i + 1} start={p // SEKTOR} bytes={g} {os.path.basename(d)}')


def main():
    a = sys.argv[1:]
    if a[:1] == ['liste'] and len(a) == 2:
        teile, ebrs = liste(a[1])
        for nr, s, n, t in teile:
            print(f'p{nr} start={s} sektoren={n} typ=0x{t:02x}')
        for lba in ebrs:
            print(f'ebr {lba}')
    elif a[:1] == ['vorlage'] and len(a) == 3:
        vorlage(a[1], a[2])
    elif a[:1] == ['medium'] and len(a) >= 4:
        medium(a[1], a[2], a[3:])
    else:
        raise SystemExit(__doc__)


if __name__ == '__main__':
    main()
