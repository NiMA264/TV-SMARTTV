// Mit simuliertem Installer und Wegwerfschlüsseln. Es wird nichts installiert.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import { installiere } from '../src/installation/engine.js';
import { ladeKatalog } from '../src/kern/katalog.js';
import { exakt, fertig } from './hilfen.js';

function aufbau({ manifest: abweichung = {}, installer: ersatz = {} } = {}) {
  const katalog = fertig();
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const paket = Buffer.from('testpaket');
  const manifest = Buffer.from(JSON.stringify({
    geraet: 'test', board: 'TP.TEST123', firmware: '1.10', plattform: 'testos', methode: 'sideload', transport: 'lan',
    sha256: createHash('sha256').update(paket).digest('hex'),
    ...abweichung,
  }));
  const aufrufe = [];
  const merke = (name, wert) => async () => { aufrufe.push(name); return wert; };
  const installer = {
    identifiziere: merke('identifiziere', exakt()),
    sichere: merke('sichere', { verifiziert: true }),
    installiere: merke('installiere'),
    pruefe: merke('pruefe', true),
    stelleWiederHer: merke('stelleWiederHer'),
    pruefeWiederherstellung: merke('pruefeWiederherstellung', true),
    ...ersatz,
  };
  const args = {
    katalog, beobachtung: exakt(), paket, manifest,
    auswahl: { plattform: 'testos', methode: 'sideload', transport: 'lan' },
    signatur: sign(null, manifest, privateKey),
    schluessel: [publicKey.export({ type: 'spki', format: 'pem' })],
    bestaetige: async (text) => text,
  };
  return { args, aufrufe, starte: () => installiere(args, { lade: async () => installer }) };
}

test('vollständig belegter simulierter Ablauf', async () => {
  const a = aufbau();
  assert.equal((await a.starte()).status, 'INSTALLIERT');
  assert.deepEqual(a.aufrufe, ['identifiziere', 'sichere', 'identifiziere', 'installiere', 'pruefe']);
});

test('ausgelieferte Adapter können nichts installieren', async () => {
  const katalog = ladeKatalog();
  for (const adapter of katalog.adapter.values()) {
    for (const m of adapter.methoden) {
      for (const transport of m.transporte) {
        const r = await installiere({
          katalog,
          beobachtung: { marke: 'ORION', modell: 'CLB32B700', plattform: adapter.id },
          auswahl: { plattform: adapter.id, methode: m.id, transport },
        }, { lade: () => assert.fail('darf nie geladen werden') });
        assert.equal(r.status, 'GESPERRT');
      }
    }
  }
});

const OHNE_SCHREIBEN = {
  'ohne Schlüssel': (a) => { a.schluessel = []; },
  'fremder Schlüssel': (a) => { a.schluessel = [generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' })]; },
  'Signatur verändert': (a) => { a.signatur[0] ^= 1; },
  'Paket verändert': (a) => { a.paket[0] ^= 1; },
  'Paket fehlt': (a) => { delete a.paket; },
  'keine Zustimmung': (a) => { delete a.bestaetige; },
  'unklare Zustimmung': (a) => { a.bestaetige = async () => 'ja'; },
  'andere Firmware': (a) => { a.beobachtung.firmware = '1.11'; },
  'anderer Transport': (a) => { a.auswahl.transport = 'usb'; },
  'bereits abgebrochen': (a) => { a.signal = AbortSignal.abort(); },
};
for (const [name, aendere] of Object.entries(OHNE_SCHREIBEN)) {
  test(`schreibt nicht: ${name}`, async () => {
    const a = aufbau();
    aendere(a.args);
    assert.notEqual((await a.starte()).status, 'INSTALLIERT');
    assert.ok(!a.aufrufe.includes('installiere'));
    assert.ok(!a.aufrufe.includes('sichere'));
  });
}

for (const key of ['geraet', 'board', 'firmware', 'plattform', 'methode', 'transport', 'sha256']) {
  test(`signiertes Manifest für falsches Ziel: ${key}`, async () => {
    const a = aufbau({ manifest: { [key]: 'anders' } });
    assert.equal((await a.starte()).status, 'GESPERRT');
    assert.deepEqual(a.aufrufe, []);
  });
}

test('angeschlossenes Gerät ist ein anderes', async () => {
  const a = aufbau({ installer: { identifiziere: async () => ({ ...exakt(), board: 'TP.ANDERS9' }) } });
  assert.equal((await a.starte()).status, 'GESPERRT');
  assert.deepEqual(a.aufrufe, []);
});

test('Gerät wird nach der Zustimmung getauscht', async () => {
  let n = 0;
  const a = aufbau({ installer: { identifiziere: async () => (n++ ? { ...exakt(), firmware: '2.0' } : exakt()) } });
  assert.equal((await a.starte()).status, 'GESPERRT');
  assert.ok(!a.aufrufe.includes('installiere'));
});

test('ohne verifizierte Sicherung kein Schreiben', async () => {
  const a = aufbau({ installer: { sichere: async () => ({}) } });
  assert.equal((await a.starte()).status, 'GESPERRT');
  assert.ok(!a.aufrufe.includes('installiere'));
});

const SCHREIBFEHLER = {
  Ausnahme: { installiere: async () => { throw new Error('Strom weg'); } },
  'Ausnahme ohne Objekt': { installiere: () => Promise.reject() },
  'Nachprüfung falsch': { pruefe: async () => false },
  'Nachprüfung wirft': { pruefe: async () => { throw new Error('keine Antwort'); } },
};
for (const [name, installer] of Object.entries(SCHREIBFEHLER)) {
  test(`stellt wieder her: ${name}`, async () => {
    const a = aufbau({ installer });
    assert.equal((await a.starte()).status, 'WIEDERHERGESTELLT');
    assert.ok(a.aufrufe.includes('stelleWiederHer'));
  });
}

test('Abbruch während des Schreibens stellt wieder her', async () => {
  const c = new AbortController();
  const a = aufbau({ installer: { installiere: async () => c.abort() } });
  a.args.signal = c.signal;
  assert.equal((await a.starte()).status, 'WIEDERHERGESTELLT');
});

test('gescheiterte Wiederherstellung wird ehrlich gemeldet', async () => {
  const a = aufbau({ installer: { pruefe: async () => false, pruefeWiederherstellung: async () => false } });
  assert.equal((await a.starte()).status, 'WIEDERHERSTELLUNG FEHLGESCHLAGEN');
});

test('Paketaustausch nach der Prüfung bleibt wirkungslos', async () => {
  let geschrieben;
  const a = aufbau({ installer: { installiere: async (ctx) => { geschrieben = ctx.paket.toString(); } } });
  a.args.bestaetige = async (text) => { a.args.paket.fill(0); return text; };
  await a.starte();
  assert.equal(geschrieben, 'testpaket');
});
