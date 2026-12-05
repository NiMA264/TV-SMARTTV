const PACK = { 1: 'gzip', 2: 'LZMA', 3: 'LZO', 4: 'XZ', 5: 'LZ4', 6: 'Zstandard' };

export default {
  id: 'squashfs',
  name: 'SquashFS-Dateisystem',
  quelle: 'https://dr-emann.github.io/squashfs/',
  magie: [Buffer.from('hsqs')],
  pruefe(r, ab) {
    const h = r.lies(ab, 96);
    if (!h) return null;
    const block = h.readUInt32LE(12);
    const log = h.readUInt16LE(22);
    const pack = h.readUInt16LE(20);
    if (h.readUInt16LE(28) !== 4 || h.readUInt16LE(30) !== 0 || log < 12 || log > 20 || block !== 2 ** log || !PACK[pack]) return null;

    const benutzt = Number(h.readBigUInt64LE(40));
    const inodes = h.readUInt32LE(4);
    const inodetabelle = Number(h.readBigUInt64LE(64));
    if (!inodes || benutzt < 96 || inodetabelle < 96 || inodetabelle >= benutzt) return null;

    const vollstaendig = ab + benutzt <= r.groesse;
    return {
      guete: 'struktur',
      felder: { block, inodes, benutzt, kompression: PACK[pack], vollstaendig },
      merkmale: ['linux'],
      aussagen: [
        { bereich: 'format', text: `SquashFS 4.0, ${PACK[pack]}, ${inodes} Inodes, ${benutzt} Bytes${vollstaendig ? '' : ', abgeschnitten'}` },
        { bereich: 'betriebssystem', text: 'SquashFS ist ein Linux-Dateisystem', guete: 'hinweis' },
        { bereich: 'flash', text: `Dieses Dateisystem belegt mindestens ${(benutzt / 1048576).toFixed(1)} MiB` },
      ],
    };
  },
};
