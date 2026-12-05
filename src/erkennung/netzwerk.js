// LAN/WLAN-Suche. Fragt nur ab, verbindet, koppelt und installiert nichts.
import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { plattformHinweise } from './hinweise.js';
import * as mdns from './mdns.js';
import * as ssdp from './ssdp.js';

const MAX_GERAETE = 128;
const MAX_BESCHREIBUNGEN = 3;

export function suchplan(adapter) {
  const ziele = new Set(['ssdp:all']);
  const dienste = new Set();
  for (const a of adapter.values()) {
    for (const z of a.erkennung?.ssdp_suche ?? []) ziele.add(z);
    for (const d of a.erkennung?.mdns ?? []) dienste.add(d);
  }
  const pakete = [];
  const ungueltig = [];
  const baue = (liste, port, host, nachricht) => {
    for (const wert of liste) {
      try {
        pakete.push({ daten: nachricht(wert), port, host });
      } catch {
        ungueltig.push(wert);
      }
    }
  };
  baue(ziele, 1900, '239.255.255.250', ssdp.suchnachricht);
  baue(dienste, 5353, '224.0.0.251', mdns.anfrage);
  return { pakete, ungueltig };
}

export function verarbeite(geraete, puffer, absender) {
  if (!ssdp.istLokal(absender.address)) return;
  const antwort = absender.port === 5353 ? null : ssdp.parseAntwort(puffer);
  const dienste = antwort ? null : mdns.parseAntwort(puffer);
  if (!antwort && !dienste?.length) return;

  let g = geraete.get(absender.address);
  if (!g) {
    if (geraete.size >= MAX_GERAETE) return;
    g = { adresse: absender.address, signale: new Map(), orte: new Set() };
    geraete.set(absender.address, g);
  }
  const werte = antwort
    ? [antwort.st, antwort.server].filter(Boolean).map((wert) => ({ kanal: 'ssdp', wert }))
    : dienste.map((wert) => ({ kanal: 'mdns', wert }));
  for (const s of werte) {
    if (g.signale.size < 128) g.signale.set(`${s.kanal}:${s.wert}`, s);
  }
  if (antwort?.location && g.orte.size < MAX_BESCHREIBUNGEN) g.orte.add(antwort.location);
}

export async function beschreibe(g, adapter, hole = ssdp.holeBeschreibung) {
  const infos = (await Promise.all([...g.orte].map((ort) => hole(ort, g.adresse)))).filter(Boolean);
  const signale = [...g.signale.values()];
  for (const info of infos) {
    for (const wert of Object.values(info)) {
      if (wert) signale.push({ kanal: 'ssdp', wert });
    }
  }
  const info = infos.find((i) => /mediarenderer|television|dial|:tv/i.test(i.typ)) ?? infos[0];
  return {
    adresse: g.adresse,
    marke: info?.hersteller ?? '',
    modell: info?.modell ?? '',
    modellnummer: info?.modellnummer ?? '',
    // Nur Diensttypen. "uuid:..." wäre eine eindeutige Gerätekennung.
    dienste: [...new Set(signale.map((s) => s.wert).filter((w) => /^(urn:|_|[a-z]+:[a-z]+$)/i.test(w) && !/uuid:/i.test(w)))],
    hinweise: plattformHinweise(adapter, signale),
  };
}

export async function sucheNetzwerk(adapter, { dauer = 4000 } = {}) {
  const plan = suchplan(adapter);
  const warnungen = plan.ungueltig.map((w) => `Suchziel ungültig: ${w}`);
  const adressen = Object.values(networkInterfaces())
    .flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal)
    .map((n) => n.address);
  if (!adressen.length) warnungen.push('Keine aktive IPv4-Netzwerkschnittstelle gefunden.');

  const geraete = new Map();
  await Promise.all(
    adressen.map(
      (adresse) =>
        new Promise((fertig) => {
          const socket = createSocket('udp4');
          let zu = false;
          const schliesse = () => {
            if (zu) return;
            zu = true;
            clearTimeout(timer);
            socket.close();
            fertig();
          };
          const timer = setTimeout(schliesse, dauer);
          socket.on('error', (e) => {
            warnungen.push(`Schnittstelle ${adresse}: ${e.code ?? e.message}`);
            schliesse();
          });
          socket.on('message', (puffer, von) => verarbeite(geraete, puffer, von));
          socket.bind(0, adresse, () => {
            try {
              socket.setMulticastInterface(adresse);
              socket.setMulticastTTL(2);
              for (const p of plan.pakete) {
                socket.send(p.daten, p.port, p.host, (e) => {
                  if (e && !zu) warnungen.push(`Senden über ${adresse}: ${e.code ?? e.message}`);
                });
              }
            } catch (e) {
              warnungen.push(`Schnittstelle ${adresse}: ${e.code ?? e.message}`);
              schliesse();
            }
          });
        }),
    ),
  );

  const liste = await Promise.all([...geraete.values()].map((g) => beschreibe(g, adapter)));
  // Geräte mit Plattformhinweis zuerst, denn Router und Drucker antworten auch.
  liste.sort((a, b) => b.hinweise.length - a.hinweise.length);
  return { geraete: liste, warnungen };
}
