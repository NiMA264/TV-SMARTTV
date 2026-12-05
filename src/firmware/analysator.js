// Firmwareanalysator, ausschließlich lesend: nichts schreiben, ausführen, entpacken oder entschlüsseln.
// Formatwissen liegt in formate/<id>.js, Merkmale und Klassen in data/. Hier steht keines.
//
// Jeder Befund trägt seine Güte:
//   pruefsumme  eine im Format definierte Prüfsumme stimmt
//   struktur    mehrere Felder sind in sich stimmig
//   hinweis     Textfund, kein Nachweis
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { analysiereDateien } from '../erkennung/dateien.js';
import { WURZEL } from '../kern/katalog.js';
import { hardwarematrix, ladeHardware } from '../hardware/matrix.js';
import { einzeilig } from '../kern/text.js';
import { oeffne } from './leser.js';

export const BEREICHE = {
  soc: 'SoC und Mainboard',
  bootloader: 'Bootloader',
  format: 'Firmwareformat',
  betriebssystem: 'Betriebssystem',
  architektur: 'Prozessorarchitektur',
  flash: 'Flashspeicher',
  ram: 'Arbeitsspeicher',
  signatur: 'Signatur und Verschlüsselung',
  update: 'Updateverfahren',
  netzwerk: 'Netzwerk',
  eingabe: 'Eingabetreiber',
  grafik: 'Grafiktreiber',
  wiederherstellung: 'Wiederherstellung',
  medien: 'Ton und Videodecoder',
  anzeige: 'Panel und Hintergrundlicht',
  energie: 'Standby',
};
const RANG = { pruefsumme: 0, struktur: 1, hinweis: 2 };
const MAX_JE_FORMAT = 10000;
const MAX_KANDIDATEN = 100000;
const UEBERLAPP = 256;

export async function ladeFormate(ordner = join(WURZEL, 'formate')) {
  const formate = [];
  const fehler = [];
  if (!existsSync(ordner)) return { formate, fehler: ['Keine Formatmodule gefunden'] };
  for (const datei of readdirSync(ordner).filter((f) => f.endsWith('.js')).sort()) {
    try {
      const f = (await import(pathToFileURL(join(ordner, datei)).href)).default;
      const gueltig = f?.id && f.name && f.quelle && typeof f.pruefe === 'function' && f.magie?.length &&
        f.magie.every((m) => Buffer.isBuffer(m) && m.length >= 4);
      if (!gueltig) throw new Error('Schnittstelle unvollständig');
      formate.push(f);
    } catch (e) {
      fehler.push(`${datei}: ${e.message}`);
    }
  }
  return { formate, fehler };
}

function suche(leser, formate) {
  const funde = [];
  const anzahl = new Map();
  const gesehen = new Set();
  const warnungen = new Set();
  let kandidaten = 0;

  let rest = Buffer.alloc(0);
  for (const { ab, b } of leser.bloecke()) {
    const fenster = Buffer.concat([rest, b]);
    const start = ab - rest.length;
    for (const f of formate) {
      for (const magie of f.magie) {
        for (let i = fenster.indexOf(magie); i >= 0; i = fenster.indexOf(magie, i + 1)) {
          // versatz: wo die Magie innerhalb der Struktur steht.
          const beginn = start + i - (f.versatz ?? 0);
          const key = `${f.id}@${beginn}`;
          if (beginn < 0 || gesehen.has(key)) continue;
          kandidaten += 1;
          if (kandidaten > MAX_KANDIDATEN || (anzahl.get(f.id) ?? 0) >= MAX_JE_FORMAT) {
            warnungen.add(`${f.name}: Suchgrenze erreicht, Ergebnis unvollständig`);
            break;
          }
          gesehen.add(key);
          let r = null;
          try {
            r = f.pruefe(leser, beginn);
          } catch (e) {
            warnungen.add(`${f.name}: Prüfung abgebrochen (${einzeilig(e.message, 80)})`);
          }
          if (!r) continue;
          anzahl.set(f.id, (anzahl.get(f.id) ?? 0) + 1);
          funde.push({ format: f.id, name: f.name, quelle: f.quelle, ab: beginn, ...r });
        }
      }
    }
    rest = fenster.subarray(Math.max(0, fenster.length - UEBERLAPP));
  }
  return { funde, warnungen: [...warnungen] };
}

// Wiederholte Blockköpfe (etwa je Flashblock einer) zu einem Befund zusammenfassen.
function fasseZusammen(funde) {
  const aus = [];
  const gruppen = new Map();
  for (const f of [...funde].sort((a, b) => a.ab - b.ab)) {
    if (!f.gruppe) {
      aus.push(f);
      continue;
    }
    const key = `${f.format}|${f.gruppe}|${f.guete}`;
    if (gruppen.has(key)) {
      const g = gruppen.get(key);
      g.wiederholungen += 1;
      g.abstand ??= f.ab - g.ab;
    } else {
      const g = { ...f, wiederholungen: 1 };
      gruppen.set(key, g);
      aus.push(g);
    }
  }
  return aus;
}

function sucheMerkmale(leser, merkmale) {
  const muster = merkmale.map((m) => ({ ...m, re: new RegExp(m.regex) }));
  const treffer = new Map();
  let rest = '';
  for (const { ab, b } of leser.bloecke()) {
    const text = rest + b.toString('latin1');
    for (const m of muster) {
      if (treffer.has(m.id)) continue;
      const t = m.re.exec(text);
      if (t) treffer.set(m.id, { id: m.id, bereich: m.bereich, text: m.text, ab: ab - rest.length + t.index, beleg: einzeilig(t[0], 120) });
    }
    rest = text.slice(-UEBERLAPP);
  }
  return [...treffer.values()];
}

function entropie(leser) {
  let hoch = 0;
  let alle = 0;
  for (const { b } of leser.bloecke(0, leser.groesse, 65536)) {
    if (b.length < 4096) continue;
    const n = new Uint32Array(256);
    for (const x of b) n[x] += 1;
    let h = 0;
    for (const x of n) {
      if (x) h -= (x / b.length) * Math.log2(x / b.length);
    }
    alle += 1;
    if (h > 7.9) hoch += 1;
  }
  return alle ? hoch / alle : null;
}

export async function analysiereFirmware(pfad, katalog, { ordner, daten = join(WURZEL, 'data') } = {}) {
  const { formate, fehler } = await ladeFormate(ordner);
  const { merkmale } = JSON.parse(readFileSync(join(daten, 'firmware-merkmale.json'), 'utf8'));
  const { klassen, zuordnung } = JSON.parse(readFileSync(join(daten, 'firmware-klassen.json'), 'utf8'));

  const leser = oeffne(pfad);
  try {
    const allgemein = analysiereDateien(pfad, katalog).dateien[0];
    if (!allgemein) throw new Error('Datei nicht lesbar oder größer als 1 GB');

    const { funde: roh, warnungen } = suche(leser, formate);
    const funde = fasseZusammen(roh);
    const hw = ladeHardware(daten);
    const texte = sucheMerkmale(leser, [
      ...merkmale,
      ...hw.familien.map((f) => ({ id: `soc:${f.id}`, bereich: 'soc', text: f.name, regex: f.regex })),
    ]);
    const bereiche = Object.fromEntries(Object.entries(BEREICHE).map(([id, titel]) => [id, { titel, befunde: [] }]));
    const melde = (bereich, text, guete, ab, quelle) => bereiche[bereich]?.befunde.push({ text, guete, ab, quelle });

    for (const f of funde) {
      const mal = f.wiederholungen > 1 ? `, ${f.wiederholungen}-mal` : '';
      melde('format', `${f.name}${mal}`, f.guete, f.ab, f.quelle);
      for (const a of f.aussagen ?? []) melde(a.bereich, einzeilig(a.text), a.guete ?? f.guete, f.ab, f.quelle);
      if (f.wiederholungen > 1 && f.abstand && f.blockbereich) {
        melde(f.blockbereich, `Blockabstand ${f.abstand / 1024} KiB`, f.guete, f.ab, f.quelle);
      }
    }
    for (const t of texte) melde(t.bereich, `${t.text}: "${t.beleg}"`, 'hinweis', t.ab, 'Textmuster');
    for (const k of allgemein.kennungen) {
      if (k.art !== 'Format') melde('soc', `${k.art} ${k.wert}`, 'hinweis', null, 'Textmuster');
    }

    const anteil = entropie(leser);
    if (anteil !== null && anteil > 0.5) {
      const text = `${Math.round(anteil * 100)} % der Datei sind gleichverteilt: komprimiert oder verschlüsselt, das ist so nicht unterscheidbar`;
      melde('signatur', text, 'hinweis', null, 'Entropie');
    }
    for (const b of Object.values(bereiche)) {
      b.befunde.sort((x, y) => RANG[x.guete] - RANG[y.guete]);
      b.stand = b.befunde[0]?.guete ?? 'nicht erkennbar';
    }

    const familien = hardwarematrix(hw)
      .filter((f) => texte.some((t) => t.id === `soc:${f.id}`))
      .map(({ id, name, unterstuetzbar }) => ({ id, name, guete: 'hinweis', unterstuetzbar }));
    const stand = (...namen) => Object.fromEntries(namen.map((n) => [n, bereiche[n].stand]));
    const klassifikation = {
      formate: [...new Set(funde.map((f) => f.format))],
      soc: familien,
      bootloader: bereiche.bootloader.stand,
      speicher: stand('flash', 'ram'),
      treiber: stand('netzwerk', 'eingabe', 'grafik', 'medien', 'anzeige', 'energie'),
    };

    const ids = new Set([...texte.map((t) => t.id), ...funde.flatMap((f) => [f.format, ...(f.merkmale ?? [])])]);
    const regel = zuordnung.find((z) => z.alle.every((gruppe) => gruppe.some((id) => ids.has(id))));
    const klasse = klassen.find((k) => k.id === (regel?.klasse ?? 'U'));

    return {
      datei: { bytes: leser.groesse, sha256: allgemein.sha256 },
      funde,
      bereiche,
      klassifikation,
      klasse: {
        ...klasse,
        guete: regel ? 'hinweis' : 'nicht erkennbar',
        begruendung: regel?.begruendung ?? 'Zu wenige Merkmale im Klartext.',
      },
      warnungen: [...fehler, ...warnungen],
      grenzen: [
        'Gelesen wurde nur diese Datei, kein Gerät.',
        'Komprimierte und verschlüsselte Inhalte bleiben unsichtbar. Es wird nichts entpackt oder entschlüsselt.',
        'Ein fehlender Fund heißt nicht, dass es das Merkmal nicht gibt.',
        'Aus keinem Befund folgt, dass eine veränderte Firmware angenommen wird oder funktioniert.',
      ],
    };
  } finally {
    leser.schliesse();
  }
}
