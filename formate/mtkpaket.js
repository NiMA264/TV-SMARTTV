const HERSTELLER = ['hise', 'Shar', 'TPV_', 'TPV\0', 'PHIL', 'Phil'];

export default {
  id: 'mtkpaket',
  name: 'MediaTek-Updatepaket',
  quelle: 'https://raw.githubusercontent.com/openlgtv/epk2extract/master/include/mediatek_pkg.h (inoffiziell)',
  magie: [Buffer.from('#DH@FiRm')],
  versatz: 4,
  pruefe(r, ab) {
    if (ab !== 0 && ab !== 0x80) return null;
    const h = r.lies(ab, 144);
    if (!h || !HERSTELLER.includes(h.toString('latin1', 0, 4))) return null;
    const produkt = h.toString('latin1', 80, 120).split('\0')[0];
    const aussagen = [
      { bereich: 'update', text: 'Updatepaket im MediaTek-Containerformat' },
      { bereich: 'signatur', text: 'Der Kopf enthält ein 16-Byte-HMAC-Feld. Inhalte dieses Formats sind oft verschlüsselt', guete: 'hinweis' },
    ];
    if (/^[\x20-\x7e]+$/.test(produkt)) aussagen.push({ bereich: 'soc', text: `Produktkennung im Paket "${produkt}"` });
    return { guete: 'struktur', felder: { produkt }, aussagen };
  },
};
