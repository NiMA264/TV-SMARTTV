"""Nur lesende Strukturanalyse eines Firmwarearchivs (ZIP) ohne Entpacken auf die Platte.
Aufruf: python -I upg_analyse.py ARCHIV.zip
Je Eintrag: Groesse, CRC, Kopfbytes, Entropie (Stichproben je MiB), Fundstellen bekannter Kennungen.
Es wird nichts ausgefuehrt, nichts veraendert, nichts entschluesselt."""
import math
import sys
import zipfile

KENNUNGEN = {
    b'hsqs': 'squashfs (LE)', b'sqsh': 'squashfs (BE)', b'\x1f\x8b\x08': 'gzip', b'\xfd7zXZ\x00': 'xz',
    b'BZh9': 'bzip2', b'\x27\x05\x19\x56': 'U-Boot uImage', b'\xd0\x0d\xfe\xed': 'Device Tree / FIT',
    b'UBI#': 'UBI', b'\x85\x19\x03\x20': 'JFFS2', b'ANDROID!': 'Android-Bootabbild', b'-----BEGIN': 'PEM-Block',
    b'Linux version': 'Linux-Kernelkennung', b'U-Boot ': 'U-Boot-Text', b'PK\x03\x04': 'ZIP', b'\x7fELF': 'ELF',
    b'Salted__': 'OpenSSL-verschluesselt', b'RSA': 'Text RSA', b'SHA256': 'Text SHA256', b'signature': 'Text signature',
    b'MStar': 'Text MStar', b'Mediatek': 'Text Mediatek', b'MediaTek': 'Text MediaTek', b'Novatek': 'Text Novatek',
    b'Realtek': 'Text Realtek', b'TPN206': 'Text TPN206', b'mstarupgrade': 'Text mstarupgrade',
}
EXT_MAGIC_VERSATZ = 0x438   # ext2/3/4: 0xEF53 an Versatz 1080 innerhalb des Dateisystems


def entropie(b):
    if not b:
        return 0.0
    h = [0] * 256
    for x in b:
        h[x] += 1
    n = len(b)
    return -sum(c / n * math.log2(c / n) for c in h if c)


def analysiere(z, info, max_funde=8):
    print(f'\n== {info.filename}  {info.file_size} Bytes (gepackt {info.compress_size}), CRC {info.CRC:08x}, Verfahren {info.compress_type}')
    funde = {}
    ent = []
    kopf = b''
    rest = b''
    pos = 0
    with z.open(info) as f:
        while True:
            block = f.read(1 << 20)
            if not block:
                break
            if not kopf:
                kopf = block[:256]
            ent.append(entropie(block[:65536]))
            daten = rest + block
            for k, name in KENNUNGEN.items():
                start = 0
                while len(funde.get(name, [])) < max_funde:
                    i = daten.find(k, start)
                    if i < 0:
                        break
                    funde.setdefault(name, []).append(pos - len(rest) + i)
                    start = i + 1
            # ext-Magic: nur an Sektorgrenzen pruefen
            for off in range(0, len(block) - EXT_MAGIC_VERSATZ - 2, 512):
                if block[off + EXT_MAGIC_VERSATZ:off + EXT_MAGIC_VERSATZ + 2] == b'\x53\xef' and block[off + 0x400 + 0x18:off + 0x400 + 0x1c] in (b'\x00\x00\x00\x00', b'\x01\x00\x00\x00', b'\x02\x00\x00\x00'):
                    funde.setdefault('ext2/3/4 (Kandidat)', [])
                    if len(funde['ext2/3/4 (Kandidat)']) < max_funde:
                        funde['ext2/3/4 (Kandidat)'].append(pos + off)
            rest = block[-32:]
            pos += len(block)
    druckbar = ''.join(chr(c) if 32 <= c < 127 else '.' for c in kopf[:128])
    print(f'   Kopf (hex): {kopf[:64].hex()}')
    print(f'   Kopf (Text): {druckbar}')
    if ent:
        hoch = sum(1 for e in ent if e > 7.9)
        print(f'   Entropie je MiB: min {min(ent):.2f}, mittel {sum(ent) / len(ent):.2f}, max {max(ent):.2f}; {hoch}/{len(ent)} Bloecke > 7,9 Bit/Byte')
    for name, liste in sorted(funde.items()):
        print(f'   {name}: {len(liste)}{"+" if len(liste) >= max_funde else ""} Fundstellen, erste bei {", ".join(hex(x) for x in liste[:4])}')


def main():
    z = zipfile.ZipFile(sys.argv[1])
    print(f'Archiv {sys.argv[1]}: {len(z.infolist())} Eintraege')
    for i in z.infolist():
        print(f'  {i.filename}  {i.file_size} Bytes  {i.date_time}')
    for i in z.infolist():
        if not i.is_dir():
            analysiere(z, i)


main()
