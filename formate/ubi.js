import { crc32 } from 'node:zlib';

export default {
  id: 'ubi',
  name: 'UBI-Blockkopf',
  quelle: 'https://raw.githubusercontent.com/torvalds/linux/master/drivers/mtd/ubi/ubi-media.h',
  magie: [Buffer.from('UBI#')],
  pruefe(r, ab) {
    const h = r.lies(ab, 64);
    if (!h || h[4] !== 1) return null;
    // Der Kernel rechnet CRC32 ohne abschließendes XOR.
    if (((crc32(h.subarray(0, 60)) ^ 0xffffffff) >>> 0) !== h.readUInt32BE(60)) return null;
    const vid = h.readUInt32BE(16);
    const daten = h.readUInt32BE(20);
    return {
      guete: 'pruefsumme',
      gruppe: `${vid}/${daten}`,
      blockbereich: 'flash',
      felder: { vid_hdr_offset: vid, data_offset: daten },
      merkmale: ['linux'],
      aussagen: [
        { bereich: 'flash', text: `UBI-Abbild für rohen Flash, Datenbeginn je Block bei ${daten} Bytes` },
        { bereich: 'betriebssystem', text: 'UBI ist eine Linux-Schicht für rohen Flash', guete: 'hinweis' },
      ],
    };
  },
};
