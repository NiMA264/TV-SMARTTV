// Phase 3 ohne Geräte: simulierte Installer und ein simuliertes adb.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import { adbUmgebung, parseGeraete, verbindungsart } from '../plattformen/androidtv/adb.js';
import { architekturen, eintraege } from '../plattformen/androidtv/apk.js';
import { erstelleInstaller } from '../plattformen/androidtv/installation.js';
import { pruefeAppPaket } from '../src/installation/paket.js';
import { findeZiele, fuehrePlanAus, plane } from '../src/installation/testinstallation.js';
import { schreibeZip } from '../werkzeuge/zip.mjs';
import { fertig } from './hilfen.js';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 3072 });
const schluessel = [{ kanal: 'test', pem: publicKey.export({ type: 'spki', format: 'pem' }) }];

function paket(abweichung = {}, key = privateKey, daten = Buffer.from('apppaket')) {
  const manifest = Buffer.from(JSON.stringify({
    schema: 1, art: 'app', plattform: 'testos', app: 'test.app', version: 2, kanal: 'test',
    sha256: createHash('sha256').update(daten).digest('hex'), ...abweichung,
  }));
  return { daten, manifest, signatur: sign('sha256', manifest, key) };
}

function aufbau(ersatz = {}) {
  const aufrufe = [];
  const merke = (name, wert) => async () => { aufrufe.push(name); return wert; };
  const installer = {
    app: 'test.app',
    faehigkeiten: ['installieren', 'aktualisieren', 'entfernen'],
    grenzen: ['Testgrenze'],
    finde: async () => ({ ziele: [{ ziel: 'emu-1' }], warnungen: [] }),
    identifiziere: async () => ({ kennung: 'k1', testumgebung: true }),
    status: async () => ({ installiert: false }),
    kompatibel: async () => [],
    plane: async () => ({ schritte: ['x'], wiederherstellung: 'zurück' }),
    sichere: merke('sichere', { verifiziert: true }),
    installiere: merke('installiere'),
    entferne: merke('entferne'),
    pruefe: merke('pruefe', true),
    pruefeEntfernt: merke('pruefeEntfernt', true),
    stelleWiederHer: merke('stelleWiederHer'),
    pruefeWiederherstellung: merke('pruefeWiederherstellung', true),
    ...ersatz,
  };
  const katalog = fertig();
  const abh = { lade: async () => installer };
  const p = paket();
  const planung = (extra = {}) => plane({ katalog, plattform: 'testos', ziel: 'emu-1', paket: p, schluessel, ...extra }, abh);
  const start = (plan, extra = {}) =>
    fuehrePlanAus({ katalog, plan, paket: p, schluessel, bestaetige: async (t) => t, ...extra }, abh);
  return { installer, aufrufe, katalog, abh, planung, start, paket: p };
}

test('Schnittstelle: planen, bestätigen, ausführen, nachprüfen', async () => {
  const a = aufbau();
  const plan = await a.planung();
  assert.equal(plan.erlaubt, true);
  assert.deepEqual(plan.grenzen, ['Testgrenze']);
  assert.ok(plan.wiederherstellung);
  assert.deepEqual(a.aufrufe, [], 'Planen darf nichts verändern');
  assert.equal((await a.start(plan)).status, 'INSTALLIERT');
  assert.deepEqual(a.aufrufe, ['sichere', 'installiere', 'pruefe']);
});

test('Entfernen läuft durch denselben Ablauf', async () => {
  const a = aufbau({ status: async () => ({ installiert: true, version: 2 }) });
  const plan = await a.planung({ aktion: 'entfernen', paket: undefined });
  assert.equal((await a.start(plan, { paket: undefined })).status, 'ENTFERNT');
  assert.deepEqual(a.aufrufe, ['sichere', 'entferne', 'pruefeEntfernt']);
});

for (const wert of [false, undefined, 'true', 1]) {
  test(`reale Hardware ist gesperrt (testumgebung=${JSON.stringify(wert)})`, async () => {
    let weitere = 0;
    const a = aufbau({
      identifiziere: async () => ({ kennung: 'tv', testumgebung: wert }),
      kompatibel: async () => { weitere += 1; return []; },
    });
    const plan = await a.planung();
    assert.equal(plan.erlaubt, false);
    assert.equal(weitere, 0);
    assert.equal((await a.start({ ...plan, erlaubt: true, sperren: [] })).status, 'GESPERRT');
    assert.deepEqual(a.aufrufe, []);
  });
}

test('Gerät wechselt nach dem Plan', async () => {
  let kennung = 'k1';
  const a = aufbau({ identifiziere: async () => ({ kennung, testumgebung: true }) });
  const plan = await a.planung();
  kennung = 'k2';
  assert.equal((await a.start(plan)).status, 'GESPERRT');
  assert.deepEqual(a.aufrufe, []);
});

test('Emulator wird während der Bestätigung zu realer Hardware', async () => {
  let emu = true;
  const a = aufbau({ identifiziere: async () => ({ kennung: 'k1', testumgebung: emu }) });
  const plan = await a.planung();
  const r = await a.start(plan, { bestaetige: async (t) => { emu = false; return t; } });
  assert.equal(r.status, 'GESPERRT');
  assert.ok(!a.aufrufe.includes('installiere'));
});

test('ohne genaue Bestätigung kein Zugriff', async () => {
  for (const bestaetige of [undefined, async () => 'ja', async (t) => t.toLowerCase()]) {
    const a = aufbau();
    assert.equal((await a.start(await a.planung(), { bestaetige })).status, 'ABGEBROCHEN');
    assert.deepEqual(a.aufrufe, []);
  }
});

test('anderes Paket als im gezeigten Plan', async () => {
  const a = aufbau();
  const anderes = paket({}, privateKey, Buffer.from('anderer inhalt'));
  assert.equal((await a.start(await a.planung(), { paket: anderes })).status, 'GESPERRT');
  assert.deepEqual(a.aufrufe, []);
});

test('ohne Wiederherstellungsweg kein Plan', async () => {
  const a = aufbau({ plane: async () => ({ schritte: [], wiederherstellung: '' }) });
  assert.equal((await a.planung()).erlaubt, false);
});

test('fehlgeschlagene Installation stellt wieder her oder meldet es', async () => {
  const gut = aufbau({ pruefe: async () => false });
  assert.equal((await gut.start(await gut.planung())).status, 'WIEDERHERGESTELLT');
  const schlecht = aufbau({ pruefe: async () => false, stelleWiederHer: async () => { throw new Error('Downgrade verweigert'); } });
  const r = await schlecht.start(await schlecht.planung());
  assert.equal(r.status, 'WIEDERHERSTELLUNG FEHLGESCHLAGEN');
  assert.match(r.grund, /Downgrade verweigert/);
});

test('Aktualisieren ist eine eigene Fähigkeit', async () => {
  const a = aufbau({ status: async () => ({ installiert: true, version: 1 }) });
  const plan = await a.planung({ aktion: 'aktualisieren' });
  assert.equal(plan.erlaubt, true);
  assert.equal((await a.start(plan)).status, 'AKTUALISIERT');
});

const FALSCHE_LAGE = {
  'installieren über vorhandene App': ['installieren', { installiert: true, version: 1 }, /schon installiert/],
  'aktualisieren ohne App': ['aktualisieren', { installiert: false }, /nicht installiert/],
  'aktualisieren auf dieselbe Version': ['aktualisieren', { installiert: true, version: 2 }, /schon installiert/],
  'entfernen ohne App': ['entfernen', { installiert: false }, /nicht installiert/],
  'Zustand unlesbar': ['installieren', {}, /nicht lesbar/],
};
for (const [name, [aktion, stand, grund]] of Object.entries(FALSCHE_LAGE)) {
  test(`Fähigkeiten getrennt: ${name}`, async () => {
    const a = aufbau({ status: async () => stand });
    const plan = await a.planung({ aktion });
    assert.equal(plan.erlaubt, false);
    assert.match(plan.sperren.join(), grund);
    assert.deepEqual(a.aufrufe, []);
  });
}

for (const aktion of ['installieren', 'aktualisieren', 'entfernen']) {
  test(`nicht genannte Fähigkeit ist gesperrt: ${aktion}`, async () => {
    const plan = await aufbau({ faehigkeiten: [] }).planung({ aktion });
    assert.match(plan.sperren.join(), /beherrscht/);
  });
}

test('App verschwindet während der Bestätigung: aus dem Update wird keine Installation', async () => {
  let installiert = true;
  const a = aufbau({ status: async () => ({ installiert, version: installiert ? 1 : null }) });
  const plan = await a.planung({ aktion: 'aktualisieren' });
  const r = await a.start(plan, { bestaetige: async (t) => { installiert = false; return t; } });
  assert.equal(r.status, 'GESPERRT');
  assert.ok(!a.aufrufe.includes('installiere'));
});

test('ein kaputter Adapter stört die Zielsuche nicht', async () => {
  const { katalog } = aufbau();
  const r = await findeZiele(katalog, async () => { throw new Error('kaputt'); });
  assert.deepEqual(r.ziele, []);
  assert.ok(r.warnungen.length);
});

const PAKETFEHLER = {
  'andere Plattform': () => paket({ plattform: 'anderes' }),
  'falsche Summe': () => paket({ sha256: '0'.repeat(64) }),
  'kein App-Paket': () => paket({ art: 'firmware' }),
  'ungültige Version': () => paket({ version: -1 }),
  'fremder Schlüssel': () => paket({}, generateKeyPairSync('rsa', { modulusLength: 3072 }).privateKey),
  'Manifest fehlt': () => ({ ...paket(), manifest: undefined }),
};
for (const [name, mache] of Object.entries(PAKETFEHLER)) {
  test(`Paketprüfung: ${name}`, () => {
    assert.ok(pruefeAppPaket(mache(), { plattform: 'testos', schluessel, kanal: 'test' }).fehler);
  });
}

test('Paketprüfung: zu kurzer RSA-Schlüssel', () => {
  const k = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = [{ kanal: 'test', pem: k.publicKey.export({ type: 'spki', format: 'pem' }) }];
  assert.ok(pruefeAppPaket(paket({}, k.privateKey), { plattform: 'testos', schluessel: pem, kanal: 'test' }).fehler);
});

// ---- Android-Adapter

function falschesAdb({ qemu = '1', konsole = true, installiert = false } = {}) {
  const aufrufe = [];
  const fuehre = async (a) => {
    aufrufe.push(a.join(' '));
    const gut = (stdout) => ({ code: 0, stdout, stderr: '' });
    const b = a.join(' ');
    if (b.includes('emu avd name')) return konsole ? gut('test\nOK\n') : { code: 1, stdout: '', stderr: 'error' };
    if (b.includes('getprop ro.kernel.qemu')) return gut(`${qemu}\n`);
    if (b.endsWith('shell getprop')) {
      return gut('[ro.build.version.sdk]: [34]\n[ro.build.fingerprint]: [test/fw]\n[ro.serialno]: [SN-GEHEIM]\n[sys.boot_completed]: [1]\n[ro.product.cpu.abilist]: [x86,armeabi-v7a]\n');
    }
    if (b.includes('pm list features')) return gut('feature:android.software.leanback\n');
    if (b.includes('pm path')) return gut(installiert ? 'package:/data/app/x/base.apk\n' : '');
    if (b.includes('dumpsys package')) return gut('versionCode=500 minSdk=21');
    return gut('');
  };
  return { aufrufe, installer: erstelleInstaller({ fuehre }) };
}

const KEIN_EMULATOR = {
  'USB-Gerät': ['R58M12345', {}],
  'Netzwerkgerät': ['192.168.0.9:5555', {}],
  'WLAN-Debugging': ['adb-ABC-xyz._adb-tls-connect._tcp', {}],
  'Emulatorname ohne qemu': ['emulator-5554', { qemu: '' }],
  'Emulatorname ohne Konsole': ['emulator-5554', { konsole: false }],
};
for (const [name, [ziel, optionen]] of Object.entries(KEIN_EMULATOR)) {
  test(`Android schreibt nie auf: ${name}`, async () => {
    const { installer, aufrufe } = falschesAdb(optionen);
    assert.equal((await installer.identifiziere({ ziel })).testumgebung, false);
    await assert.rejects(installer.installiere({ ziel, paket: Buffer.from('x') }), /gesperrt/);
    await assert.rejects(installer.entferne({ ziel }), /gesperrt/);
    await assert.rejects(installer.sichere({ ziel }), /gesperrt/);
    await assert.rejects(installer.stelleWiederHer({ ziel }, { vorhanden: false }), /gesperrt/);
    for (const a of aufrufe) assert.doesNotMatch(a, /^-s .+ (install|uninstall|pull|push) /);
  });
}

test('Android: Emulator erkannt, Seriennummer nicht weitergegeben', async () => {
  const g = await falschesAdb().installer.identifiziere({ ziel: 'emulator-5554' });
  assert.equal(g.testumgebung, true);
  assert.equal(g.klasse, 'emulator');
  assert.equal(g.sdk, 34);
  assert.doesNotMatch(JSON.stringify(g), /GEHEIM/);
});

test('Android TV heißt nicht Fernseher', async () => {
  assert.equal((await falschesAdb().installer.identifiziere({ ziel: 'R58M12345' })).klasse, 'unbekannt');
});

test('Android: Ziel kann kein adb-Schalter sein', async () => {
  const { installer, aufrufe } = falschesAdb();
  for (const ziel of ['-a', '--exit', '', 'a\nb', 'x;reboot']) await assert.rejects(installer.identifiziere({ ziel }));
  assert.deepEqual(aufrufe, []);
});

const apk = (...dateien) =>
  schreibeZip(['AndroidManifest.xml', ...dateien].map((name) => ({ name, daten: Buffer.from('x'), ungepackt: false })));
const GERAET = { bereit: true, tv: true, sdk: 34, abis: ['x86', 'armeabi-v7a'] };
const MANIFEST = { app: 'tvsmarttv.app', version: 400, min_sdk: 21 };
const passt = (extra = {}, optionen = {}) =>
  falschesAdb(optionen).installer.kompatibel({
    ziel: 'emulator-5554', geraet: GERAET, manifest: MANIFEST, paket: apk(), aktion: 'installieren', ...extra,
  });

test('Android-Version, Architektur, Leanback und Downgrade', async () => {
  assert.deepEqual(await passt(), []);
  assert.match((await passt({ geraet: { ...GERAET, sdk: 19 } })).join(), /zu alt/);
  assert.match((await passt({ geraet: { ...GERAET, sdk: 0 } })).join(), /zu alt/);
  assert.match((await passt({ geraet: { ...GERAET, tv: false } })).join(), /Leanback/);
  assert.match((await passt({ geraet: { ...GERAET, bereit: false } })).join(), /gestartet/);
  assert.match((await passt({ paket: apk('lib/arm64-v8a/a.so') })).join(), /Architektur/);
  assert.deepEqual(await passt({ paket: apk('lib/arm64-v8a/a.so', 'lib/x86/a.so') }), []);
  assert.match((await passt({ manifest: { ...MANIFEST, app: 'fremd.app' } })).join(), /gehört nicht/);
  assert.match((await passt({ paket: Buffer.from('kein zip') })).join(), /APK/);
  assert.match((await passt({}, { installiert: true })).join(), /Downgrade/);
});

test('APK-Verzeichnis', () => {
  assert.deepEqual(architekturen(eintraege(apk('lib/x86/a.so', 'lib/x86/b.so'))), ['x86']);
  assert.throws(() => eintraege(Buffer.alloc(100)));
});

test('ADB-Verbindungen werden unterschieden', () => {
  const r = parseGeraete('List of devices attached\nemulator-5580\tdevice\nR58M1\tunauthorized\n10.0.0.2:5555\toffline\nadb-A-b._adb-tls-connect._tcp\tdevice\n');
  assert.deepEqual(r.map((g) => g.verbindung), ['emulator', 'usb', 'netzwerk', 'wlan-debugging']);
  assert.equal(r[1].zustand, 'unauthorized');
  assert.equal(verbindungsart('emulator-5580:5555'), 'netzwerk');
  assert.equal(adbUmgebung({}).ADB_MDNS_AUTO_CONNECT, '0');
});
