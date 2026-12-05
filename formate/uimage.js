import { crc32 } from 'node:zlib';

const OS = { 2: 'NetBSD', 5: 'Linux', 17: 'U-Boot' };
const ARCH = { 2: 'ARM', 3: 'x86', 5: 'MIPS', 6: 'MIPS64', 7: 'PowerPC', 9: 'SuperH', 22: 'ARM64', 24: 'x86-64' };
const ARTEN = { 1: 'Programm', 2: 'Kernel', 3: 'Ramdisk', 4: 'Mehrteilig', 5: 'Firmware', 6: 'Skript', 7: 'Dateisystem', 8: 'Devicetree' };
const PACK = { 0: 'keine', 1: 'gzip', 2: 'bzip2', 3: 'LZMA', 4: 'LZO', 5: 'LZ4', 6: 'Zstandard' };

export default {
  id: 'uimage',
  name: 'U-Boot-Image',
  quelle: 'https://raw.githubusercontent.com/u-boot/u-boot/master/include/image.h',
  magie: [Buffer.from('27051956', 'hex')],
  pruefe(r, ab) {
    const h = r.lies(ab, 64);
    if (!h) return null;
    const ohne = Buffer.from(h);
    ohne.writeUInt32BE(0, 4);
    if (crc32(ohne) !== h.readUInt32BE(4)) return null;

    const laenge = h.readUInt32BE(12);
    const name = h.toString('latin1', 32, 64).split('\0')[0];
    const os = OS[h[28]] ?? `Kennzahl ${h[28]}`;
    const summe = r.pruefsumme(ab + 64, laenge);
    const daten = summe === null ? 'Datei zu kurz' : summe === h.readUInt32BE(24) ? 'stimmt' : 'falsch';
    return {
      guete: 'pruefsumme',
      felder: { name, os, laenge, kopfsumme: 'stimmt', datensumme: daten },
      merkmale: h[28] === 5 ? ['linux'] : [],
      aussagen: [
        { bereich: 'bootloader', text: 'Image im U-Boot-Format. Der Bootloader des Geräts ist damit nicht bewiesen' },
        { bereich: 'betriebssystem', text: `${os}, Image "${name}"` },
        { bereich: 'architektur', text: ARCH[h[29]] ?? `Kennzahl ${h[29]}` },
        { bereich: 'format', text: `${ARTEN[h[30]] ?? h[30]}, Kompression ${PACK[h[31]] ?? h[31]}, ${laenge} Bytes, Datenprüfsumme ${daten}` },
        { bereich: 'signatur', text: 'CRC32 erkennt nur Übertragungsfehler und ist keine Signatur' },
      ],
    };
  },
};
