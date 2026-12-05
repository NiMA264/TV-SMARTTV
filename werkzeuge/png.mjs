// Minimaler PNG-Leser für Bildschirmfotos (8 Bit, RGB oder RGBA, ohne Zeilensprung).
import { inflateSync } from 'node:zlib';

export function lesePng(daten) {
  if (daten.readUInt32BE(0) !== 0x89504e47) throw new Error('kein PNG');
  let pos = 8, breite = 0, hoehe = 0, art = 0, tiefe = 0;
  const idat = [];
  while (pos < daten.length) {
    const n = daten.readUInt32BE(pos), typ = daten.toString('latin1', pos + 4, pos + 8);
    const inhalt = daten.subarray(pos + 8, pos + 8 + n);
    if (typ === 'IHDR') {
      breite = inhalt.readUInt32BE(0); hoehe = inhalt.readUInt32BE(4); tiefe = inhalt[8]; art = inhalt[9];
      if (inhalt[12] !== 0) throw new Error('Zeilensprung nicht unterstützt');
    } else if (typ === 'IDAT') idat.push(inhalt);
    else if (typ === 'IEND') break;
    pos += 12 + n;
  }
  const bpp = art === 2 ? 3 : art === 6 ? 4 : 0;
  if (tiefe !== 8 || !bpp) throw new Error(`PNG-Art ${art}/${tiefe} nicht unterstützt`);
  const roh = inflateSync(Buffer.concat(idat));
  const zeile = breite * bpp, pixel = Buffer.alloc(breite * hoehe * 3);
  let vorher = Buffer.alloc(zeile);
  for (let y = 0; y < hoehe; y++) {
    const filter = roh[y * (zeile + 1)];
    const z = Buffer.from(roh.subarray(y * (zeile + 1) + 1, (y + 1) * (zeile + 1)));
    for (let i = 0; i < zeile; i++) {
      const a = i >= bpp ? z[i - bpp] : 0, b = vorher[i], c = i >= bpp ? vorher[i - bpp] : 0;
      let p;
      switch (filter) {
        case 0: p = 0; break;
        case 1: p = a; break;
        case 2: p = b; break;
        case 3: p = (a + b) >> 1; break;
        case 4: { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; break; }
        default: throw new Error(`Filter ${filter}`);
      }
      z[i] = (z[i] + p) & 0xff;
    }
    for (let x = 0; x < breite; x++) z.copy(pixel, (y * breite + x) * 3, x * bpp, x * bpp + 3);
    vorher = z;
  }
  return { breite, hoehe, pixel };
}

// Anteil der Pixel, die nicht der Hintergrundfarbe entsprechen, und Zahl verschiedener Farben (gerundet).
export function bildinhalt(bild, hintergrund = [0x10, 0x18, 0x20], bereich) {
  const { breite, pixel } = bild;
  const [x0, y0, x1, y1] = bereich ?? [0, 0, breite, bild.hoehe];
  let anders = 0, gesamt = 0;
  const farben = new Set();
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * breite + x) * 3;
      const r = pixel[i], g = pixel[i + 1], b = pixel[i + 2];
      gesamt++;
      if (Math.abs(r - hintergrund[0]) + Math.abs(g - hintergrund[1]) + Math.abs(b - hintergrund[2]) > 12) anders++;
      farben.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
    }
  }
  return { anteil: anders / gesamt, farben: farben.size };
}

// Anteil der Pixel, die sich zwischen zwei gleich großen Bildern im Bereich unterscheiden.
export function unterschied(a, b, bereich) {
  if (a.breite !== b.breite || a.hoehe !== b.hoehe) return 1;
  const [x0, y0, x1, y1] = bereich ?? [0, 0, a.breite, a.hoehe];
  let anders = 0, gesamt = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * a.breite + x) * 3;
      gesamt++;
      if (Math.abs(a.pixel[i] - b.pixel[i]) + Math.abs(a.pixel[i + 1] - b.pixel[i + 1]) + Math.abs(a.pixel[i + 2] - b.pixel[i + 2]) > 24) anders++;
    }
  }
  return anders / gesamt;
}
