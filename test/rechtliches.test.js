// Impressum und Datenschutz: eine Quelle (data/rechtliches.json), überall gleich angezeigt.
// Das öffentliche Repository enthält bewusst keine Adress-/Personendaten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WURZEL } from '../src/kern/katalog.js';
import vm from 'node:vm';
import { rechtstext } from '../src/kern/rechtliches.js';

const lies = (pfad) => readFileSync(join(WURZEL, pfad), 'utf8');
const r = JSON.parse(lies('data/rechtliches.json'));

test('Anbieterzeile nennt den Anbieter und enthält keine Kontakt-/Adressfelder', () => {
  assert.ok(r.zeile.includes(r.anbieter), 'zeile nennt den Anbieter');
  for (const feld of ['strasse', 'ort', 'vertreten_durch', 'email']) {
    assert.ok(!(feld in r), `data/rechtliches.json darf kein Feld "${feld}" enthalten`);
  }
});

test('README, Volltext, Assistent und Systemoberfläche nennen denselben Anbieter', () => {
  for (const pfad of ['README.md', 'assistent/index.html', 'os/oberflaeche/app/texte.c']) {
    assert.ok(lies(pfad).includes(r.zeile), `${pfad} weicht ab`);
  }
  const voll = lies(r.volltext);
  assert.ok(voll.includes(r.anbieter), r.anbieter);
  for (const pfad of ['README.md', 'assistent/index.html', 'os/oberflaeche/app/texte.c']) {
    assert.ok(lies(pfad).includes(r.datenschutz), `${pfad}: Datenschutzhinweis weicht ab`);
  }
});

test('TV-Runtime zeigt Impressum und Datenschutz in den Einstellungen, in jeder Sprache', async () => {
  const { mitTexten } = await import('../werkzeuge/texte.mjs');
  assert.equal(lies('runtime/kern.js'), mitTexten(), 'npm run texte ausführen');
  const kern = vm.runInNewContext(`${lies('runtime/kern.js')};TVS_KERN`);
  for (const sprache of kern.sprachen) {
    const app = kern.erstelle({}, sprache, false);
    for (const t of ['rechts', 'runter', 'ok']) app.druecke(t);
    assert.equal(app.zustand.seite, 'einstellungen');
    const ids = Array.from(app.zustand.eintraege, (e) => e.id);
    assert.deepEqual(ids, ['sprache', 'schrift', 'systemart', 'impressum', 'datenschutz']);
    const imp = app.zustand.eintraege[3];
    assert.equal(imp.detail, r.zeile);
    assert.ok(app.zustand.eintraege[4].detail.length > 20);
    app.fokussiere(3);
    app.druecke('ok');
    assert.equal(app.zustand.seite, 'einstellungen', 'Impressum ist nur Auskunft');
  }
});

test('Android-Kern listet dieselben Einträge', () => {
  const java = lies('apps/androidtv/java/tvsmarttv/app/Kern.java');
  assert.match(java, /new Eintrag\("impressum", text\("impressum"\), text\("impressum_info"\)\)/);
  assert.match(java, /new Eintrag\("datenschutz", text\("datenschutz"\), text\("datenschutz_info"\)\)/);
});

test('CLI-Befehl impressum', () => {
  const t = rechtstext();
  for (const teil of [r.anbieter, r.datenschutz]) assert.ok(t.includes(teil));
});

test('Impressum-Quelle enthält keine Adress-/Personendaten', () => {
  // Wächter ohne literale PII: generische Muster für Anschrift, PLZ, Rechtsform und
  // das Impressum-Konstrukt "vertreten durch". Geprüft an der einzigen Quelle und am
  // erzeugten CLI-Text; alle anderen Dateien übernehmen r.zeile/r.datenschutz daraus.
  const adressartig = [/\bvertreten durch\b/i, /str\.?\s*\d/i, /\b\d{5}\b/, /\bGbR\b/];
  const proben = [r.zeile, r.datenschutz, r.hinweis ?? '', rechtstext()];
  for (const probe of proben) {
    for (const muster of adressartig) {
      assert.ok(!muster.test(probe), `Angabe passt auf Adressmuster ${muster}: "${probe}"`);
    }
  }
});
