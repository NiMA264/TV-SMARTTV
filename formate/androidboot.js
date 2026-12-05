export default {
  id: 'androidboot',
  name: 'Android-Boot-Image',
  quelle: 'https://source.android.com/docs/core/architecture/bootloader/boot-image-header',
  magie: [Buffer.from('ANDROID!')],
  pruefe(r, ab) {
    const h = r.lies(ab, 48);
    if (!h) return null;
    const version = h.readUInt32LE(40);
    const kernel = h.readUInt32LE(8);
    if (version > 4 || !kernel || ab + kernel > r.groesse) return null;
    if (version < 3) {
      // Bei Version 0 bis 2 steht bei 36 die Seitengröße.
      const seite = h.readUInt32LE(36);
      if (seite < 2048 || seite > 65536 || (seite & (seite - 1)) !== 0) return null;
    }
    return {
      guete: 'struktur',
      felder: { version, kernel },
      merkmale: ['linux', 'android'],
      aussagen: [
        { bereich: 'betriebssystem', text: `Android-Boot-Image, Kopfversion ${version}` },
        { bereich: 'bootloader', text: 'Erwartet einen Bootloader für Android-Boot-Images', guete: 'hinweis' },
      ],
    };
  },
};
