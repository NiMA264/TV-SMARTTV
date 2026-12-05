// GUID-Partitionstabelle, wie sie auf eMMC liegt. Nur gelesen.
import { crc32 } from 'node:zlib';

const MAX_EINTRAEGE = 256;

export default {
  id: 'gpt',
  name: 'GUID-Partitionstabelle',
  quelle: 'https://uefi.org/specs/UEFI/2.10/05_GUID_Partition_Table_Format.html',
  magie: [Buffer.from('EFI PART')],
  pruefe(r, ab) {
    const h = r.lies(ab, 92);
    if (!h || h.readUInt32LE(12) !== 92) return null;
    const ohne = Buffer.from(h);
    ohne.writeUInt32LE(0, 16);
    if (crc32(ohne) !== h.readUInt32LE(16)) return null;

    // Nur der vordere Kopf (LBA 1) hat seine Tabelle direkt hinter sich.
    if (h.readBigUInt64LE(24) !== 1n || h.readBigUInt64LE(72) !== 2n) return null;
    const anzahl = h.readUInt32LE(80);
    if (!anzahl || anzahl > MAX_EINTRAEGE || h.readUInt32LE(84) !== 128) return null;

    for (const sektor of [512, 4096]) {
      const tabelle = r.lies(ab + sektor, anzahl * 128);
      if (!tabelle || crc32(tabelle) !== h.readUInt32LE(88)) continue;
      const partitionen = [];
      let summe = 0;
      for (let p = 0; p < tabelle.length; p += 128) {
        const e = tabelle.subarray(p, p + 128);
        if (e.subarray(0, 16).every((x) => x === 0)) continue;
        const name = e.toString('utf16le', 56, 128).split('\0')[0].replace(/[^\x20-\x7e]/g, '?');
        const bytes = Number(e.readBigUInt64LE(40) - e.readBigUInt64LE(32) + 1n) * sektor;
        summe += bytes;
        partitionen.push({ name, bytes });
      }
      const namen = partitionen.map((x) => x.name).join(', ').slice(0, 240);
      const aussagen = [
        { bereich: 'flash', text: `${partitionen.length} Partitionen mit zusammen ${(summe / 1048576).toFixed(1)} MiB, Sektor ${sektor} Bytes: ${namen}` },
      ];
      if (partitionen.some((x) => /recovery|rescue/i.test(x.name))) {
        aussagen.push({ bereich: 'wiederherstellung', text: 'Eine Partition heißt nach einer Recovery. Ihre Wirkung ist nicht belegt', guete: 'hinweis' });
      }
      return { guete: 'pruefsumme', felder: { sektor, partitionen, summe }, aussagen };
    }
    return null;
  },
};
