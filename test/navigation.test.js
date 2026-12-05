// B2 (0.8.0): Fernbedienungsnavigation. Schnelle Einzeltasten gehen nie verloren; gehaltene Pfeile
// werden auf eine Wiederholung je 100 ms (Erzeugungszeit) begrenzt, damit nichts nachläuft.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { erzeugeSpeicher, ladeSeite } from './dom-nachbau.js';

const CODE = { links: 37, hoch: 38, rechts: 39, runter: 40, ok: 13, zurueck: 461 };
const TASTEN = Object.fromEntries(Object.entries(CODE).map(([k, v]) => [k, [v]]));
const FOLGE = ['rechts', 'rechts', 'runter', 'links', 'hoch', 'rechts', 'links', 'links', 'runter', 'rechts',
  'hoch', 'rechts', 'rechts', 'links', 'runter', 'hoch', 'links', 'rechts', 'runter', 'rechts'];

function seite(opt = {}) {
  const s = ladeSeite({ plattform: 'webos', tasten: TASTEN, ...opt });
  // onkeyup gibt es erst seit 0.8.0; fehlt er (Gegenprobe am alten Stand), geht das Ereignis ins Leere.
  s.ereignis = (art, code, timeStamp, extra = {}) => s.document[art]?.({ keyCode: code, repeat: false, timeStamp, preventDefault() {}, ...extra });
  s.fokus = () => s.document.getElementById('liste').childNodes.flatMap((r) => r.childNodes).findIndex((k) => k.className === 'kachel fokus');
  return s;
}

test('schnelle Tastenfolge: 20 Tasten in 1 s enden auf dem Ziel des Modells', () => {
  const s = seite();
  const modell = s.g.TVS_KERN.erstelle({}, 'de');
  FOLGE.forEach((t, i) => {
    s.ereignis('onkeydown', CODE[t], i * 50);
    s.ereignis('onkeyup', CODE[t], i * 50 + 20);
    modell.druecke(t);
  });
  assert.equal(FOLGE.length, 20);
  assert.ok(modell.zustand.fokus !== 0, 'Ziel ist nicht der Anfang');
  assert.equal(s.fokus(), modell.zustand.fokus);
  assert.equal(s.text('info'), s.g.TVS_KERN.texte.de[`${s.g.TVS_KERN.bereiche[modell.zustand.fokus]}_info`]);
});

test('schnelle Tastenfolge ohne keyup dazwischen (Engine mit e.repeat): nichts wird verschluckt', () => {
  const s = seite();
  const modell = s.g.TVS_KERN.erstelle({}, 'de');
  FOLGE.forEach((t, i) => { s.ereignis('onkeydown', CODE[t], i * 50); modell.druecke(t); });
  assert.equal(s.fokus(), modell.zustand.fokus);
});

function medienSeite(anzahl) {
  const speicher = erzeugeSpeicher();
  speicher.setItem('tvs.medien', Array.from({ length: anzahl }, (_, i) => `http://server/b${i}.png`).join('\n'));
  const s = seite({ speicher });
  s.ereignis('onkeydown', CODE.rechts, 0); s.ereignis('onkeyup', CODE.rechts, 10);
  s.ereignis('onkeydown', CODE.ok, 20); s.ereignis('onkeyup', CODE.ok, 30);
  assert.equal(s.text('titel'), s.g.TVS_KERN.texte.de.medien);
  return s;
}

// Absolute Position: Blatt "n / m" mit je 9 Kacheln plus markierte Kachel auf dem Blatt.
const position = (s) => {
  const m = /^(\d+) \//.exec(s.text('blatt'));
  return ((m ? Number(m[1]) : 1) - 1) * 9 + s.fokus();
};

test('gehaltener Pfeil 1 s bei 30 Wiederholungen/s: höchstens 11 Schritte, kein Nachlaufen', () => {
  const s = medienSeite(80);
  s.ereignis('onkeydown', CODE.rechts, 1000);
  for (let i = 1; i <= 30; i += 1) s.ereignis('onkeydown', CODE.rechts, 1000 + i * 33, { repeat: true });
  s.ereignis('onkeyup', CODE.rechts, 2000);
  const schritte = position(s);
  assert.ok(schritte >= 5 && schritte <= 11, `Schritte ${schritte}`);
});

test('Engine ohne e.repeat: keydown ohne keyup gilt als Wiederholung und wird ebenso begrenzt', () => {
  const s = medienSeite(80);
  for (let i = 0; i <= 30; i += 1) s.ereignis('onkeydown', CODE.rechts, 1000 + i * 33, { repeat: undefined });
  s.ereignis('onkeyup', CODE.rechts, 2000, { repeat: undefined });
  const schritte = position(s);
  assert.ok(schritte >= 5 && schritte <= 11, `Schritte ${schritte}`);
  s.ereignis('onkeydown', CODE.rechts, 2100, { repeat: undefined });
  assert.equal(position(s), schritte + 1, 'neuer Druck nach keyup zählt');
});

test('verlorenes keyup verschluckt keinen echten OK-Druck', () => {
  const s = seite();
  s.ereignis('onkeydown', CODE.rechts, 0); // kein keyup
  s.ereignis('onkeydown', CODE.ok, 50); // kein keyup
  assert.equal(s.text('titel'), s.g.TVS_KERN.texte.de.medien);
  s.ereignis('onkeydown', CODE.zurueck, 100);
  assert.equal(s.text('titel'), s.g.TVS_KERN.texte.de.start);
});

test('gehaltenes OK oder Zurück löst nur einmal aus', () => {
  const s = seite();
  s.ereignis('onkeydown', CODE.rechts, 0); s.ereignis('onkeyup', CODE.rechts, 10);
  s.ereignis('onkeydown', CODE.ok, 20);
  for (let i = 1; i <= 10; i += 1) s.ereignis('onkeydown', CODE.ok, 20 + i * 150, { repeat: true });
  assert.equal(s.text('titel'), s.g.TVS_KERN.texte.de.medien);
  assert.ok(!s.dialogOffen(), 'Wiederholtes OK öffnet nichts');
});
