// Minimale mDNS-Dienstsuche (nur PTR). Kaputte Pakete ergeben null, nie einen Absturz.
export function anfrage(dienst) {
  const teile = dienst.replace(/\.$/, '').split('.').map((s) => Buffer.from(s));
  if (teile.some((t) => !t.length || t.length > 63)) throw new Error('Ungültiger Dienstname');
  const kopf = Buffer.alloc(12);
  kopf.writeUInt16BE(1, 4);
  return Buffer.concat([
    kopf,
    ...teile.flatMap((t) => [Buffer.from([t.length]), t]),
    Buffer.from([0, 0, 12, 0, 1]),
  ]);
}

function liesName(p, start) {
  const teile = [];
  let i = start;
  let ende = -1;
  for (let schritte = 0; schritte < 64; schritte += 1) {
    if (i >= p.length) return null;
    const n = p[i];
    if (n === 0) return { name: teile.join('.'), ende: ende < 0 ? i + 1 : ende };
    if ((n & 0xc0) === 0xc0) {
      if (i + 1 >= p.length) return null;
      if (ende < 0) ende = i + 2;
      i = ((n & 0x3f) << 8) | p[i + 1];
    } else {
      if (n > 63 || i + 1 + n > p.length) return null;
      teile.push(p.toString('utf8', i + 1, i + 1 + n));
      i += 1 + n;
    }
  }
  return null;
}

// Liefert nur Diensttypen. Instanznamen enthalten oft Personennamen.
export function parseAntwort(p) {
  if (p.length < 12 || !(p[2] & 0x80)) return null;
  const fragen = p.readUInt16BE(4);
  const saetze = p.readUInt16BE(6) + p.readUInt16BE(8) + p.readUInt16BE(10);
  if (fragen > 64 || saetze > 256) return null;

  let i = 12;
  for (let k = 0; k < fragen; k += 1) {
    const n = liesName(p, i);
    if (!n || n.ende + 4 > p.length) return null;
    i = n.ende + 4;
  }
  const dienste = new Set();
  for (let k = 0; k < saetze; k += 1) {
    const n = liesName(p, i);
    if (!n || n.ende + 10 > p.length) return null;
    const ende = n.ende + 10 + p.readUInt16BE(n.ende + 8);
    if (ende > p.length) return null;
    if (p.readUInt16BE(n.ende) === 12) dienste.add(n.name);
    i = ende;
  }
  return [...dienste];
}
