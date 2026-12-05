// Partitionsangabe in den Kernel-Startparametern: mtdparts= und blkdevparts=.
const EINHEIT = { '': 1, k: 1024, m: 1024 ** 2, g: 1024 ** 3 };
const TEIL = /^(-|0x[0-9a-f]+|[0-9]+[kmg]?)(?:@(?:0x[0-9a-f]+|[0-9]+[kmg]?))?\(([A-Za-z0-9_.-]{1,40})\)(?:ro|lk)*$/i;

function bytes(angabe) {
  if (/^0x/i.test(angabe)) return parseInt(angabe, 16);
  const m = /^([0-9]+)([kmg]?)$/i.exec(angabe);
  return Number(m[1]) * EINHEIT[m[2].toLowerCase()];
}

export default {
  id: 'partitionsliste',
  name: 'Partitionsliste in Startparametern',
  quelle: 'https://docs.kernel.org/block/cmdline-partition.html',
  magie: [Buffer.from('mtdparts='), Buffer.from('blkdevparts=')],
  pruefe(r, ab) {
    let roh = null;
    for (let laenge = 1024; laenge >= 32 && !roh; laenge /= 2) roh = r.lies(ab, laenge);
    if (!roh) return null;
    const text = /^(mtdparts|blkdevparts)=([A-Za-z0-9_.,:;@()-]+)/.exec(roh.toString('latin1'));
    if (!text) return null;
    const [traeger, liste] = text[2].split(';')[0].split(/:(.*)/s);
    if (!traeger || !liste) return null;

    const partitionen = [];
    for (const teil of liste.split(',')) {
      const m = TEIL.exec(teil);
      if (!m) return null;
      partitionen.push({ name: m[2], bytes: m[1] === '-' ? null : bytes(m[1]) });
    }
    const fest = partitionen.reduce((s, p) => s + (p.bytes ?? 0), 0);
    const namen = partitionen.map((p) => p.name).join(', ').slice(0, 240);
    const art = text[1] === 'mtdparts' ? 'Roh-Flash' : 'Blockspeicher';
    const aussagen = [
      { bereich: 'flash', text: `${art} ${traeger}: ${partitionen.length} Partitionen, mindestens ${(fest / 1048576).toFixed(1)} MiB: ${namen}` },
    ];
    if (partitionen.some((p) => /recovery|rescue/i.test(p.name))) {
      aussagen.push({ bereich: 'wiederherstellung', text: 'Eine Partition heißt nach einer Recovery. Ihre Wirkung ist nicht belegt', guete: 'hinweis' });
    }
    return { guete: 'struktur', gruppe: text[0], felder: { traeger, partitionen, summe: fest }, aussagen };
  },
};
