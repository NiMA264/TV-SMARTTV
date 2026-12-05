import { crc32 } from 'node:zlib';

const KOPF = 0x4000;

export default {
  id: 'upgradeskript',
  name: 'MStar-Upgradeskript',
  quelle: 'https://github.com/Benjamin-Dobell/kogan-tv-gpl/blob/master/MstarUpgrade.md und https://github.com/dipcore/mstar-bin-tool (inoffiziell)',
  magie: [Buffer.from('filepartload ')],
  pruefe(r, gefunden) {
    if (gefunden >= KOPF) return null;
    const kopf = r.lies(0, KOPF);
    if (!kopf) return null;
    let ende = KOPF;
    while (ende > 0 && kopf[ende - 1] === 0xff) ende -= 1;
    const text = kopf.toString('latin1', 0, ende);
    if (/[^\t\n\r\x20-\x7e]/.test(text) || !/mmc (write|create|unlzo)|nand write|sf write/.test(text)) return null;

    const teile = [...text.matchAll(/^mmc create (\S+) 0x([0-9a-f]+)/gim)];
    const summe = teile.reduce((s, m) => s + parseInt(m[2], 16), 0);
    const aussagen = [
      { bereich: 'update', text: 'Die Datei beginnt mit einem Skript, das der Bootloader beim Update ausführt' },
      { bereich: 'bootloader', text: 'Skriptbefehle eines U-Boot-artigen Bootloaders', guete: 'hinweis' },
    ];
    if (/\bmmc\b/.test(text)) aussagen.push({ bereich: 'flash', text: 'Das Skript schreibt in eMMC' });
    if (/nand write/.test(text)) aussagen.push({ bereich: 'flash', text: 'Das Skript schreibt in NAND' });
    if (/sf write/.test(text)) aussagen.push({ bereich: 'flash', text: 'Das Skript schreibt in SPI-Flash' });
    if (teile.length) aussagen.push({ bereich: 'flash', text: `${teile.length} Partitionen mit zusammen mindestens ${(summe / 1048576).toFixed(1)} MiB` });
    if (/store_secure_info|secure/i.test(text)) aussagen.push({ bereich: 'signatur', text: 'Das Skript nennt Secure-Boot-Daten', guete: 'hinweis' });
    if (/recovery/i.test(text)) {
      aussagen.push({ bereich: 'wiederherstellung', text: 'Eine Recovery-Partition wird erwähnt. Ob sie einen Fehlschlag auffängt, ist offen', guete: 'hinweis' });
    }

    // Fußaufbau laut mstar-bin-tool: Magie, zwei CRC32, die ersten 16 Kopfbytes.
    let guete = 'struktur';
    const fuss = r.lies(r.groesse - 32, 32);
    if (fuss?.subarray(16).equals(kopf.subarray(0, 16)) && fuss.readUInt32LE(8) === crc32(kopf)) {
      guete = 'pruefsumme';
      aussagen.push({ bereich: 'signatur', text: 'Kopf-CRC32 stimmt. Das ist keine Signatur' });
    }
    return { guete, gruppe: 'kopf', felder: { partitionen: teile.map((m) => m[1]), summe }, aussagen };
  },
};
