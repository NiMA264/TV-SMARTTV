// Bytegleiches ZIP: feste Zeit, sortierte Namen. Grundlage des reproduzierbaren APK-Baus.
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

const DATUM = (1 << 5) | 1; // 01.01.1980 00:00

export function liesZip(b) {
  let e = b.length - 22;
  while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e -= 1;
  if (e < 0) throw new Error('Kein ZIP');
  const liste = [];
  let p = b.readUInt32LE(e + 16);
  for (let i = 0; i < b.readUInt16LE(e + 10); i += 1) {
    const methode = b.readUInt16LE(p + 10);
    const gepackt = b.readUInt32LE(p + 20);
    const n = b.readUInt16LE(p + 28);
    const kopf = b.readUInt32LE(p + 42);
    const start = kopf + 30 + b.readUInt16LE(kopf + 26) + b.readUInt16LE(kopf + 28);
    const roh = b.subarray(start, start + gepackt);
    liste.push({
      name: b.toString('utf8', p + 46, p + 46 + n),
      daten: methode === 8 ? inflateRawSync(roh) : Buffer.from(roh),
      ungepackt: methode === 0,
    });
    p += 46 + n + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return liste;
}

export function schreibeZip(liste) {
  const lokal = [];
  const verzeichnis = [];
  let position = 0;
  for (const e of [...liste].sort((x, y) => (x.name < y.name ? -1 : 1))) {
    const name = Buffer.from(e.name);
    const inhalt = e.ungepackt ? e.daten : deflateRawSync(e.daten, { level: 9 });
    const kopf = Buffer.alloc(26);
    kopf.writeUInt16LE(20, 0);
    kopf.writeUInt16LE(0x800, 2);
    kopf.writeUInt16LE(e.ungepackt ? 0 : 8, 4);
    kopf.writeUInt16LE(DATUM, 8);
    kopf.writeUInt32LE(crc32(e.daten), 10);
    kopf.writeUInt32LE(inhalt.length, 14);
    kopf.writeUInt32LE(e.daten.length, 18);
    kopf.writeUInt16LE(name.length, 22);

    const l = Buffer.alloc(4);
    l.writeUInt32LE(0x04034b50);
    lokal.push(l, kopf, name, inhalt);

    const z = Buffer.alloc(6);
    z.writeUInt32LE(0x02014b50);
    z.writeUInt16LE(20, 4);
    const rest = Buffer.alloc(14);
    rest.writeUInt32LE(position, 10);
    verzeichnis.push(z, kopf, rest, name);

    position += 30 + name.length + inhalt.length;
  }
  const v = Buffer.concat(verzeichnis);
  const ende = Buffer.alloc(22);
  ende.writeUInt32LE(0x06054b50);
  ende.writeUInt16LE(liste.length, 8);
  ende.writeUInt16LE(liste.length, 10);
  ende.writeUInt32LE(v.length, 12);
  ende.writeUInt32LE(position, 16);
  return Buffer.concat([...lokal, v, ende]);
}
