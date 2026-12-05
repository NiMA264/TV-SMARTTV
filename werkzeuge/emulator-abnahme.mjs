// Abnahme im laufenden Emulator: node werkzeuge/emulator-abnahme.mjs emulator-5580
// Installation, Update und Deinstallation laufen über den echten Programmeinstieg (src/cli.js),
// bedient wird ausschließlich mit Tasten-Ereignissen der Fernbedienung.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as warte } from 'node:timers/promises';
import vm from 'node:vm';
import { adb } from '../plattformen/androidtv/adb.js';
import installer from '../plattformen/androidtv/installation.js';
import { liesPaket } from '../src/installation/paket.js';
import { WURZEL } from '../src/kern/katalog.js';
import { baue, versionscode } from './android-bauen.mjs';
import { ordneDumpEin } from './uiautomator-diagnose.mjs';

const ziel = process.argv[2] ?? 'emulator-5580';
if (!/^emulator-\d+$/.test(ziel)) throw new Error('Diese Abnahme läuft nur auf Emulatoren');

const geraet = await installer.identifiziere({ ziel });
if (geraet.testumgebung !== true) throw new Error('Kein nachgewiesener Emulator');

const version = JSON.parse(readFileSync(join(WURZEL, 'package.json'), 'utf8')).version;
const naechste = version.replace(/\d+$/, (n) => Number(n) + 1);
const APP = installer.app;
const kern = vm.runInNewContext(`${readFileSync(join(WURZEL, 'runtime', 'kern.js'), 'utf8')};TVS_KERN`);

// TVS_NACHWEIS legt für Serien einen eigenen Ordner je Lauf fest, damit kein Lauf überschrieben wird.
const nachweis = process.env.TVS_NACHWEIS ?? join(WURZEL, 'docs', 'nachweise', version, `android-api${geraet.sdk}`);
mkdirSync(nachweis, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'tvsmart-abnahme-'));
const protokoll = [
  `Abnahme TV-SMARTTV ${version}`,
  `Zeit: ${new Date().toISOString()}`,
  `Ziel: ${ziel}, ${geraet.marke} ${geraet.modell}, Android ${geraet.version}, API ${geraet.sdk}, CPU ${geraet.abis.join('/')}`,
  `Firmware: ${geraet.firmware}`,
  '',
];
let fehler = 0;

function notiere(text) {
  protokoll.push(text);
  console.log(text);
}
function pruefe(name, ok, detail = '') {
  if (!ok) fehler += 1;
  notiere(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `\n      ${String(detail).trim().slice(-900)}` : ''}`);
}

function testton() {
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
  return b;
}

const shell = async (befehl) => (await adb(['-s', ziel, 'shell', befehl], { timeout: 60000 })).stdout;
const cli = (argumente, input = '') =>
  spawnSync(process.execPath, [join(WURZEL, 'src', 'cli.js'), ...argumente, '--plattform', 'androidtv', '--ziel', ziel], {
    input: `${input}\n`, encoding: 'utf8', timeout: 300000,
  });

const installiere = (paket) =>
  cli(['installieren', '--paket', paket.datei], `INSTALLIEREN androidtv ${ziel} ${APP} ${paket.version}`);
const aktualisiere = (paket) =>
  cli(['aktualisieren', '--paket', paket.datei], `AKTUALISIEREN androidtv ${ziel} ${APP} ${paket.version}`);
const entferne = () => cli(['entfernen'], `ENTFERNEN androidtv ${ziel} ${APP}`);
const status = () => installer.status({ ziel });

// Nur Diagnose: Meldungen der letzten uiautomator-Aufrufe, damit ein leerer Bildschirm erklärbar bleibt.
const dumpProtokoll = [];
const dumpStatistik = { aufrufe: 0, ohneBaum: 0, arten: {} };
async function bildschirm() {
  const versuche = [];
  for (let versuch = 0; versuch < 6; versuch += 1) {
    const vorher = Date.now();
    const meldung = await shell('rm -f /data/local/tmp/tvs.xml; uiautomator dump /data/local/tmp/tvs.xml 2>&1; echo "EXIT=$?"');
    const xml = await shell('cat /data/local/tmp/tvs.xml 2>&1');
    const art = ordneDumpEin(meldung, xml);
    const eintrag = { zeit: new Date().toISOString(), ms: Date.now() - vorher, art,
      exit: Number(/EXIT=(\d+)/.exec(meldung)?.[1] ?? -1), meldung: meldung.replace(/EXIT=\d+/, '').trim().slice(0, 120) };
    versuche.push(eintrag);
    dumpProtokoll.push(eintrag);
    if (dumpProtokoll.length > 8) dumpProtokoll.shift();
    dumpStatistik.aufrufe += 1;
    if (art !== 'baum') {
      dumpStatistik.ohneBaum += 1;
      dumpStatistik.arten[art] = (dumpStatistik.arten[art] ?? 0) + 1;
    }
    if (xml.includes('<hierarchy')) {
      const knoten = [...xml.matchAll(/<node\b[^>]*>/g)].map(([n]) => ({
        // Alte WebViews melden den Text als content-desc.
        text: ((/\stext="([^"]*)"/.exec(n)?.[1] || /\scontent-desc="([^"]*)"/.exec(n)?.[1]) ?? '').replace(/&amp;/g, '&'),
        markiert: /\sselected="true"/.test(n),
        paket: /\spackage="([^"]*)"/.exec(n)?.[1],
        rand: /\sbounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n)?.slice(1).map(Number),
      }));
      const breite = Math.max(0, ...knoten.map((k) => k.rand?.[2] ?? 0));
      return {
        knoten,
        kacheln: knoten
          .filter((k) => k.paket === APP && k.text && k.rand
            && k.rand[2] - k.rand[0] > breite * 0.24 && k.rand[2] - k.rand[0] < breite * 0.33
            && k.rand[3] - k.rand[1] > breite * 0.05)
          .map((k) => k.text),
        texte: knoten.map((k) => k.text).filter(Boolean),
        fokus: knoten.find((k) => k.markiert && k.paket === APP)?.text ?? '',
        pakete: new Set(knoten.map((k) => k.paket)),
      };
    }
    await warte(1500);
  }
  // Kein Baum ist ein fehlendes Ergebnis, kein leerer Bildschirm: ausdrücklich markiert.
  return { texte: [], kacheln: [], fokus: '', pakete: new Set(), keinErgebnis: true, versuche };
}

async function bisBildschirm(bedingung, sekunden = 25) {
  const ende = Date.now() + sekunden * 1000;
  let b;
  let ohneErgebnis = 0;
  do {
    await warte(700);
    b = await bildschirm();
    if (b.keinErgebnis) ohneErgebnis += 1;
  } while ((b.keinErgebnis || !bedingung(b)) && Date.now() < ende);
  b.ohneErgebnis = ohneErgebnis;
  return b;
}

const TASTE = { hoch: 19, runter: 20, links: 21, rechts: 22, ok: 23, zurueck: 4, seite_vor: 167, seite_zurueck: 166 };
async function druecke(...tasten) {
  for (const t of tasten) {
    // Nie blind tippen: fremde Oberflächen (etwa Anmeldedialoge) bekommen keine Tasten.
    if (!(await status()).gestartet) throw new Error(`Taste ${t} nicht gesendet: App ist nicht im Vordergrund`);
    await shell(`input keyevent ${TASTE[t]}`);
    await warte(400);
  }
}

async function erwarte(name, bedingung, sekunden) {
  const b = await bisBildschirm(bedingung, sekunden);
  // Ohne Baum gilt eine Prüfung nie als bestanden, auch wenn die Bedingung auf leeren Daten wahr wäre.
  const ok = !b.keinErgebnis && bedingung(b);
  pruefe(name, ok, b.keinErgebnis
    ? `KEIN ERGEBNIS von uiautomator (nicht bestanden): ${JSON.stringify(b.versuche.map((v) => `${v.art}/${v.exit}/${v.ms}ms`))}`
    : `fokus=${b.fokus} texte=${b.texte.join(' | ')}`);
  return b;
}

async function foto(name) {
  await warte(800);
  const r = await adb(['-s', ziel, 'exec-out', 'screencap', '-p'], { binaer: true });
  const ok = r.stdout.length > 1000 && r.stdout.subarray(1, 4).toString() === 'PNG';
  if (ok) writeFileSync(join(nachweis, `${name}.png`), r.stdout);
  pruefe(`Bildschirmfoto ${name}`, ok);
}

async function waehleKachel(liste, index) {
  await druecke(...Array(Math.floor(index / 3)).fill('runter'), ...Array(index % 3).fill('rechts'));
  await erwarte(`Kachel "${liste[index]}" markiert`, (b) => b.fokus === liste[index]);
}

async function inApp() {
  for (let i = 0; i < 20; i += 1) {
    if ((await status()).gestartet) return true;
    await warte(500);
  }
  return false;
}

// Per Startsymbol, wie es der TV-Launcher auch tut.
const starte = () => shell(`am start -W -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER -n ${APP}/.MainActivity`);

try {
  const alt = baue(version, join(tmp, 'a'));
  const neu = baue(naechste, join(tmp, 'b'));
  notiere(`Paket ${version}: SHA-256 ${alt.sha256}`);
  notiere(`Paket ${naechste}: SHA-256 ${neu.sha256}`);

  if ((await status()).installiert) entferne();
  pruefe('Ausgangszustand: App nicht installiert', !(await status()).installiert);
  pruefe('Gerät meldet TV-Oberfläche', geraet.tv);

  let r = cli(['installieren', '--paket', alt.datei], 'ja');
  pruefe('ohne genaue Bestätigung keine Installation', r.status !== 0 && !(await status()).installiert, r.stdout);

  const kaputt = join(tmp, 'kaputt.apk');
  const original = liesPaket(alt.datei);
  const veraendert = Buffer.from(original.daten);
  veraendert[100] ^= 1;
  writeFileSync(kaputt, veraendert);
  writeFileSync(`${kaputt}.manifest.json`, original.manifest);
  writeFileSync(`${kaputt}.manifest.sig`, original.signatur);
  r = installiere({ datei: kaputt, version: alt.version });
  pruefe('verändertes Paket abgewiesen', r.status !== 0 && r.stdout.includes('Prüfsumme') && !(await status()).installiert, r.stdout);

  r = installiere(alt);
  pruefe('Installation über den Programmeinstieg', r.status === 0 && r.stdout.includes('INSTALLIERT'), r.stdout + r.stderr);
  pruefe('Ergebnis ist als Simulation gekennzeichnet', r.stdout.includes('SIMULATION. Kein Nachweis'), r.stdout);
  let s = await status();
  pruefe('installierte Version stimmt', s.installiert && s.version === versionscode(version), JSON.stringify(s));
  pruefe('App läuft nach der Installation im Vordergrund', s.gestartet, JSON.stringify(s));

  // monkey sucht wie ein Launcher per queryIntentActivities. "am start" verlangt zusätzlich
  // CATEGORY_DEFAULT und "cmd package" gibt es erst ab API 24.
  const suche = (kategorie) => shell(`monkey -p ${APP} -c android.intent.category.${kategorie} 1 2>&1`);
  const angemeldet = await suche('LEANBACK_LAUNCHER');
  pruefe('App ist beim TV-Launcher angemeldet', angemeldet.includes('Events injected: 1'), angemeldet);
  const gegenprobe = await suche('APP_MUSIC');
  pruefe('Gegenprobe: fremde Kategorie findet die App nicht', gegenprobe.includes('No activities found'), gegenprobe);
  const ersterStart = await starte();
  const ersterBeginn = Date.now();

  const erster = await bisBildschirm((b) => Boolean(b.fokus), 40);
  notiere(`INFO  Erststart: ${erster.fokus ? `Fokus nach ${Date.now() - ersterBeginn} ms` : `kein Fokus nach ${Date.now() - ersterBeginn} ms`}, ` +
    `Abfragen ohne Baum ${erster.ohneErgebnis}${erster.keinErgebnis ? ' (letzte ohne Ergebnis)' : ''}, ` +
    `Systemlaufzeit ${(await shell('cat /proc/uptime')).split(' ')[0]} s, am start: ${ersterStart.replace(/\s+/g, ' ').slice(0, 160)}`);
  if (!erster.fokus) {
    notiere(`INFO  Erststart-Diagnose: uiautomator ${JSON.stringify(dumpProtokoll)}`);
    notiere(`INFO  Erststart-Fenster: ${(await shell('dumpsys window windows | grep -E "mCurrentFocus|mFocusedApp"')).replace(/\s+/g, ' ').slice(0, 300)}`);
    notiere(`INFO  Erststart-Last: ${(await shell('cat /proc/loadavg')).trim()}`);
  }
  let sprache = erster.texte.includes(kern.texte.de.einstellungen) ? 'de' : 'en';
  let t = kern.texte[sprache];
  pruefe('Startbildschirm mit fünf Bereichen', Array.from(kern.bereiche).every((x) => erster.texte.includes(t[x])), erster.texte);
  pruefe('Markierung steht auf dem ersten Bereich', erster.fokus === t.apps, erster.fokus);
  const namen = Array.from(kern.bereiche, (x) => t[x]);
  const breiten = (erster.knoten ?? []).filter((k) => namen.includes(k.text) && k.rand).map((k) => k.rand[2] - k.rand[0]);
  // WebView meldet Kanten auf ganze CSS-Pixel gerundet, das sind bis zu Dichte/160 Gerätepixel.
  const rundung = Math.max(1, Math.ceil(Number(/(\d+)\s*$/.exec((await shell('wm density')).trim())?.[1] ?? 160) / 160));
  pruefe(`alle Kacheln gleich breit (Messgenauigkeit ${rundung} px)`,
    breiten.length === 5 && Math.max(...breiten) - Math.min(...breiten) <= rundung, breiten);
  await foto('01-start');

  await druecke('rechts');
  await erwarte('Taste rechts', (b) => b.fokus === t.medien);
  await druecke('rechts');
  await erwarte('Taste rechts, zweite Stelle', (b) => b.fokus === t.netzwerk);
  await druecke('links');
  await erwarte('Taste links', (b) => b.fokus === t.medien);
  await druecke('runter');
  await erwarte('Taste runter', (b) => b.fokus === t.einstellungen);
  await druecke('hoch');
  await erwarte('Taste hoch', (b) => b.fokus === t.medien);

  await druecke('ok');
  if (geraet.sdk >= 23) {
    await erwarte('OK öffnet Medien, ohne Erlaubnis nur die Bitte um Zugriff', (b) => b.fokus === t.zugriff);
  }
  await druecke('zurueck');
  await erwarte('Zurück führt zum Start mit alter Markierung', (b) => b.fokus === t.medien);

  await druecke('links', 'ok');
  const apps = await erwarte('Apps zeigt installierte TV-Apps', (b) => Boolean(b.fokus) && !b.texte.includes(t.medien));
  await foto('02-apps');
  if (apps.fokus) {
    // Harmlos und gleichbleibend: Systemeinstellungen, sonst die einzige bzw. erste App.
    const namen = apps.kacheln;
    const index = Math.max(0, namen.findIndex((x) => x === 'Settings' || x === 'Einstellungen'));
    await druecke(...Array(Math.floor(index / 3)).fill('runter'), ...Array(index % 3).fill('rechts'));
    await erwarte('Zielkachel in der App-Liste markiert', (b) => b.fokus === namen[index]);
    apps.fokus = namen[index];
    await druecke('ok');
    // Bei Apps ohne eigene Oberfläche im Dump bleibt das UI leer, deshalb zählt der Vordergrund.
    let fremd = false;
    for (let i = 0; i < 20 && !fremd; i += 1) {
      await warte(1000);
      fremd = !(await status()).gestartet;
    }
    pruefe('OK startet eine andere App', fremd);
    await starte();
    await erwarte('zurück aus der anderen App, Markierung erhalten', (b) => b.fokus === apps.fokus, 30);
  }
  await druecke('zurueck');
  await erwarte('Zurück aus Apps', (b) => b.fokus === t.apps && b.texte.includes(t.medien));

  await druecke('rechts', 'rechts', 'ok');
  await erwarte('Netzwerk zeigt echten Zustand', (b) => b.fokus.startsWith(`${t.verbunden}: `));
  await foto('03-netzwerk');
  await druecke('zurueck', 'links', 'links', 'runter', 'ok');
  await erwarte('Updates zeigt installierte Version', (b) => b.texte.includes(`TV-SMARTTV ${version}`));
  await druecke('zurueck', 'rechts', 'ok');
  await erwarte('Einstellungen öffnen', (b) => b.fokus === t.sprache);

  const sprachen = Array.from(kern.sprachen);
  const naechsteSprache = () => sprachen[(sprachen.indexOf(sprache) + 1) % sprachen.length];
  for (let i = 0; i <= sprachen.length; i += 1) {
    await druecke('ok');
    sprache = naechsteSprache();
    t = kern.texte[sprache];
    await erwarte(`Sprache ${sprache}`, (b) => b.fokus === t.sprache);
  }
  await druecke('rechts', 'ok');
  await erwarte('Schriftgröße umschalten', (b) => b.fokus === t.gross);
  await foto('04-einstellungen');
  await druecke('rechts');
  await erwarte('Systemart nennt die App', (b) => b.fokus === t.systemart && b.texte.some((x) => x.includes(t.systemart_info)));
  await foto('04b-systemart');
  await druecke('ok');
  await erwarte('Systemart ist nur Auskunft', (b) => b.fokus === t.systemart);
  await druecke('links');
  await erwarte('zurück auf Schriftgröße, unverändert', (b) => b.fokus === t.gross);

  await druecke('zurueck', 'zurueck');
  await warte(2500);
  pruefe('Zurück am Start schließt die App', !(await status()).gestartet);

  await starte();
  await erwarte('erneut öffnen, Sprache ist gespeichert', (b) => b.fokus === t.apps, 30);
  for (let n = 2; n <= 8; n += 1) {
    await druecke('zurueck');
    await warte(2500);
    pruefe(`Zurück verlässt die App (${n}/8)`, !(await status()).gestartet);
    await starte();
    await erwarte(`erneut öffnen mit vollständigem Baum (${n}/8)`,
      (b) => b.fokus === t.apps && Array.from(kern.bereiche).every((x) => b.texte.includes(t[x])), 30);
  }
  await shell(`am force-stop ${APP}`);
  await starte();
  await erwarte('Kaltstart nach Prozessende', (b) => b.fokus === t.apps, 30);
  await foto('05-neu-geoeffnet');

  r = installiere(neu);
  pruefe('Installieren ersetzt keine vorhandene App', r.status !== 0 && (await status()).version === alt.version, r.stdout);
  r = aktualisiere(neu);
  pruefe('Update über den Programmeinstieg', r.status === 0 && r.stdout.includes('AKTUALISIERT'), r.stdout + r.stderr);
  s = await status();
  pruefe('neue Version installiert', s.version === versionscode(naechste), JSON.stringify(s));
  await erwarte('Einstellungen überleben das Update', (b) => b.texte.includes(t.einstellungen), 30);
  await druecke('runter', 'ok');
  await erwarte('App zeigt die neue Version', (b) => b.texte.includes(`TV-SMARTTV ${naechste}`));
  await foto('06-nach-update');

  r = aktualisiere(alt);
  pruefe('Downgrade abgewiesen', r.status !== 0 && r.stdout.includes('Downgrade') && (await status()).version === neu.version, r.stdout);

  // ---- 0.5: Update von der echten Vorversion, Medien, nativer Rückfall
  const vorher = join(WURZEL, 'dist', 'androidtv', 'tv-smarttv-androidtv-0.4.0.apk');
  entferne();
  r = installiere({ datei: vorher, version: 400 });
  pruefe('echte Vorversion 0.4.0 installiert', r.status === 0 && (await status()).version === 400, r.stdout + r.stderr);
  const alterStart = await bisBildschirm((b) => Boolean(b.fokus), 30);
  const altDeutsch = alterStart.fokus === kern.texte.de.apps && alterStart.texte.includes(kern.texte.de.einstellungen);
  await druecke('rechts', 'runter', 'ok', 'ok');
  // 0.4.0 kannte nur Deutsch und Englisch.
  const gewaehlt = kern.texte[altDeutsch ? 'en' : 'de'];
  await erwarte('Sprache in 0.4.0 umgestellt', (b) => b.fokus === gewaehlt.sprache);
  r = aktualisiere(alt);
  pruefe('Update von echter 0.4.0 auf diese Version', r.status === 0 && (await status()).version === alt.version, r.stdout + r.stderr);
  await erwarte('Einstellung aus 0.4.0 bleibt erhalten', (b) => b.texte.includes(gewaehlt.einstellungen), 30);
  t = gewaehlt;

  const vorherig = { datei: join(WURZEL, 'dist', 'androidtv', 'tv-smarttv-androidtv-0.5.0.apk'), version: 500 };
  entferne();
  r = installiere(vorherig);
  pruefe('echte Vorversion 0.5.0 installiert', r.status === 0 && (await status()).version === 500, r.stdout + r.stderr);
  r = aktualisiere(alt);
  pruefe('Update von echter 0.5.0 auf diese Version', r.status === 0 && (await status()).version === alt.version, r.stdout + r.stderr);
  await erwarte('App läuft nach dem Update von 0.5.0', (b) => Boolean(b.fokus), 30);

  // Seit 0.7.0 zusätzlich: Update von der echten 0.6.0.
  const vor06 = { datei: join(WURZEL, 'dist', 'androidtv', 'tv-smarttv-androidtv-0.6.0.apk'), version: 600 };
  entferne();
  r = installiere(vor06);
  pruefe('echte Vorversion 0.6.0 installiert', r.status === 0 && (await status()).version === 600, r.stdout + r.stderr);
  r = aktualisiere(alt);
  pruefe('Update von echter 0.6.0 auf diese Version', r.status === 0 && (await status()).version === alt.version, r.stdout + r.stderr);
  const frisch = await erwarte('App läuft nach dem Update von 0.6.0', (b) => Boolean(b.fokus), 30);
  t = frisch.texte.includes(kern.texte.de.einstellungen) ? kern.texte.de : kern.texte.en;

  const TESTMEDIEN = [
    ['tvs-video.mp4', '/sdcard/Movies', readFileSync(join(WURZEL, 'test', 'medien', 'testvideo.mp4')), 'video'],
    ['tvs-ton.wav', '/sdcard/Music', testton(), 'musik'],
    ['tvs-bild.png', '/sdcard/Pictures', readFileSync(join(WURZEL, 'apps', 'androidtv', 'res', 'drawable-xhdpi', 'banner.png')), 'bild'],
  ];
  for (const [name, ordner, daten] of TESTMEDIEN) {
    writeFileSync(join(tmp, name), daten);
    await shell(`mkdir -p ${ordner}`);
    await adb(['-s', ziel, 'push', join(tmp, name), `${ordner}/${name}`]);
    await shell(`am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file://${ordner}/${name}`);
  }
  if (geraet.sdk >= 23) {
    // Die Erlaubnis kommt per adb: der Test tippt nicht in fremde Systemdialoge.
    const rechte = geraet.sdk >= 33 ? ['READ_MEDIA_VIDEO', 'READ_MEDIA_AUDIO', 'READ_MEDIA_IMAGES'] : ['READ_EXTERNAL_STORAGE'];
    for (const recht of rechte) await shell(`pm grant ${APP} android.permission.${recht}`);
  }
  await warte(3000);
  await shell(`am force-stop ${APP}`);
  await starte();
  await erwarte('Start vor dem Medientest', (b) => b.fokus === t.apps, 30);

  for (const [name, , , art] of TESTMEDIEN) {
    await druecke('rechts', 'ok');
    const liste = await erwarte(`Medienbibliothek enthält ${name}`, (b) => b.kacheln.includes(name));
    const index = liste.kacheln.indexOf(name);
    if (index >= 0) {
      await waehleKachel(liste.kacheln, index);
      await shell('logcat -c');
      await druecke('ok');
      let spielt = false;
      for (let i = 0; i < 25 && !spielt; i += 1) {
        await warte(700);
        spielt = (await shell('logcat -d -s TVSMARTTV:I')).includes(`Medium bereit: ${art}`);
      }
      pruefe(`Wiedergabe ${art} im eigenen Spieler`, spielt);
      if (art === 'video') await foto('09-video');
      pruefe(`Spieler ${art} bleibt im Vordergrund`, await inApp());
      await druecke('zurueck');
      await erwarte(`Zurück aus dem Spieler (${art})`, (b) => b.fokus === name);
      if (art === 'bild') await foto('10-medien');
    }
    await druecke('zurueck');
    await erwarte('zurück am Start', (b) => b.fokus === t.medien);
    await druecke('links');
  }

  // 0.6: Programmtasten in einer Liste mit zwei Blättern.
  const weitere = Array.from({ length: 10 }, (_, i) => `tvs-seite-${i}.png`);
  for (const name of weitere) {
    await adb(['-s', ziel, 'push', join(tmp, 'tvs-bild.png'), `/sdcard/Pictures/${name}`]);
    await shell(`am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/${name}`);
  }
  await warte(3000);
  await druecke('rechts', 'ok');
  const blatt1 = await erwarte('lange Medienliste', (b) => b.kacheln.length >= 9 && Boolean(b.fokus));
  await druecke('seite_vor');
  await erwarte('Programm runter blättert vor', (b) => Boolean(b.fokus) && b.fokus !== blatt1.fokus && !blatt1.kacheln.includes(b.fokus));
  await druecke('seite_zurueck');
  await erwarte('Programm hoch blättert zurück', (b) => b.fokus === blatt1.fokus);
  await druecke('zurueck');
  await erwarte('zurück nach dem Blättern', (b) => b.fokus === t.medien);
  for (const name of weitere) {
    await shell(`rm -f /sdcard/Pictures/${name}; am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/${name}`);
  }

  await shell('logcat -c');
  await shell(`am force-stop ${APP}`);
  const startAusgabe = await starte();
  const kaltWeb = /TotalTime: (\d+)/.exec(startAusgabe)?.[1];
  if (!kaltWeb) notiere(`INFO  am start -W ohne TotalTime: ${startAusgabe.replace(/\s+/g, ' ').slice(0, 300)}`);
  await warte(3000);
  pruefe('Standard ist die gemeinsame Web-Runtime', (await shell('logcat -d -s TVSMARTTV:I')).includes('WebOberflaeche'));
  const speicherWeb = /TOTAL(?: PSS:)?\s+(\d+)/.exec(await shell(`dumpsys meminfo ${APP}`))?.[1];

  await shell('logcat -c');
  await shell(`am force-stop ${APP}`);
  const kaltNativ = /TotalTime: (\d+)/.exec(await shell(`am start -W -n ${APP}/.MainActivity --es oberflaeche nativ`))?.[1];
  await warte(2000);
  pruefe('nativer Rückfall lässt sich nutzen', (await shell('logcat -d -s TVSMARTTV:I')).includes('NativeOberflaeche'));
  const nativ = await erwarte('nativer Rückfall zeigt dieselben Bereiche',
    (b) => b.fokus === t.apps && Array.from(kern.bereiche).every((x) => b.texte.includes(t[x])));
  const nativBreiten = (nativ.knoten ?? [])
    .filter((k) => Array.from(kern.bereiche, (x) => t[x]).includes(k.text) && k.rand)
    .map((k) => k.rand[2] - k.rand[0]);
  pruefe('nativer Rückfall: Kacheln gleich breit',
    nativBreiten.length === 5 && Math.max(...nativBreiten) - Math.min(...nativBreiten) <= 1, nativBreiten);
  await druecke('rechts', 'runter', 'ok');
  await erwarte('nativer Rückfall: Fernbedienung', (b) => b.fokus === t.sprache);
  await foto('11-nativer-rueckfall');
  const speicherNativ = /TOTAL(?: PSS:)?\s+(\d+)/.exec(await shell(`dumpsys meminfo ${APP}`))?.[1];
  notiere(`INFO  Kaltstart Web ${kaltWeb} ms, nativ ${kaltNativ} ms. Speicher (PSS) Web ${speicherWeb} KB, nativ ${speicherNativ} KB`);

  for (const [name, ordner] of TESTMEDIEN) {
    await shell(`rm -f ${ordner}/${name}; am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file://${ordner}/${name}`);
  }

  // Rollback mit echtem Android, aber erzwungener gescheiterter Nachprüfung.
  entferne();
  const paket = readFileSync(alt.datei);
  const leer = await installer.sichere({ ziel });
  await installer.installiere({ ziel, paket });
  await installer.stelleWiederHer({ ziel }, leer);
  pruefe('Rückweg einer Erstinstallation stellt Ausgangszustand her', await installer.pruefeWiederherstellung({ ziel }, leer));

  await installer.installiere({ ziel, paket });
  const gesichert = await installer.sichere({ ziel });
  await installer.installiere({ ziel, paket: readFileSync(neu.datei) });
  try {
    await installer.stelleWiederHer({ ziel }, gesichert);
    pruefe('Rückweg eines Updates stellt alte APK her', await installer.pruefeWiederherstellung({ ziel }, gesichert));
  } catch (e) {
    const ehrlich = /DOWNGRADE/.test(e.message) && (await status()).version === neu.version;
    pruefe('Android verweigert Downgrade: Fehler gemeldet, nichts gelöscht', ehrlich, e.message);
    notiere(`INFO  Update-Rückweg hier nur manuell: ${e.message}`);
  }

  r = entferne();
  pruefe('Deinstallation über den Programmeinstieg', r.status === 0 && r.stdout.includes('ENTFERNT'), r.stdout + r.stderr);
  pruefe('App ist entfernt', !(await status()).installiert);

  r = installiere(alt);
  pruefe('Neuinstallation nach Deinstallation', r.status === 0 && (await status()).installiert, r.stdout + r.stderr);
  await erwarte('Neuinstallation beginnt ohne alte Einstellungen', (b) => b.fokus === kern.texte.en.apps || b.fokus === kern.texte.de.apps, 30);
} catch (e) {
  pruefe('Ablauf ohne Ausnahme', false, e.stack);
} finally {
  rmSync(tmp, { recursive: true, force: true });
  notiere(`INFO  uiautomator: ${dumpStatistik.aufrufe} Aufrufe, ${dumpStatistik.ohneBaum} ohne Baum ${JSON.stringify(dumpStatistik.arten)}`);
  const summe = createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex');
  const bestanden = protokoll.filter((z) => z.startsWith('PASS')).length;
  protokoll.push('', `Ergebnis: ${bestanden} PASS, ${fehler} FAIL`, `Skript SHA-256: ${summe}`);
  writeFileSync(join(nachweis, 'protokoll.txt'), `${protokoll.join('\n')}\n`);
  console.log(`\nErgebnis: ${bestanden} PASS, ${fehler} FAIL`);
  process.exitCode = fehler ? 1 : 0;
}
