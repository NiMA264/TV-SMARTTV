export default {
  id: 'cramfs',
  name: 'CramFS-Dateisystem',
  quelle: 'https://raw.githubusercontent.com/torvalds/linux/master/include/uapi/linux/cramfs_fs.h',
  magie: [Buffer.from('453dcd28', 'hex')],
  pruefe(r, ab) {
    const h = r.lies(ab, 76);
    if (!h || h.toString('latin1', 16, 32) !== 'Compressed ROMFS') return null;
    const groesse = h.readUInt32LE(4);
    return {
      guete: 'struktur',
      felder: { groesse, dateien: h.readUInt32LE(44) },
      merkmale: ['linux'],
      aussagen: [
        { bereich: 'format', text: `CramFS, little-endian, ${groesse} Bytes` },
        { bereich: 'betriebssystem', text: 'CramFS ist ein Linux-Dateisystem', guete: 'hinweis' },
      ],
    };
  },
};
