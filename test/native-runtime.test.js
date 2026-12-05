import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { WURZEL } from '../src/kern/katalog.js';
import { erzeugeTexte, versionscode, werkzeuge } from '../werkzeuge/android-bauen.mjs';
import { liesZip, schreibeZip } from '../werkzeuge/zip.mjs';
import { tempordner } from './hilfen.js';

let w = null;
try {
  w = werkzeuge();
} catch {
  // Ohne JDK wird der Vergleich als übersprungen gemeldet.
}

const TASTEN = ['links', 'rechts', 'hoch', 'runter', 'ok', 'zurueck', 'seite_vor', 'seite_zurueck'];
// Verfügbar, leer, Fehler und nicht vorhanden: alle vier Fälle der Runtime.
const PROBE = `package tvsmarttv.app;
import java.util.*;
public class Probe {
  public static void main(String[] a) throws Exception {
    Kern.Host host = new Kern.Host() {
      public List<Kern.Eintrag> liste(String s) throws Exception {
        List<Kern.Eintrag> l = new ArrayList<Kern.Eintrag>();
        if (s.equals("apps")) { for (int i = 0; i < 12; i++) l.add(new Kern.Eintrag("a" + i, "App " + i)); return l; }
        if (s.equals("netzwerk")) return l;
        if (s.equals("updates")) throw new Exception();
        return null;
      }
      public void starte(String s, Kern.Eintrag e) throws Exception { if (e.id.equals("a3")) throw new Exception(); }
      public void beende() { }
    };
    Kern k = new Kern(host, "de", false);
    StringBuilder aus = new StringBuilder();
    for (String t : new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get(a[0])), "UTF-8").split(",")) {
      k.druecke(t);
      aus.append(k.seite + "|" + k.fokus + "|" + k.sprache + "|" + k.gross + "|" + k.meldung);
      for (Kern.Eintrag e : k.eintraege) aus.append("|" + e.titel + "~" + e.detail);
      aus.append("\\n");
    }
    System.out.write(aus.toString().getBytes("UTF-8"));
    System.out.flush();
  }
}
`;

test('Java- und Web-Runtime verhalten sich bei 5.000 Tasten gleich', { skip: w ? false : 'JDK fehlt' }, (t) => {
  const dir = tempordner(t);
  mkdirSync(join(dir, 'k'));
  writeFileSync(join(dir, 'Texte.java'), erzeugeTexte());
  writeFileSync(join(dir, 'Probe.java'), PROBE);
  execFileSync(w.javac, [
    '-encoding', 'UTF-8', '-d', join(dir, 'k'),
    join(WURZEL, 'apps/androidtv/java/tvsmarttv/app/Kern.java'), join(dir, 'Texte.java'), join(dir, 'Probe.java'),
  ]);

  let x = 11;
  const folge = Array.from({ length: 5000 }, () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return TASTEN[(x >>> 16) % TASTEN.length];
  });
  writeFileSync(join(dir, 'tasten.txt'), folge.join());
  const java = execFileSync(w.java, ['-cp', join(dir, 'k'), 'tvsmarttv.app.Probe', join(dir, 'tasten.txt')], {
    encoding: 'utf8', maxBuffer: 16 * 1024 ** 2,
  }).trimEnd().split('\n');

  const kern = vm.runInNewContext(`${readFileSync(join(WURZEL, 'runtime/kern.js'), 'utf8')};TVS_KERN`);
  const app = kern.erstelle({
    apps: () => Array.from({ length: 12 }, (_, i) => ({ id: `a${i}`, titel: `App ${i}` })),
    netzwerk: () => [],
    updates: () => { throw new Error('x'); },
    starte: (seite, e) => { if (e.id === 'a3') throw new Error('x'); },
    beenden: () => {},
  }, 'de');

  const seiten = new Set();
  folge.forEach((taste, i) => {
    app.druecke(taste);
    const z = app.zustand;
    seiten.add(z.seite);
    const js = [z.seite, z.fokus, z.sprache, z.gross, z.meldung, ...Array.from(z.eintraege, (e) => `${e.titel}~${e.detail ?? ''}`)].join('|');
    assert.equal(java[i], js, `Taste ${i}: ${taste}`);
  });
  assert.equal(seiten.size, 6, 'alle Seiten wurden besucht');
});

test('ZIP ist unabhängig von der Reihenfolge bytegleich', () => {
  const a = { name: 'a', daten: Buffer.from('eins'), ungepackt: true };
  const b = { name: 'b', daten: Buffer.alloc(500, 7), ungepackt: false };
  const zip = schreibeZip([b, a]);
  assert.deepEqual(zip, schreibeZip([a, b]));
  assert.deepEqual(liesZip(zip), [a, b]);
});

test('Versionscode steigt mit der Version', () => {
  assert.equal(versionscode('0.4.0'), 400);
  assert.ok(versionscode('1.0.0') > versionscode('0.99.99'));
  assert.throws(() => versionscode('0.4'));
});

test('App verlangt keine weitreichenden Rechte', () => {
  const m = readFileSync(join(WURZEL, 'apps/androidtv/AndroidManifest.xml'), 'utf8');
  const rechte = [...m.matchAll(/<uses-permission android:name="([^"]+)"/g)].map((x) => x[1]);
  // Seit 0.5: vier reine Leserechte für die Medienbibliothek, weiterhin kein Internet und kein Vollzugriff.
  assert.deepEqual(rechte, [
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.READ_MEDIA_VIDEO',
    'android.permission.READ_MEDIA_AUDIO',
    'android.permission.READ_MEDIA_IMAGES',
  ]);
  assert.doesNotMatch(m, /permission\.(INTERNET|MANAGE_EXTERNAL_STORAGE|QUERY_ALL_PACKAGES|WRITE_|REQUEST_INSTALL_PACKAGES)"/);
});
