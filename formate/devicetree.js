// Liest nur die Eigenschaften model und compatible der Wurzel sowie Speicherknoten.
export default {
  id: 'devicetree',
  name: 'Devicetree',
  quelle: 'https://devicetree-specification.readthedocs.io/en/stable/flattened-format.html',
  magie: [Buffer.from('d00dfeed', 'hex')],
  pruefe(r, ab) {
    const h = r.lies(ab, 40);
    if (!h) return null;
    const [gesamt, strukturAb, texteAb] = [4, 8, 12].map((o) => h.readUInt32BE(o));
    const texteLaenge = h.readUInt32BE(32);
    const strukturLaenge = h.readUInt32BE(36);
    if (h.readUInt32BE(20) !== 17 || h.readUInt32BE(24) !== 16 || gesamt > 4 * 1048576) return null;
    if (strukturAb + strukturLaenge > gesamt || texteAb + texteLaenge > gesamt) return null;
    const b = r.lies(ab, gesamt);
    if (!b) return null;

    const ende = strukturAb + strukturLaenge;
    const felder = {};
    const zellen = { adresse: 2, groesse: 1 };
    let speicher = 0n;
    let tiefe = 0;
    let knoten = '';
    let p = strukturAb;
    while (p + 4 <= ende) {
      const marke = b.readUInt32BE(p);
      p += 4;
      if (marke === 1) {
        const null0 = b.indexOf(0, p);
        if (null0 < 0 || null0 >= ende) return null;
        knoten = b.toString('latin1', p, null0);
        tiefe += 1;
        p = (null0 + 4) & ~3;
      } else if (marke === 2) {
        tiefe -= 1;
        knoten = '';
      } else if (marke === 3) {
        if (p + 8 > ende) return null;
        const laenge = b.readUInt32BE(p);
        const nameAb = texteAb + b.readUInt32BE(p + 4);
        if (p + 8 + laenge > ende || nameAb >= texteAb + texteLaenge) return null;
        const name = b.toString('latin1', nameAb, b.indexOf(0, nameAb));
        const wert = b.subarray(p + 8, p + 8 + laenge);
        if (tiefe === 1) {
          if (name === 'model') felder.modell = wert.toString('latin1').split('\0')[0];
          if (name === 'compatible') felder.kompatibel = wert.toString('latin1').split('\0').filter(Boolean).join(', ');
          if (name === '#address-cells' && laenge === 4) zellen.adresse = wert.readUInt32BE(0);
          if (name === '#size-cells' && laenge === 4) zellen.groesse = wert.readUInt32BE(0);
        } else if (tiefe === 2 && name === 'reg' && /^memory(@|$)/.test(knoten) && [1, 2].includes(zellen.groesse) && zellen.adresse <= 2) {
          const schritt = (zellen.adresse + zellen.groesse) * 4;
          for (let i = 0; i + schritt <= laenge; i += schritt) {
            const q = i + zellen.adresse * 4;
            speicher += zellen.groesse === 2 ? wert.readBigUInt64BE(q) : BigInt(wert.readUInt32BE(q));
          }
        }
        p += 8 + ((laenge + 3) & ~3);
      } else if (marke === 9) {
        break;
      } else if (marke !== 4) {
        return null;
      }
    }

    const aussagen = [];
    if (felder.modell) aussagen.push({ bereich: 'soc', text: `Devicetree-Modell "${felder.modell}"` });
    if (felder.kompatibel) aussagen.push({ bereich: 'soc', text: `Devicetree compatible: ${felder.kompatibel}` });
    if (speicher) {
      felder.ram = Number(speicher);
      aussagen.push({ bereich: 'ram', text: `Devicetree beschreibt ${Number(speicher / 1048576n)} MiB. Der Bootloader kann das überschreiben` });
    }
    return { guete: 'struktur', felder, merkmale: ['linux'], aussagen };
  },
};
