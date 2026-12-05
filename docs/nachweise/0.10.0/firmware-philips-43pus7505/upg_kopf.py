"""Liest nur den Klartextkopf von autorun.upg aus dem ZIP (erste 4 KiB) und zeigt Felder, Zahlen und den Uebergang
zu Daten hoher Entropie. Aufruf: python -I upg_kopf.py ARCHIV.zip"""
import math
import struct
import sys
import zipfile

with zipfile.ZipFile(sys.argv[1]) as z, z.open('autorun.upg') as f:
    k = f.read(4096)
print('Magic', k[:4], 'Wort4', struct.unpack('<I', k[4:8])[0], 'Wort8 (Laenge Kopftext?)', struct.unpack('<I', k[8:12])[0])
n = struct.unpack('<I', k[8:12])[0]
text = k[12:12 + n]
print('Kopftext:', text.decode('ascii', 'replace'))
for start in range(0, 4096, 256):
    b = k[start:start + 256]
    h = [0] * 256
    for x in b:
        h[x] += 1
    e = -sum(c / 256 * math.log2(c / 256) for c in h if c)
    print(f'{start:5d}: Entropie {e:.2f}  {b[:32].hex()}')
