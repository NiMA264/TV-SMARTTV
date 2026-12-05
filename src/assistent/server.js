// Lokaler Assistent. Nur 127.0.0.1, jede API-Anfrage braucht das Sitzungstoken.
// Geschrieben wird ausschließlich über testinstallation.js, dieselben Sperren wie im CLI.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { isAbsolute, join } from 'node:path';
import { liesPaket } from '../installation/paket.js';
import { fuehrePlanAus, plane, testbestaetigung } from '../installation/testinstallation.js';
import { analysiereFirmware } from '../firmware/analysator.js';
import { WURZEL } from '../kern/katalog.js';
import { einzeilig } from '../kern/text.js';
import { matrix, stelleDar } from './darstellung.js';
import { sucheGeraete } from './geraetesuche.js';

const MAX_KOERPER = 64 * 1024;
const MAX_PLAENE = 32;
const STATISCH = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/stil.css': ['stil.css', 'text/css'],
};
const KOPF = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};

class Anfragefehler extends Error {
  constructor(code, text) {
    super(text);
    this.code = code;
  }
}

async function koerper(req) {
  if (!String(req.headers['content-type']).startsWith('application/json')) throw new Anfragefehler(415, 'JSON erwartet');
  const teile = [];
  let summe = 0;
  for await (const t of req) {
    summe += t.length;
    if (summe > MAX_KOERPER) throw new Anfragefehler(413, 'Anfrage zu groß');
    teile.push(t);
  }
  try {
    const wert = JSON.parse(Buffer.concat(teile).toString('utf8'));
    if (wert && typeof wert === 'object' && !Array.isArray(wert)) return wert;
  } catch {
    // Wird unten gemeldet.
  }
  throw new Anfragefehler(400, 'Ungültiges JSON');
}

// Nur bekannte Felder und Typen aus dem Browser übernehmen.
// Die Quelle gehört nicht dazu: Eingetipptes darf nicht als Selbstauskunft eines Geräts gelten.
export function saubereBeobachtung(roh) {
  const r = roh && typeof roh === 'object' ? roh : {};
  const b = {};
  for (const k of ['marke', 'modell', 'board', 'firmware', 'plattform', 'klasse', 'klassenherkunft']) {
    if (typeof r[k] === 'string') b[k] = einzeilig(r[k], 200);
  }
  const kurz = (liste) => (Array.isArray(liste) ? liste.slice(0, 64) : []);
  b.dienste = kurz(r.dienste).filter((d) => typeof d === 'string').map((d) => d.slice(0, 300));
  b.hinweise = kurz(r.hinweise).filter((h) => typeof h?.plattform === 'string').map((h) => ({ plattform: h.plattform.slice(0, 64) }));
  if (r.anschluesse && typeof r.anschluesse === 'object') {
    b.anschluesse = Object.fromEntries(Object.entries(r.anschluesse).filter(([, v]) => ['vorhanden', 'fehlt', 'unbekannt'].includes(v)));
  }
  return b;
}

// Pakete werden nur über ihre Nummer aus dieser Liste gewählt, nie über einen Pfad.
function paketliste(ordner) {
  const aus = [];
  if (!existsSync(ordner)) return aus;
  for (const d of readdirSync(ordner, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    for (const f of readdirSync(join(ordner, d.name)).sort().reverse()) {
      if (f.endsWith('.manifest.json')) {
        const datei = f.slice(0, -'.manifest.json'.length);
        aus.push({ plattform: d.name, name: datei, pfad: join(ordner, d.name, datei) });
      }
    }
  }
  return aus;
}

export function erstelleServer({ katalog, suche = sucheGeraete, pakete = join(WURZEL, 'dist'), installation = { plane, fuehrePlanAus } }) {
  const token = randomBytes(24).toString('hex');
  const plaene = new Map();
  let beschaeftigt = false;

  const api = {
    'GET /api/plattformen': () => ({
      plattformen: matrix(katalog),
      pakete: paketliste(pakete).map(({ plattform, name }, id) => ({ id, plattform, name })),
      klassen: [...katalog.geraeteklassen.klassen.values()],
      warnungen: katalog.fehler,
    }),

    'GET /api/suche': async () => {
      const r = await suche(katalog);
      return {
        warnungen: r.warnungen,
        funde: r.funde.map((f) => ({ ...f, darstellung: stelleDar(katalog, f.beobachtung) })),
      };
    },

    'POST /api/pruefe': async (req) => stelleDar(katalog, saubereBeobachtung((await koerper(req)).beobachtung)),

    'POST /api/firmware': async (req) => {
      const { pfad } = await koerper(req);
      // Keine Netzwerkpfade: schon das Öffnen würde Windows-Anmeldedaten an den fremden Host senden.
      if (typeof pfad !== 'string' || !isAbsolute(pfad) || /^[\\/]{2}/.test(pfad)) throw new Anfragefehler(400, 'Lokalen absoluten Pfad angeben');
      try {
        return await analysiereFirmware(pfad, katalog);
      } catch (e) {
        throw new Anfragefehler(400, `Nicht lesbar: ${e.code ?? e.message}`);
      }
    },

    'POST /api/plan': async (req) => {
      const { plattform, ziel, aktion, paket } = await koerper(req);
      if (typeof plattform !== 'string' || typeof ziel !== 'string') throw new Anfragefehler(400, 'plattform und ziel fehlen');
      let inhalt;
      if (aktion === 'installieren' || aktion === 'aktualisieren') {
        const p = paketliste(pakete)[paket];
        if (!p || p.plattform !== plattform) throw new Anfragefehler(400, 'Paket unbekannt');
        inhalt = liesPaket(p.pfad);
      }
      const plan = await installation.plane({ katalog, plattform, ziel, aktion, paket: inhalt });
      if (!plan.erlaubt) return { plan };
      const id = randomBytes(12).toString('hex');
      if (plaene.size >= MAX_PLAENE) plaene.delete(plaene.keys().next().value);
      plaene.set(id, { plan, paket: inhalt });
      return { id, plan, bestaetigung: testbestaetigung(plan) };
    },

    'POST /api/ausfuehren': async (req) => {
      const { id, bestaetigung } = await koerper(req);
      const e = plaene.get(id);
      if (!e) throw new Anfragefehler(404, 'Plan unbekannt oder schon benutzt');
      if (beschaeftigt) throw new Anfragefehler(409, 'Es läuft bereits ein Vorgang');
      plaene.delete(id);
      beschaeftigt = true;
      try {
        return await installation.fuehrePlanAus({
          katalog, plan: e.plan, paket: e.paket,
          bestaetige: async (text) => (bestaetigung === text ? text : null),
        });
      } finally {
        beschaeftigt = false;
      }
    },
  };

  const server = createServer(async (req, res) => {
    const antworte = (code, wert) => {
      res.writeHead(code, { ...KOPF, 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(wert));
    };
    try {
      // Gegen DNS-Rebinding und Aufrufe aus fremden Webseiten.
      const eigen = `127.0.0.1:${server.address().port}`;
      if (req.headers.host !== eigen) throw new Anfragefehler(403, 'Falscher Host');
      if (req.headers.origin && req.headers.origin !== `http://${eigen}`) throw new Anfragefehler(403, 'Fremde Herkunft');

      const pfad = req.url.split('?')[0];
      if (req.method === 'GET' && Object.hasOwn(STATISCH, pfad)) {
        const [datei, typ] = STATISCH[pfad];
        res.writeHead(200, { ...KOPF, 'content-type': `${typ}; charset=utf-8` });
        return res.end(readFileSync(join(WURZEL, 'assistent', datei)));
      }
      const name = `${req.method} ${pfad}`;
      if (!Object.hasOwn(api, name)) throw new Anfragefehler(404, 'Nicht gefunden');
      const gesendet = Buffer.from(String(req.headers['x-tvs-token'] ?? ''));
      if (gesendet.length !== token.length || !timingSafeEqual(gesendet, Buffer.from(token))) {
        throw new Anfragefehler(401, 'Token fehlt');
      }
      return antworte(200, await api[name](req));
    } catch (e) {
      const bekannt = e instanceof Anfragefehler;
      return antworte(bekannt ? e.code : 500, { fehler: bekannt ? e.message : `Fehler: ${einzeilig(e.message)}` });
    }
  });

  return {
    server,
    token,
    starte: (port = 0) => new Promise((ok, fehler) => {
      server.once('error', fehler);
      // Token im Fragment: es wird nicht mitgesendet und landet in keinem Protokoll.
      server.listen(port, '127.0.0.1', () => ok(`http://127.0.0.1:${server.address().port}/#${token}`));
    }),
  };
}
