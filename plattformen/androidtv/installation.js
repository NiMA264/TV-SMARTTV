// Installer für Android TV / Google TV. Schreibt nur in nachgewiesene Emulatoren.
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adb, parseGeraete, verbindungsart } from './adb.js';
import { architekturen, eintraege } from './apk.js';

const APP = 'tvsmarttv.app';
const START = `${APP}/.MainActivity`;

export function erstelleInstaller({ fuehre = adb, warte = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  function pruefeZiel(ziel) {
    // Schützt auch davor, dass ein Ziel als adb-Schalter gelesen wird.
    if (typeof ziel !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:()[\] -]{0,127}$/.test(ziel)) throw new Error('Ungültiges Ziel');
    return ziel;
  }

  const geraet = (ziel, argumente, optionen) => fuehre(['-s', pruefeZiel(ziel), ...argumente], optionen);

  async function shell(ziel, befehl) {
    const r = await geraet(ziel, ['shell', befehl]);
    // Android vor 7 liefert keine Exit-Codes, Verbindungsfehler stehen aber auf stderr.
    if (r.code !== 0 && /^(error|adb):/m.test(r.stderr)) throw new Error(r.stderr.trim());
    return r.stdout.trim();
  }

  // Drei unabhängige Merkmale. Die Emulator-Konsole gibt es auf echter Hardware nicht.
  async function istEmulator(ziel) {
    if (verbindungsart(ziel) !== 'emulator') return false;
    const eigenschaften = await shell(ziel, 'getprop ro.kernel.qemu; getprop ro.boot.qemu');
    if (!eigenschaften.split('\n').includes('1')) return false;
    const konsole = await geraet(ziel, ['emu', 'avd', 'name']);
    const zeilen = konsole.stdout.trim().split('\n');
    return konsole.code === 0 && zeilen.length >= 2 && zeilen[zeilen.length - 1].trim() === 'OK';
  }

  async function nurEmulator(ziel) {
    if (!(await istEmulator(ziel))) throw new Error('Reale Hardware ist gesperrt');
  }

  async function identifiziere({ ziel }) {
    const namen = {
      marke: 'ro.product.manufacturer',
      modell: 'ro.product.model',
      board: 'ro.product.board',
      firmware: 'ro.build.fingerprint',
      sdk: 'ro.build.version.sdk',
      version: 'ro.build.version.release',
      abis: 'ro.product.cpu.abilist',
      abi: 'ro.product.cpu.abi',
      merkmale: 'ro.build.characteristics',
      serie: 'ro.serialno',
      start: 'sys.boot_completed',
    };
    const werte = new Map();
    for (const zeile of (await shell(ziel, 'getprop')).split('\n')) {
      const m = /^\[([^\]]+)\]: \[(.*)\]$/.exec(zeile);
      if (m) werte.set(m[1], m[2]);
    }
    const p = Object.fromEntries(Object.entries(namen).map(([k, name]) => [k, werte.get(name) ?? '']));
    const features = await shell(ziel, 'pm list features');
    const testumgebung = await istEmulator(ziel);
    return {
      marke: p.marke,
      modell: p.modell,
      board: p.board,
      firmware: p.firmware,
      version: p.version,
      sdk: Number(p.sdk) || 0,
      abis: (p.abis || p.abi).split(',').filter(Boolean),
      tv: /^feature:android\.(software\.leanback|hardware\.type\.television)\s*$/m.test(features),
      bereit: p.start === '1',
      testumgebung,
      // Die Seriennummer selbst wird nicht weitergegeben.
      kennung: p.firmware
        ? createHash('sha256').update([ziel, p.serie, p.firmware].join('|')).digest('hex').slice(0, 24)
        : '',
      // "Ist Android TV" sagt nichts darüber, ob es ein Fernseher, eine Box oder ein Stick ist.
      klasse: testumgebung ? 'emulator' : 'unbekannt',
    };
  }

  async function finde() {
    let liste;
    try {
      const r = await fuehre(['devices']);
      if (r.code !== 0) return { ziele: [], warnungen: [r.stderr.trim()] };
      liste = parseGeraete(r.stdout);
    } catch (e) {
      return { ziele: [], warnungen: [e.message] };
    }
    const ziele = [];
    for (const g of liste) {
      const emulator = g.verbindung === 'emulator' && g.zustand === 'device' && (await istEmulator(g.ziel).catch(() => false));
      ziele.push({ ...g, klasse: emulator ? 'emulator' : 'unbekannt', schreibzugriff: emulator ? 'testinstallation' : 'gesperrt' });
    }
    const warnungen = liste
      .filter((g) => g.zustand === 'unauthorized')
      .map((g) => `${g.ziel}: Debugging muss am Gerät bestätigt werden.`);
    return { ziele, warnungen };
  }

  async function installiertesPaket(ziel) {
    const ausgabe = await shell(ziel, `pm path ${APP}`);
    const zeilen = ausgabe.split('\n').filter(Boolean);
    if (!zeilen.length) return null;
    const pfad = /^package:(\/[A-Za-z0-9._/=~+-]+\.apk)$/.exec(zeilen[0])?.[1];
    if (zeilen.length !== 1 || !pfad) throw new Error('Installationszustand nicht eindeutig lesbar');
    return pfad;
  }

  async function version(ziel) {
    return Number(/versionCode=(\d+)/.exec(await shell(ziel, `dumpsys package ${APP}`))?.[1] ?? 0);
  }

  async function lies(ziel, pfad) {
    const dir = mkdtempSync(join(tmpdir(), 'tvsmart-apk-'));
    try {
      const datei = join(dir, 'base.apk');
      const r = await geraet(ziel, ['pull', pfad, datei], { timeout: 120000 });
      if (r.code !== 0) throw new Error(`APK nicht lesbar: ${r.stderr.trim()}`);
      return readFileSync(datei);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async function schreibe(ziel, apk, schalter) {
    const dir = mkdtempSync(join(tmpdir(), 'tvsmart-apk-'));
    try {
      const datei = join(dir, 'app.apk');
      writeFileSync(datei, apk);
      const r = await geraet(ziel, ['install', ...schalter, datei], { timeout: 180000 });
      const text = `${r.stdout}\n${r.stderr}`;
      if (!/^Success\s*$/m.test(text)) {
        throw new Error(/Failure \[[^\]]+\]|INSTALL_[A-Z_]+/.exec(text)?.[0] ?? `Installation fehlgeschlagen: ${text.trim().slice(-200)}`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async function deinstalliere(ziel) {
    const r = await geraet(ziel, ['uninstall', APP], { timeout: 90000 });
    if (!/^Success\s*$/m.test(r.stdout)) throw new Error(`Deinstallation fehlgeschlagen: ${`${r.stdout}${r.stderr}`.trim()}`);
  }

  async function imVordergrund(ziel) {
    const text = await shell(ziel, 'dumpsys activity activities');
    return text
      .split('\n')
      .some((z) => /mResumedActivity|topResumedActivity|mFocusedActivity/.test(z) && z.includes(`${APP}/`));
  }

  async function status({ ziel }) {
    if (!(await installiertesPaket(ziel))) return { app: APP, installiert: false, version: null, gestartet: false };
    return { app: APP, installiert: true, version: await version(ziel), gestartet: await imVordergrund(ziel) };
  }

  return {
    app: APP,
    faehigkeiten: ['installieren', 'aktualisieren', 'entfernen'],
    grenzen: [
      'Schreibt nur in Emulatoren, reale Geräte bleiben gesperrt.',
      'Per USB angeschlossene Geräte spricht adb in diesem Projekt gar nicht an.',
      'Installiert eine App. Betriebssystem und Original-Startbildschirm bleiben unverändert.',
      'ADB verlangt Entwickleroptionen und eine Bestätigung am Gerät. Manche Hersteller sperren beides.',
      'Ob ein Gerät Fernseher, Box oder Stick ist, lässt sich über ADB nicht feststellen.',
      'App-Daten werden nicht gesichert. Android verweigert Downgrades teilweise.',
      'Verbindungen zu Netzwerkgeräten stellt der Adapter nicht selbst her.',
    ],
    finde,
    identifiziere,
    status,

    async kompatibel({ ziel, geraet: g, manifest, paket, aktion }) {
      const s = [];
      if (!g.bereit) s.push('Gerät ist noch nicht fertig gestartet');
      const vorhanden = await installiertesPaket(ziel);
      if (aktion === 'entfernen') {
        if (!vorhanden) s.push('App ist nicht installiert');
        return s;
      }
      if (!g.tv) s.push('Gerät meldet keine TV-Oberfläche (Leanback)');
      if (manifest.app !== APP) s.push('Paket gehört nicht zu dieser App');
      if (!Number.isSafeInteger(manifest.min_sdk)) s.push('Manifest ohne Mindestversion');
      else if (g.sdk < manifest.min_sdk) s.push(`Android API ${g.sdk || 'unbekannt'} ist zu alt, benötigt ist ${manifest.min_sdk}`);
      try {
        const namen = eintraege(paket);
        if (!namen.includes('AndroidManifest.xml')) s.push('Paket ist keine Android-App');
        const benoetigt = architekturen(namen);
        if (benoetigt.length && !benoetigt.some((a) => g.abis.includes(a))) {
          s.push(`CPU-Architektur passt nicht: Paket ${benoetigt.join(', ')}, Gerät ${g.abis.join(', ') || 'unbekannt'}`);
        }
      } catch (e) {
        s.push(e.message);
      }
      if (vorhanden) {
        const alt = await version(ziel);
        if (alt > manifest.version) s.push(`Installiert ist die neuere Version ${alt}, Downgrade gesperrt`);
      }
      return s;
    },

    async plane({ manifest, aktion }) {
      const vorhanden = aktion !== 'installieren';
      if (aktion === 'entfernen') {
        return {
          schritte: ['Installierte APK sichern', `${APP} deinstallieren`, 'Entfernung nachprüfen'],
          wiederherstellung: 'Bei einem Fehler wird die gesicherte APK erneut installiert. App-Daten gehen beim Entfernen verloren.',
        };
      }
      return {
        schritte: [
          vorhanden ? 'Installierte APK sichern' : 'Festhalten, dass die App nicht installiert ist',
          `${vorhanden ? 'Update' : 'Installation'} auf Version ${manifest.version} per ADB`,
          'APK vom Gerät zurücklesen und vergleichen',
          'App starten und Vordergrund prüfen',
        ],
        wiederherstellung: vorhanden
          ? 'Vorherige APK zurückspielen. Verweigert Android das Downgrade, wird nichts gelöscht: dann manuell deinstallieren und die alte Version installieren, dabei gehen App-Einstellungen verloren.'
          : 'App deinstallieren, der Ausgangszustand ist damit vollständig wiederhergestellt.',
      };
    },

    async sichere({ ziel }) {
      await nurEmulator(ziel);
      const pfad = await installiertesPaket(ziel);
      if (!pfad) return { verifiziert: true, vorhanden: false };
      const apk = await lies(ziel, pfad);
      return { verifiziert: eintraege(apk).includes('AndroidManifest.xml'), vorhanden: true, apk };
    },

    async installiere({ ziel, paket }) {
      await nurEmulator(ziel);
      await schreibe(ziel, paket, ['-r']);
    },

    async pruefe({ ziel, paket, manifest }) {
      const pfad = await installiertesPaket(ziel);
      if (!pfad || !paket.equals(await lies(ziel, pfad))) return false;
      if ((await version(ziel)) !== manifest.version) return false;
      const start = await shell(ziel, `am start -W -n ${START}`);
      if (/^Error|Exception/m.test(start)) return false;
      for (let versuch = 0; versuch < 20; versuch += 1) {
        if (await imVordergrund(ziel)) return true;
        await warte(500);
      }
      return false;
    },

    async entferne({ ziel }) {
      await nurEmulator(ziel);
      await deinstalliere(ziel);
    },

    async pruefeEntfernt({ ziel }) {
      return (await installiertesPaket(ziel)) === null;
    },

    async stelleWiederHer({ ziel }, sicherung) {
      await nurEmulator(ziel);
      const pfad = await installiertesPaket(ziel);
      if (!sicherung.vorhanden) {
        if (pfad) await deinstalliere(ziel);
        return;
      }
      if (pfad && sicherung.apk.equals(await lies(ziel, pfad))) return;
      // Bewusst kein automatisches Deinstallieren: das würde App-Daten löschen.
      await schreibe(ziel, sicherung.apk, ['-r', '-d']);
    },

    async pruefeWiederherstellung({ ziel }, sicherung) {
      const pfad = await installiertesPaket(ziel);
      if (!sicherung.vorhanden) return pfad === null;
      return pfad !== null && sicherung.apk.equals(await lies(ziel, pfad));
    },
  };
}

export default erstelleInstaller();
