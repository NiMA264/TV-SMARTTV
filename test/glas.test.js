// B3 (0.8.0): adaptives Glasdesign. Stufe nach Funktionsprüfung, Rückfall nach Messung Taste bis Bild,
// Grundstufe unverändert, Glasregeln nur mit Stufenklasse, Kontrast mindestens 4,5:1.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { WURZEL } from '../src/kern/katalog.js';
import { erzeugeSpeicher, ladeSeite } from './dom-nachbau.js';

const css = (datei) => readFileSync(join(WURZEL, 'runtime', datei), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Steuerbare Uhr und Frames: Jeder Frame kommt erst, wenn der Test ihn auslöst.
function umgebung({ blur = true, transform = true, css: mitCss = true } = {}) {
  const u = { zeit: 0, frames: [] };
  u.performance = { now: () => u.zeit };
  u.timer = [];
  u.requestAnimationFrame = (f) => { u.frames.push(f); return u.frames.length; };
  u.setTimeout = (f) => { u.timer.push(f); return u.timer.length; };
  if (mitCss) {
    u.CSS = { supports: (p) => (/backdrop-filter/.test(p) ? blur : /transform/.test(p) ? transform : true) };
  }
  // Ein Frame nach ms, danach die Zeitgeber (setTimeout 0) dieses Frames.
  u.frame = (ms) => { u.zeit += ms; u.frames.splice(0).forEach((x) => x(u.zeit)); u.timer.splice(0).forEach((x) => x()); };
  return u;
}

const TASTEN = { links: [37], rechts: [39], hoch: [38], runter: [40], ok: [13], zurueck: [461] };
function seite(u, opt = {}) {
  const s = ladeSeite({ plattform: 'webos', tasten: TASTEN, umgebung: u, ...opt });
  s.klasse = () => s.document.body.className;
  // Eine Taste, danach ein Frame nach ms: Taste bis Bild = ms.
  s.taste = (code, ms) => {
    s.document.onkeydown({ keyCode: code, repeat: false, preventDefault() {} });
    s.document.onkeyup({ keyCode: code });
    if (u.frame) u.frame(ms);
  };
  return s;
}

test('ohne requestAnimationFrame bleibt es flach (nicht messbar)', () => {
  const s = seite({});
  assert.doesNotMatch(s.klasse(), /glas|raum/);
  assert.equal(s.g.TVS_OBERFLAECHE.stufe().stufe, 0);
});

test('Funktionsprüfung: volle Engine Stufe 3, ohne backdrop-filter Stufe 1, ohne CSS.supports Stufe 1', () => {
  assert.match(seite(umgebung()).klasse(), /^seite-start glas1 glas2 raum$/);
  assert.match(seite(umgebung({ blur: false })).klasse(), /^seite-start glas1$/);
  assert.match(seite(umgebung({ css: false })).klasse(), /^seite-start glas1$/);
});

test('langsame Bilder: Rückfall Stufe für Stufe bis flach, gemerkt je Engine', () => {
  const u = umgebung();
  const speicher = erzeugeSpeicher();
  const s = seite(u, { speicher });
  for (let i = 0; i < 20; i += 1) s.taste(i % 2 ? 37 : 39, 120);
  assert.equal(s.g.TVS_OBERFLAECHE.stufe().stufe, 2);
  assert.match(s.klasse(), /glas2$/);
  assert.equal(speicher.getItem('tvs.stufe'), '2|Nachbau/1');
  for (let i = 0; i < 40; i += 1) s.taste(i % 2 ? 37 : 39, 120);
  assert.equal(s.g.TVS_OBERFLAECHE.stufe().stufe, 0);
  assert.doesNotMatch(s.klasse(), /glas|raum/);
  for (let i = 0; i < 40; i += 1) s.taste(39, 120);
  assert.equal(s.g.TVS_OBERFLAECHE.stufe().stufe, 0, 'flach ist die Untergrenze');
});

test('schnelle Bilder: Stufe bleibt; ein einzelner Ausreißer löst keinen Rückfall aus', () => {
  const u = umgebung();
  const s = seite(u);
  for (let i = 0; i < 40; i += 1) s.taste(i % 2 ? 37 : 39, i === 7 ? 200 : 8);
  assert.equal(s.g.TVS_OBERFLAECHE.stufe().stufe, 3);
});

test('gemerkte Stufe gilt nur für dieselbe Engine; feste Stufe ohne Messung', () => {
  const speicher = erzeugeSpeicher();
  speicher.setItem('tvs.stufe', '1|Nachbau/1');
  assert.equal(seite(umgebung(), { speicher }).g.TVS_OBERFLAECHE.stufe().stufe, 1);
  assert.equal(seite(umgebung(), { speicher, ua: 'Andere/2' }).g.TVS_OBERFLAECHE.stufe().stufe, 3);
  const fest = erzeugeSpeicher();
  fest.setItem('tvs.stufe_fest', '2');
  const u = umgebung();
  const s = seite(u, { speicher: fest });
  for (let i = 0; i < 40; i += 1) s.taste(39, 150);
  assert.deepEqual({ ...s.g.TVS_OBERFLAECHE.stufe() }, { stufe: 2, hoechste: 3, fest: true, proben: 0, rueckfallP95: null });
});

test('Seitenwechsel behält die Stufenklasse', () => {
  const s = seite(umgebung());
  s.taste(39, 5); s.taste(13, 5);
  assert.equal(s.klasse(), 'seite-medien glas1 glas2 raum');
});

test('Grundstufe stil.css unverändert ohne Effekte; jede Glasregel hängt an einer Stufenklasse', () => {
  assert.doesNotMatch(css('stil.css'), /display:\s*(flex|grid)|var\(|box-shadow|animation|transition|filter:/);
  const regeln = css('glas.css').match(/[^{}]+\{/g).map((r) => r.replace('{', '').trim());
  assert.ok(regeln.length >= 8);
  for (const regel of regeln) {
    for (const sel of regel.split(',')) assert.match(sel.trim(), /^body\.(glas1|glas2|raum)\b/, sel);
  }
  // Keine Größen oder Abstände: Layout und sicherer Bildbereich bleiben in jeder Stufe gleich.
  assert.doesNotMatch(css('glas.css'), /(^|[;{\s])(width|height|margin|padding|font-size|top|left|right|bottom)\s*:/);
});

// Relative Leuchtdichte und Kontrast nach WCAG 2.x.
const lum = ([r, g, b]) => [r, g, b].map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
  .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const kontrast = (a, b) => { const [h, d] = [lum(a), lum(b)].sort((x, y) => y - x); return (h + 0.05) / (d + 0.05); };
const ueber = (unten, [r, g, b, a]) => unten.map((c, i) => c * (1 - a) + [r, g, b][i] * a);

test('Kontrast auf Glas mindestens 4,5:1 auch über dem hellsten Lichtfleck', () => {
  const g = css('glas.css');
  for (const wert of ['rgba(64, 140, 255, .16)', 'rgba(240, 184, 75, .16)', 'rgba(255, 255, 255, .06)', 'rgba(255, 255, 255, .10) 0']) {
    assert.ok(g.includes(wert), `glas.css enthält ${wert}`);
  }
  const hintergruende = [
    ueber([0x0b, 0x1f, 0x33], [64, 140, 255, 0.16]), // blauer Fleck über dem hellsten Verlaufston
    ueber([0x14, 0x0d, 0x26], [240, 184, 75, 0.16]), // goldener Fleck
  ];
  for (const h of hintergruende) {
    const kachel = ueber(ueber(h, [255, 255, 255, 0.06]), [255, 255, 255, 0.10]); // Fläche + oberer Verlauf
    assert.ok(kontrast([0xf2, 0xf5, 0xf7], kachel) >= 4.5, `Name ${kontrast([0xf2, 0xf5, 0xf7], kachel)}`);
    assert.ok(kontrast([0xb9, 0xc7, 0xd4], kachel) >= 4.5, `Detail ${kontrast([0xb9, 0xc7, 0xd4], kachel)}`);
  }
  assert.ok(kontrast([0x07, 0x11, 0x1c], [0xff, 0xd2, 0x7a]) >= 4.5, 'Fokus oben');
  assert.ok(kontrast([0x07, 0x11, 0x1c], [0xf0, 0xb8, 0x4b]) >= 4.5, 'Fokus unten');
});

test('dichte Tastenfolge ohne Frame dazwischen: nur eine Messung zugleich, kein Stau-Rückfall', () => {
  const u = umgebung();
  const s = seite(u);
  for (let runde = 0; runde < 30; runde += 1) {
    for (let i = 0; i < 10; i += 1) s.document.onkeydown({ keyCode: 39, repeat: false, preventDefault() {} });
    u.frame(8);
  }
  assert.deepEqual({ ...s.g.TVS_OBERFLAECHE.stufe() }, { stufe: 3, hoechste: 3, fest: false, proben: 20, rueckfallP95: null });
});

test('verdeckte Seite misst nicht', () => {
  const u = umgebung();
  const s = seite(u);
  s.document.hidden = true;
  for (let i = 0; i < 40; i += 1) s.taste(39, 500);
  assert.equal(s.g.TVS_OBERFLAECHE.stufe().stufe, 3);
  assert.equal(s.g.TVS_OBERFLAECHE.stufe().proben, 0);
});