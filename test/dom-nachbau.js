// Kleinster DOM-Nachbau, mit dem der echte Seitencode (kern.js, ansicht.js, web-medien.js) in node:vm
// läuft. Nachgebaut ist nur, was diese Dateien benutzen; alles andere fehlt absichtlich, damit ein
// neuer DOM-Zugriff im Test auffällt statt still zu funktionieren.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { WURZEL } from '../src/kern/katalog.js';

class Knoten {
  constructor(doc, tag) {
    this.ownerDocument = doc;
    this.nodeType = tag ? 1 : 3;
    this.tagName = tag ? tag.toUpperCase() : undefined;
    this.childNodes = [];
    this.parentNode = null;
    this.attribute = {};
    this.className = '';
    this.id = '';
    this.value = '';
    this.data = '';
  }

  get firstChild() { return this.childNodes[0] ?? null; }
  get nextSibling() {
    if (!this.parentNode) return null;
    const s = this.parentNode.childNodes;
    return s[s.indexOf(this) + 1] ?? null;
  }
  get textContent() { return this.nodeType === 3 ? this.data : this.childNodes.map((k) => k.textContent).join(''); }
  set innerHTML(html) { this.childNodes = []; this.html = html; }

  appendChild(k) {
    if (k.parentNode) k.parentNode.removeChild(k);
    this.childNodes.push(k);
    k.parentNode = this;
    return k;
  }
  removeChild(k) {
    const i = this.childNodes.indexOf(k);
    if (i < 0) throw new Error('removeChild: kein Kind');
    this.childNodes.splice(i, 1);
    k.parentNode = null;
    return k;
  }
  setAttribute(n, v) { this.attribute[n] = String(v); }
  getAttribute(n) { return this.attribute[n] ?? null; }
  removeAttribute(n) { delete this.attribute[n]; }
  focus() {
    this.ownerDocument.activeElement = this;
    if (this.ownerDocument.beiFokus) this.ownerDocument.beiFokus(this);
  }
  blur() { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = this.ownerDocument.body; }
}

function finde(k, id) {
  if (k.id === id) return k;
  for (const c of k.childNodes) {
    const f = finde(c, id);
    if (f) return f;
  }
  return null;
}

export function erzeugeDokument() {
  const doc = {
    hidden: false,
    createElement: (tag) => new Knoten(doc, tag),
    createTextNode: (text) => Object.assign(new Knoten(doc, null), { data: text }),
    getElementById: (id) => finde(doc.documentElement, id),
    addEventListener() {},
  };
  doc.documentElement = new Knoten(doc, 'html');
  doc.body = doc.documentElement.appendChild(new Knoten(doc, 'body'));
  doc.activeElement = doc.body;
  for (const id of ['netz', 'uhr', 'titel', 'info', 'liste', 'meldung', 'blatt', 'ebene']) {
    doc.body.appendChild(Object.assign(new Knoten(doc, 'div'), { id }));
  }
  return doc;
}

export function erzeugeSpeicher({ werfen = false } = {}) {
  const m = new Map();
  return {
    werfen,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem(k, v) {
      if (this.werfen) throw new Error('QuotaExceededError');
      m.set(k, String(v));
    },
    removeItem: (k) => m.delete(k),
    eintraege: () => Object.fromEntries(m),
  };
}

const quelle = (f) => readFileSync(join(WURZEL, f), 'utf8');

// Lädt die Seite wie baueSeite: Version, web-medien, Plattformskript, Tasten, kern, ansicht.
// umgebung: zusätzliche Fenstereigenschaften, z. B. requestAnimationFrame, CSS, performance.
export function ladeSeite({ plattform = 'tizen', sprache = 'de', speicher = erzeugeSpeicher(), tasten = {}, umgebung = {}, ua = 'Nachbau/1' } = {}) {
  const document = erzeugeDokument();
  const g = { document, navigator: { language: sprache, userAgent: ua }, localStorage: speicher, setInterval() {}, clearInterval() {}, ...umgebung };
  g.window = g;
  vm.createContext(g);
  for (const code of [
    'window.TVS_VERSION = "test";',
    quelle('runtime/web-medien.js'),
    quelle(`plattformen/${plattform}/runtime.js`),
    `window.TVS_TASTEN = ${JSON.stringify(tasten)};`,
    quelle('runtime/kern.js'),
    quelle('runtime/ansicht.js'),
  ]) vm.runInContext(code, g);
  const el = (id) => document.getElementById(id);
  const ereignis = (keyCode) => ({ keyCode, repeat: false, preventDefault() {} });
  return {
    g, document, speicher, el,
    druecke: (...tasten) => { for (const t of tasten) g.TVS_DRUECKE(t); },
    // Echte Tastenereignisse wie von der Fernbedienung: erst keydown, dann keyup.
    runter: (code) => document.onkeydown(ereignis(code)),
    hoch: (code) => document.onkeyup(ereignis(code)),
    text: (id) => (el(id) ? el(id).textContent : null),
    kacheln: () => el('liste').childNodes.flatMap((r) => r.childNodes).map((k) => k.childNodes[1].textContent),
    dialogOffen: () => el('ebene').className.indexOf('offen') >= 0,
  };
}
