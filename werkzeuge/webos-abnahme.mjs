// Abnahme im offiziellen webOS TV Simulator: node werkzeuge/webos-abnahme.mjs 6.0|26
// Gestartet wird der Inhalt des IPK. Bedient wird über die virtuelle Fernbedienung des Simulators,
// die App bekommt also dessen echte webOS-Tastencodes.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setTimeout as warte } from 'node:timers/promises';
import vm from 'node:vm';
import { WURZEL } from '../src/kern/katalog.js';
import { projektversion } from '../src/runtime-bauen.js';
import { seiten, verbinde } from './cdp.mjs';
import { baue, entpackeIpk } from './webos-bauen.mjs';
import { eigeneAusListe, prozesseMitAnfang } from './eigene-prozesse.mjs';

const SIMULATOREN = {
  '6.0': { ordner: 'sim-6.0', name: 'webOS_TV_6.0_Simulator_1.4.1', prozess: 'webOS_TV_6.0_Simulator', port: 9333, chromium: '79.' },
  26: { ordner: 'sim-26', name: 'webOS_TV_26_Simulator_1.5.0', prozess: 'webOS_TV_26_Simulator', port: 9334, chromium: '132.' },
};
// Position in der Knopfliste der virtuellen Fernbedienung, bei beiden Versionen gleich.
const KNOPF = { ok: 21, hoch: 22, rechts: 23, runter: 24, links: 25, zurueck: 26, home: 27 };

const version = process.argv[2];
const sim = SIMULATOREN[version];
if (!sim) throw new Error('Simulator angeben: 6.0 oder 26');

const basis = join(WURZEL, '.toolchain', 'webos');
const exe = join(basis, sim.ordner, sim.name, `${sim.name}.exe`);
// TVS_NACHWEIS legt einen eigenen Ordner je Lauf fest (Serien zur Stabilität), sonst der Versionsordner.
const nachweis = process.env.TVS_NACHWEIS ?? join(WURZEL, 'docs', 'nachweise', projektversion(), `webos-${version}`);
const kern = vm.runInNewContext(`${readFileSync(join(WURZEL, 'runtime', 'kern.js'), 'utf8')};TVS_KERN`);
mkdirSync(nachweis, { recursive: true });

// Eigene, vom Werkzeug erzeugte Testdateien, ausgeliefert nur auf 127.0.0.1.
function wav() {
  const n = 8000 * 4;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  // Sehr leise, damit der Test nicht stört.
  for (let i = 0; i < n; i += 1) b.writeInt16LE(Math.round(Math.sin(i / 4) * 120), 44 + i * 2);
  return b;
}
const MEDIEN = {
  '/testton.wav': ['audio/wav', wav()],
  '/testbild.png': ['image/png', readFileSync(join(WURZEL, 'apps', 'androidtv', 'res', 'drawable-xhdpi', 'banner.png'))],
  '/testvideo.mp4': ['video/mp4', readFileSync(join(WURZEL, 'test', 'medien', 'testvideo.mp4'))],
};
// Jede Anfrage des Simulators wird mitgeschrieben: lädt er die Medien überhaupt?
const anfragen = [];
const server = createServer((req, res) => {
  const m = MEDIEN[req.url];
  anfragen.push(`${new Date().toISOString()} ${req.url} ${req.headers.range ?? '-'} ${m ? (req.headers.range ? 206 : 200) : 404}`);
  if (!m) {
    res.writeHead(404).end();
    return;
  }
  const [typ, daten] = m;
  const bereich = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  if (bereich) {
    const von = Math.min(Number(bereich[1]), daten.length - 1);
    const bis = bereich[2] ? Math.min(Number(bereich[2]), daten.length - 1) : daten.length - 1;
    res.writeHead(206, {
      'content-type': typ, 'accept-ranges': 'bytes', 'content-length': bis - von + 1,
      'content-range': `bytes ${von}-${bis}/${daten.length}`,
    });
    res.end(daten.subarray(von, bis + 1));
  } else {
    res.writeHead(200, { 'content-type': typ, 'accept-ranges': 'bytes', 'content-length': daten.length });
    res.end(daten);
  }
});

const protokoll = [];
let fehler = 0;
function notiere(text) {
  protokoll.push(text);
  console.log(text);
}
function pruefe(name, ok, detail = '') {
  if (!ok) fehler += 1;
  notiere(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `\n      ${String(detail).slice(0, 700)}` : ''}`);
}

const prozesse = () =>
  execFileSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8' })
    .split(/\r?\n/)
    .map((z) => /^"([^"]+)","(\d+)"/.exec(z))
    .filter((m) => m?.[1].startsWith(sim.prozess))
    .map((m) => Number(m[2]));

if (prozesse().length) throw new Error('Simulator läuft bereits, bitte schließen. Fremde Prozesse werden nicht beendet.');

// Auch die Fenster des Simulators liegen unter dem Arbeitsordner, seit dessen TEMP dort liegt.
const istApp = (seite) => seite.url.includes('/usr/palm/applications/');
const arbeit = mkdtempSync(join(basis, 'abnahme-'));
const profil = join(arbeit, 'profil');
// Der portable Simulator entpackt sich bei jedem Start (rund 260 MB) nach TEMP und räumt nach
// taskkill nicht auf. Deshalb bekommt er ein TEMP im Arbeitsordner, der am Ende gelöscht wird.
const simTemp = join(arbeit, 'temp');
mkdirSync(simTemp);
let app = null;
let rcu = null;
let t = kern.texte.en;

// Eigene Simulatorprozesse sind eindeutig an diesem Lauf erkennbar: Programmpfad (entpackt nach simTemp)
// oder Befehlszeile (--user-data-dir=profil) liegen im eigenen, frisch erzeugten Arbeitsordner.
// Nur diese werden beendet; ein gleichnamiger fremder Simulator bleibt unberührt.
const eigeneProzesse = () => eigeneAusListe(prozesseMitAnfang(sim.prozess), arbeit);
const beendet = [];
const netzAlle = [];
const eingabeAlle = [];

async function beende() {
  // Mitschnitte vor dem Trennen sichern, sonst gehen sie mit der Verbindung verloren.
  if (app?.netz) netzAlle.push(...app.netz.splice(0));
  await sammle();
  app?.schliesse();
  rcu?.schliesse();
  app = null;
  rcu = null;
  for (const pid of eigeneProzesse()) {
    try {
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
      beendet.push(pid);
    } catch {
      // Mit dem Elternprozess schon beendet.
    }
  }
  await warte(1500);
}

async function starte(ordner) {
  // Ein verdecktes Fenster darf das Rendern nicht anhalten, sonst hängen Bildschirmfoto und Medien.
  const sichtbar = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion'];
  spawn(exe, [ordner, '{}', `--remote-debugging-port=${sim.port}`, `--user-data-dir=${profil}`, ...sichtbar], {
    cwd: join(basis, sim.ordner),
    env: { ...process.env, TEMP: simTemp, TMP: simTemp },
    stdio: 'ignore',
  });
  for (let i = 0; i < 60; i += 1) {
    await warte(1000);
    const liste = await seiten(sim.port).catch(() => []);
    const a = liste.find((s) => istApp(s) && s.webSocketDebuggerUrl);
    const r = liste.find((s) => /(#\/rcu$|\/screen\/rcu\/)/.test(s.url) && s.webSocketDebuggerUrl);
    if (a && r) {
      await warte(3000);
      app = await verbinde(a);
      rcu = await verbinde(r);
      // Nur zur Diagnose (TVS_NETZDIAGNOSE=1): Netzwerkereignisse der App mitschneiden.
      if (process.env.TVS_NETZDIAGNOSE === '1') await app.sende('Network.enable');
      // Dokumentiertes webOS-Ereignis der Bildschirmtastatur.
      await app.werte("document.addEventListener('keyboardStateChange', function (e) { window.__tastatur = e.detail.visibility; }, false); true");
      await app.werte(EINGABEMITSCHNITT);
      return;
    }
  }
  throw new Error('Simulator hat die App nicht geladen');
}

async function druecke(...tasten) {
  for (const taste of tasten) {
    const punkt = await rcu.werte(`(function () {
      var r = document.querySelectorAll('button')[${KNOPF[taste]}].getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    }())`);
    await rcu.klicke(...punkt);
    await warte(330);
  }
}

const LAGE = `(function () {
  function text(s) { var e = document.querySelector(s); return e ? e.textContent : ''; }
  return {
    titel: text('#titel'), fokus: text('.knopf.fokus') || text('.fokus .name'), meldung: text('#meldung'), netz: text('#netz'),
    ebene: document.getElementById('ebene').className, eingabeFehler: text('#eingabe_fehler'),
    namen: [].map.call(document.querySelectorAll('.kachel .name'), function (e) { return e.textContent; })
  };
}())`;

// Zustand des Medienelements und der Seite, damit ein Fehlschlag zuordenbar ist.
const MEDIENZUSTAND = `(function () {
  var m = document.getElementById('medium');
  var z = { zeit: new Date().toISOString(), sichtbar: document.visibilityState, fokus: document.hasFocus() };
  if (m) {
    z.tag = m.tagName; z.bereit = m.readyState; z.netz = m.networkState; z.pausiert = m.paused; z.position = m.currentTime;
    z.dauer = m.duration; z.fehler = m.error ? m.error.code : null; z.quelle = m.currentSrc;
    if (m.tagName === 'IMG') { z.geladen = m.complete; z.breite = m.naturalWidth; z.quelle = m.currentSrc || m.src; }
  } else {
    z.ebene = document.querySelector('[role=dialog]') ? 'dialog' : null;
  }
  return z;
}())`;
// Passiver Mitschnitt in der App: Fokuswechsel, Eingaben, Tasten (auch die der Simulator-Fernbedienung,
// die als keydown ankommen), Bildschirmtastatur, Dialogwechsel und Schreibzugriffe auf die Medienliste.
// Greift nicht ein (nur Lauscher in der Erfassungsphase), Ergebnis landet in eingabe.jsonl.
const EINGABEMITSCHNITT = `(function () {
  if (window.__eingabe) return true;
  var log = window.__eingabe = [];
  function feld() { var f = document.getElementById('eingabe'); return f ? f.value.length : null; }
  function notiere(o) {
    var a = document.activeElement;
    o.t = Date.now(); o.aktiv = a ? (a.id || a.tagName) : null; o.feldlaenge = feld(); o.fenster = document.hasFocus();
    log.push(o); if (log.length > 600) log.shift();
  }
  window.__notiere = notiere;
  window.addEventListener('focus', function () { notiere({ art: 'fenster-fokus' }); }, true);
  window.addEventListener('blur', function () { notiere({ art: 'fenster-blur' }); }, true);
  ['focusin', 'focusout'].forEach(function (n) {
    document.addEventListener(n, function (e) { notiere({ art: n, ziel: e.target.id || e.target.tagName }); }, true);
  });
  document.addEventListener('input', function (e) { notiere({ art: 'input', ziel: e.target.id, typ: e.inputType, daten: e.data == null ? null : String(e.data).slice(0, 8), anfang: e.target.value ? e.target.value.slice(0, 8) : '' }); }, true);
  ['keydown', 'keyup'].forEach(function (n) {
    document.addEventListener(n, function (e) { notiere({ art: n, code: e.keyCode, ziel: e.target.id || e.target.tagName, wiederholt: e.repeat }); }, true);
  });
  document.addEventListener('keyboardStateChange', function (e) { notiere({ art: 'tastatur', sichtbar: e.detail && e.detail.visibility }); }, true);
  var ebene = document.getElementById('ebene');
  if (ebene && window.MutationObserver) new MutationObserver(function () { notiere({ art: 'ebene', klasse: ebene.className }); }).observe(ebene, { attributes: true, attributeFilter: ['class'] });
  var setze = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    if (k === 'tvs.medien') { var z = String(v).split('\\n'); notiere({ art: 'speichern', eintraege: z.length, letzter: z[z.length - 1].slice(-40) }); }
    return setze.apply(this, arguments);
  };
  return true;
}())`;
const markiere = (schritt) => app.werte(`window.__notiere && window.__notiere({ art: 'werkzeug', schritt: ${JSON.stringify(schritt)} }), true`).catch(() => null);

async function medienzustand() {
  try {
    const netz = app.netz.filter((e) => /testbild|testton|testvideo/.test(e.url ?? '') || app.netz.some((x) => x.id === e.id && /test(bild|ton|video)/.test(x.url ?? '')));
    return JSON.stringify({ ...(await app.werte(MEDIENZUSTAND)), anfragen: anfragen.slice(-4), ...(app.netz.length ? { netz: netz.slice(-8) } : {}) });
  } catch (e) {
    return `Zustand nicht lesbar: ${e.message}`;
  }
}

async function erwarte(name, bedingung, sekunden = 8) {
  const ende = Date.now() + sekunden * 1000;
  let l;
  do {
    await warte(250);
    l = await app.werte(LAGE);
  } while (!bedingung(l) && Date.now() < ende);
  pruefe(name, bedingung(l), JSON.stringify(l));
}

async function foto(name) {
  await warte(500);
  const b = await app.bild();
  writeFileSync(join(nachweis, `${name}.png`), b);
  // Eine einfarbige Fläche komprimiert auf unter 6 KB und darf nicht als Nachweis durchgehen.
  pruefe(`Bildschirmfoto ${name} ist nicht leer`, b.length > 6000, `${b.length} Bytes`);
}

async function fuegeHinzu(adresse, schritte) {
  await druecke(...schritte, 'ok');
  await erwarte('Eingabefeld öffnet sich', (l) => l.ebene.includes('dialog'));
  await markiere(`vor insertText ${adresse.length} Zeichen`);
  await app.sende('Input.insertText', { text: adresse });
  await markiere('nach insertText');
  // Nur Diagnose, keine zusätzliche Prüfung: trennt "Text kam nicht an" von "OK hat nicht gespeichert".
  const imFeld = await app.werte("(function () { var f = document.getElementById('eingabe'); return f ? f.value.length : -1; }())").catch(() => -2);
  if (imFeld !== adresse.length) notiere(`INFO  Eingabe nicht vollständig im Feld: ${imFeld} von ${adresse.length} Zeichen, Fensterfokus ${await app.werte('document.hasFocus()').catch(() => '?')}`);
  // Wie am Fernseher: Zurück schließt die Bildschirmtastatur, OK speichert.
  if (await app.werte('window.__tastatur === true')) {
    await druecke('zurueck');
    await erwarte('Zurück schließt nur die Bildschirmtastatur', (l) => l.ebene.includes('dialog'));
  }
  await markiere('vor OK');
  await druecke('ok');
  await markiere('nach OK');
  await sammle();
  // Seit 0.8.0 (B1) bleibt der Dialog bei ungültiger Eingabe offen und nennt den Grund. Nur Diagnose.
  const grund = await app.werte("(function () { var f = document.getElementById('eingabe_fehler'); return f ? f.textContent : ''; }())").catch(() => '');
  if (grund) notiere(`INFO  Dialog nach OK offen, Meldung: ${grund}`);
}

// B1 (0.8.0): ungültige Adresse in der echten Engine -> sichtbare Meldung, Dialog offen, nichts gespeichert.
async function ungueltigeAdresse(adresse) {
  await druecke('ok');
  await erwarte('Eingabefeld öffnet sich', (l) => l.ebene.includes('dialog'));
  await app.sende('Input.insertText', { text: adresse });
  if (await app.werte('window.__tastatur === true')) await druecke('zurueck');
  await druecke('ok');
  await erwarte('Ungültige Adresse: Grund sichtbar, Dialog bleibt offen',
    (l) => l.ebene.includes('dialog') && l.eingabeFehler === t.adresse_protokoll);
  const sichtbar = await app.werte("(function () { var f = document.getElementById('eingabe_fehler'); var r = f.getBoundingClientRect(); return r.height > 10 && r.bottom <= innerHeight && getComputedStyle(f).visibility !== 'hidden'; }())");
  pruefe('Meldung liegt sichtbar im Bild', sichtbar);
  await foto('01b-eingabe-fehler');
  // Zurück schließt erst die Bildschirmtastatur (falls offen), dann den Dialog.
  await druecke('zurueck');
  if ((await app.werte(LAGE)).ebene) await druecke('zurueck');
  await erwarte('Zurück schließt den Dialog, nichts gespeichert', (l) => !l.ebene && !l.namen.includes('film.mp4'));
}

// Mitschnitt aus der Seite holen, solange sie noch lebt (die App schließt sich im Ablauf selbst).
async function sammle() {
  if (app) eingabeAlle.push(...(await app.werte('window.__eingabe ? window.__eingabe.splice(0) : []').catch(() => [])));
}

async function schliessungPruefen() {
  for (let i = 0; i < 12; i += 1) {
    await warte(700);
    const liste = await seiten(sim.port).catch(() => []);
    if (!liste.some(istApp)) return true;
  }
  return false;
}

try {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const medienbasis = `http://127.0.0.1:${server.address().port}`;

  const paket = baue(join(arbeit, 'paket'));
  const ordner = join(entpackeIpk(paket.datei, join(arbeit, 'ipk')), paket.id);
  notiere(`Abnahme webOS TV Simulator ${version}, TV-SMARTTV ${paket.version}`);
  notiere(`Zeit: ${new Date().toISOString()}`);
  notiere(`IPK SHA-256: ${paket.sha256}`);
  notiere(`Inhalt SHA-256: ${paket.inhalt}`);

  await starte(ordner);
  const ua = await app.werte('navigator.userAgent');
  notiere(`Umgebung: ${ua}`);
  pruefe('echte webOS-TV-Umgebung des Simulators', ua.includes('Web0S') && ua.includes(`Chrome/${sim.chromium}`), ua);
  pruefe('App aus dem entpackten IPK gestartet', decodeURI(await app.werte('location.href')).includes('/usr/palm/applications/'));
  const aufloesung = await app.werte('innerWidth + "x" + innerHeight');
  pruefe('Auflösung 1920x1080', aufloesung === '1920x1080',
    `${aufloesung} ${JSON.stringify(await app.werte('({ bildschirm: screen.width + "x" + screen.height, pixel: devicePixelRatio, zustand: document.readyState, sichtbar: document.visibilityState })'))}`);

  const sprache = await app.werte('document.documentElement.lang');
  t = kern.texte[sprache];
  await erwarte('Startbildschirm mit fünf Bereichen', (l) => Array.from(kern.bereiche).every((b) => l.namen.includes(t[b])));
  await erwarte('Markierung auf dem ersten Bereich', (l) => l.fokus === t.apps);

  const masse = await app.werte(`(function () {
    var r = [].map.call(document.querySelectorAll('.kachel'), function (k) { return k.getBoundingClientRect(); });
    var s = [].filter.call(document.querySelectorAll('#rahmen *'), function (e) {
      return e.children.length === 0 && e.textContent.trim();
    }).map(function (e) { return parseFloat(getComputedStyle(e).fontSize); });
    return {
      breiten: r.map(function (b) { return b.width; }),
      links: Math.min.apply(null, r.map(function (b) { return b.left; })),
      rechts: Math.max.apply(null, r.map(function (b) { return b.right; })),
      unten: Math.max.apply(null, r.map(function (b) { return b.bottom; })),
      schrift: Math.min.apply(null, s)
    };
  }())`);
  pruefe('alle Kacheln gleich breit', Math.max(...masse.breiten) - Math.min(...masse.breiten) <= 1, JSON.stringify(masse));
  pruefe('im TV-sicheren Bereich (5 %)', masse.links >= 95 && masse.rechts <= 1825 && masse.unten <= 1026, JSON.stringify(masse));
  pruefe('kleinste Schrift mindestens 24 px', masse.schrift >= 24, masse.schrift);
  await erwarte('Netzwerkstatus aus der Luna-Schnittstelle', (l) => l.netz === t.verbunden);
  notiere(`INFO  Darstellungsstufe beim Start: ${JSON.stringify(await app.werte('window.TVS_OBERFLAECHE.stufe()'))}`);
  await foto('01-start');

  await druecke('rechts');
  await erwarte('Fernbedienung rechts', (l) => l.fokus === t.medien);
  await druecke('links');
  await erwarte('Fernbedienung links', (l) => l.fokus === t.apps);
  await druecke('rechts', 'runter');
  await erwarte('Fernbedienung runter', (l) => l.fokus === t.einstellungen);
  await druecke('hoch');
  await erwarte('Fernbedienung hoch', (l) => l.fokus === t.medien);

  // B2 (0.8.0): 20 Tasten in rund 1 s direkt in die App, Ziel aus dem Modell der gemeinsamen Runtime.
  const FOLGE = ['rechts', 'rechts', 'runter', 'links', 'hoch', 'rechts', 'links', 'links', 'runter', 'rechts',
    'hoch', 'rechts', 'rechts', 'links', 'runter', 'hoch', 'links', 'rechts', 'runter', 'rechts'];
  const CODE = { links: 37, hoch: 38, rechts: 39, runter: 40 };
  const modell = kern.erstelle({}, sprache);
  modell.druecke('rechts');
  for (const taste of FOLGE) modell.druecke(taste);
  const ziel = t[kern.bereiche[modell.zustand.fokus]];
  const beginnFolge = Date.now();
  for (const taste of FOLGE) {
    const takt = Date.now();
    for (const type of ['rawKeyDown', 'keyUp']) await app.sende('Input.dispatchKeyEvent', { type, windowsVirtualKeyCode: CODE[taste], nativeVirtualKeyCode: CODE[taste] });
    await warte(Math.max(0, 50 - (Date.now() - takt)));
  }
  notiere(`INFO  Schnelle Tastenfolge: ${FOLGE.length} Tasten in ${Date.now() - beginnFolge} ms, Ziel ${ziel}`);
  await erwarte('Schnelle Tastenfolge (20 Tasten) endet auf dem erwarteten Ziel', (l) => l.fokus === ziel);
  await druecke('hoch', 'links', 'links', 'rechts');
  await erwarte('Nach der Tastenfolge zurück auf Medien', (l) => l.fokus === t.medien);

  await druecke('links', 'ok');
  await erwarte('App-Übersicht: fehlende Plattformfunktion wird ehrlich gezeigt', (l) => l.meldung === t.fehlt);
  await druecke('zurueck');
  await erwarte('Zurück (461) führt zum Start mit alter Markierung', (l) => l.fokus === t.apps && l.namen.includes(t.medien));

  await druecke('rechts', 'ok');
  await erwarte('Medienbibliothek öffnet', (l) => l.titel === t.medien && l.namen.includes(t.quelle));
  await ungueltigeAdresse('ftp://server/film.mp4');
  await fuegeHinzu(`${medienbasis}/testbild.png`, []);
  await erwarte('Bildadresse gespeichert', (l) => l.namen.includes('testbild.png'));
  await druecke('links', 'links', 'ok');
  await warte(1800);
  const bildDa = await app.werte("!!document.getElementById('medium') && document.getElementById('medium').naturalWidth === 320");
  let bildDetail = '';
  if (!bildDa) {
    // Nur Diagnose, die Prüfung bleibt bei 1800 ms: kommt das Bild verspätet oder gar nicht?
    const sofort = await medienzustand();
    await warte(5000);
    bildDetail = `${sofort} nach weiteren 5 s: ${await medienzustand()}`;
  }
  pruefe('Bild wird wirklich angezeigt', bildDa, bildDetail);
  await druecke('zurueck');
  await erwarte('Zurück schließt den Betrachter', (l) => !l.ebene && l.fokus === 'testbild.png');

  await fuegeHinzu(`${medienbasis}/testton.wav`, ['rechts']);
  await erwarte('Tonadresse gespeichert', (l) => l.namen.includes('testton.wav'));
  await druecke('links', 'links', 'rechts', 'ok');
  // Die Markierung blieb auf Position 1, dort steht jetzt der Ton.
  // Auf das Ereignis warten statt eine feste Zeit. Der Ton ist 4 Sekunden lang.
  let tonlauf = false;
  for (let i = 0; i < 30 && !tonlauf; i += 1) {
    await warte(300);
    tonlauf = await app.werte("(function () { var m = document.getElementById('medium'); return !!m && m.tagName === 'AUDIO' && m.currentTime > 0.3; }())");
  }
  pruefe('Ton läuft wirklich', tonlauf, tonlauf ? '' : await medienzustand());
  await druecke('ok');
  await warte(400);
  pruefe('OK pausiert', await app.werte("!!document.getElementById('medium') && document.getElementById('medium').paused"));
  await druecke('zurueck');
  await erwarte('Zurück schließt den Tonspieler', (l) => !l.ebene);

  await fuegeHinzu(`${medienbasis}/testvideo.mp4`, ['rechts']);
  await erwarte('Videoadresse gespeichert', (l) => l.namen.includes('testvideo.mp4'));
  await druecke('ok');
  await warte(2500);
  const video = await app.werte("(function () { var m = document.getElementById('medium'); return m ? {tag: m.tagName, zeit: m.currentTime, breite: m.videoWidth, h264: m.canPlayType('video/mp4; codecs=\"avc1.42E01E\"')} : {h264: document.createElement('video').canPlayType('video/mp4; codecs=\"avc1.42E01E\"')}; }())");
  if (video.h264) {
    const laeuft = video.tag === 'VIDEO' && video.zeit > 0.2 && video.breite > 0;
    pruefe('Video läuft wirklich', laeuft, laeuft ? '' : `${JSON.stringify(video)} ${await medienzustand()}`);
    await foto('02-video');
    await druecke('zurueck');
  } else {
    notiere('INFO  Dieser Simulator kann kein H.264. Videowiedergabe hier NOT TESTED.');
    await erwarte('nicht abspielbares Video meldet Fehler', (l) => !l.ebene && l.meldung === t.fehler);
  }
  await erwarte('zurück in der Medienbibliothek', (l) => !l.ebene && l.titel === t.medien);
  await foto('03-medien');

  await druecke('zurueck', 'rechts', 'ok');
  await erwarte('Netzwerk zeigt echten Zustand', (l) => l.namen.includes(t.verbunden));
  await foto('04-netzwerk');
  await druecke('zurueck', 'links', 'links', 'runter', 'ok');
  await erwarte('Updates zeigt Paketversion', (l) => l.namen.includes(`TV-SMARTTV ${paket.version}`));
  await druecke('zurueck', 'rechts', 'ok');
  await erwarte('Einstellungen öffnen', (l) => l.fokus === t.sprache);

  const sprachen = Array.from(kern.sprachen);
  let aktuell = sprache;
  for (let i = 0; i < sprachen.length; i += 1) {
    await druecke('ok');
    aktuell = sprachen[(sprachen.indexOf(aktuell) + 1) % sprachen.length];
    const worte = kern.texte[aktuell];
    await erwarte(`Sprache ${aktuell}`, (l) => l.fokus === worte.sprache && l.titel === worte.einstellungen);
  }
  await druecke('ok');
  t = kern.texte[sprachen[(sprachen.indexOf(aktuell) + 1) % sprachen.length]];
  await druecke('rechts', 'ok');
  await erwarte('Schrift groß', (l) => l.fokus === t.gross);
  await foto('05-einstellungen');
  await druecke('rechts');
  await erwarte('Systemart nennt die App', (l) => l.fokus === t.systemart);
  await foto('05b-systemart');
  await druecke('ok');
  await erwarte('Systemart ist nur Auskunft', (l) => l.fokus === t.systemart && !l.meldung);
  await druecke('links');
  await erwarte('zurück auf Schriftgröße, unverändert', (l) => l.fokus === t.gross);
  await druecke('links');
  for (let i = 0; i < sprachen.length; i += 1) {
    await druecke('ok');
    const sp = await app.werte('document.documentElement.lang');
    const zuLang = await app.werte("[].filter.call(document.querySelectorAll('.kachel .name, .kachel .detail'), function (e) { return e.scrollWidth > e.clientWidth + 1; }).map(function (e) { return e.textContent; }).join(', ')");
    pruefe(`große Schrift schneidet in den Einstellungen nichts ab (${sp})`, zuLang === '', zuLang);
  }
  await druecke('rechts');
  await erwarte('Sprachrunde endet auf Schriftgröße', (l) => l.fokus === t.gross);
  await druecke('zurueck');
  const abgeschnitten = await app.werte("[].some.call(document.querySelectorAll('.kachel .name'), function (e) { return e.scrollWidth > e.clientWidth + 1; })");
  pruefe('große Schrift schneidet keinen Bereichsnamen ab', !abgeschnitten);
  await foto('06-start-grosse-schrift');

  // Leistung: gedrosselte CPU und volle Bibliothek.
  await app.sende('Emulation.setCPUThrottlingRate', { rate: 6 });
  await app.werte(`(function () {
    var basis = localStorage.getItem('tvs.medien').split('\\n');
    localStorage.setItem('tvs.sicherung', basis.join('\\n'));
    var alle = [];
    for (var i = 0; i < 200; i += 1) alle.push(basis[0] + '?n=' + i);
    localStorage.setItem('tvs.medien', alle.join('\\n'));
    TVS_DRUECKE('hoch');
    TVS_DRUECKE('ok');
  }())`);
  const zeiten = await app.werte(`new Promise(function (fertig) {
    var aus = [];
    function runde() {
      var a = performance.now();
      TVS_DRUECKE('rechts');
      requestAnimationFrame(function () {
        setTimeout(function () {
          aus.push(performance.now() - a);
          if (aus.length < 120) runde(); else fertig(aus);
        }, 0);
      });
    }
    runde();
  })`);
  zeiten.sort((a, b) => a - b);
  const p95 = zeiten[Math.floor(zeiten.length * 0.95)];
  const knoten = await app.werte("document.getElementsByTagName('*').length");
  notiere(`INFO  Taste bis Bild bei 6-fach gedrosselter CPU, 200 Einträge: Median ${zeiten[60].toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, ${knoten} DOM-Knoten`);
  pruefe('p95 Taste bis Bild unter 100 ms bei gedrosselter CPU', p95 < 100, p95);
  pruefe('lange Liste hält die DOM-Größe klein', knoten < 150, knoten);
  await app.sende('Emulation.setCPUThrottlingRate', { rate: 1 });
  // Die virtuelle Fernbedienung wird hier nicht benutzt: die Codes 34 und 33 werden eingespeist.
  const programmtaste = async (code) => {
    for (const type of ['rawKeyDown', 'keyUp']) await app.sende('Input.dispatchKeyEvent', { type, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
  };
  const blatt = () => app.werte("document.getElementById('blatt').textContent");
  const blatt0 = await blatt();
  await programmtaste(34);
  await warte(300);
  const blatt1 = await blatt();
  pruefe('Programmtaste (eingespeist) blättert', blatt1 !== blatt0, blatt0 + ' > ' + blatt1);
  await programmtaste(33);
  await warte(300);
  pruefe('Gegentaste (eingespeist) blättert zurück', (await blatt()) === blatt0);
  await app.sende('Runtime.enable', {});
  const heap = await app.werte('performance.memory ? performance.memory.usedJSHeapSize : 0');
  notiere(`INFO  JS-Speicher mit 200 Einträgen ${(heap / 1048576).toFixed(1)} MB, IPK ${paket.bytes} Bytes`);
  notiere(`INFO  Darstellungsstufe nach der Messung: ${JSON.stringify(await app.werte('window.TVS_OBERFLAECHE.stufe()').catch(() => null))}`);
  await app.werte("localStorage.setItem('tvs.medien', localStorage.getItem('tvs.sicherung')); localStorage.removeItem('tvs.sicherung'); TVS_OBERFLAECHE.aktualisiere()");

  await druecke('zurueck');
  await warte(400);
  await druecke('zurueck');
  await erwarte('Zurück am Start fragt nach', (l) => l.ebene.includes('dialog') && l.fokus === t.nein);
  await foto('07-beenden');
  await druecke('ok');
  await erwarte('Bleiben lässt die App offen', (l) => !l.ebene);
  await druecke('zurueck');
  await warte(400);
  await druecke('links');
  await erwarte('Beenden ist wählbar', (l) => l.fokus === t.ja);
  pruefe('keine Skriptfehler', app.fehler.length === 0, app.fehler.join(' | '));
  await druecke('ok');
  pruefe('App schließt sich', await schliessungPruefen());

  await beende();
  await starte(ordner);
  await erwarte('erneut öffnen, Sprache gespeichert', (l) => l.titel === t.start);
  pruefe('Schriftgröße gespeichert', await app.werte("document.body.className.indexOf('gross') >= 0"));
  await druecke('rechts', 'ok');
  await erwarte('Medienadressen gespeichert', (l) => l.namen.includes('testbild.png') && l.namen.includes('testton.wav'));
  pruefe('keine Skriptfehler nach Neustart', app.fehler.length === 0, app.fehler.join(' | '));
} catch (e) {
  pruefe('Ablauf ohne Ausnahme', false, e.stack);
} finally {
  await beende();
  // Überwachung: Nach dem Aufräumen darf kein eigener Prozess mehr laufen; fremde werden nur gezählt.
  const rest = eigeneProzesse();
  const fremd = prozesse().filter((pid) => !rest.includes(pid));
  notiere(`INFO  Prozesse: beendet ${beendet.length ? beendet.join(',') : 'keine'}; eigene übrig ${rest.length ? rest.join(',') : 'keine'}; fremde gleichnamige ${fremd.length} (unberührt)`);
  server.closeAllConnections();
  server.close();
  // Der Simulator gibt Dateien verzögert frei.
  await warte(1500);
  try {
    rmSync(arbeit, { recursive: true, force: true, maxRetries: 5, retryDelay: 700 });
  } catch {
    notiere(`INFO  Arbeitsordner blieb liegen: ${basename(arbeit)}`);
  }
  const bestanden = protokoll.filter((z) => z.startsWith('PASS')).length;
  const summe = createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex');
  protokoll.push('', `Ergebnis: ${bestanden} PASS, ${fehler} FAIL`, `Skript SHA-256: ${summe}`);
  writeFileSync(join(nachweis, 'protokoll.txt'), `${protokoll.join('\n')}\n`);
  writeFileSync(join(nachweis, 'anfragen.txt'), `${anfragen.join('\n')}\n`);
  if (netzAlle.length) writeFileSync(join(nachweis, 'netz.jsonl'), `${netzAlle.map((e) => JSON.stringify(e)).join('\n')}\n`);
  if (eingabeAlle.length) writeFileSync(join(nachweis, 'eingabe.jsonl'), `${eingabeAlle.map((e) => JSON.stringify(e)).join('\n')}\n`);
  console.log(`\nErgebnis: ${bestanden} PASS, ${fehler} FAIL`);
  process.exitCode = fehler ? 1 : 0;
}
