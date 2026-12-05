// SSDP und UPnP. Alle Antworten kommen von fremden Geräten und gelten als nicht vertrauenswürdig.
import { isIP } from 'node:net';
import { einzeilig } from '../kern/text.js';

const MAX_XML = 256 * 1024;

export function suchnachricht(ziel) {
  if (/[^\x21-\x7e]/.test(ziel)) throw new Error('Ungültiges Suchziel');
  return Buffer.from(
    ['M-SEARCH * HTTP/1.1', 'HOST: 239.255.255.250:1900', 'MAN: "ssdp:discover"', 'MX: 2', `ST: ${ziel}`, '', ''].join('\r\n'),
  );
}

export function parseAntwort(puffer) {
  const [erste, ...zeilen] = puffer.toString('utf8', 0, Math.min(puffer.length, 8192)).split(/\r?\n/);
  if (!/^HTTP\/1\.[01] 200/i.test(erste)) return null;
  const kopf = new Map();
  for (const z of zeilen) {
    const i = z.indexOf(':');
    if (i > 0) kopf.set(z.slice(0, i).trim().toLowerCase(), z.slice(i + 1).trim());
  }
  // USN bleibt außen vor, sie enthält eine eindeutige Gerätekennung.
  return {
    st: einzeilig(kopf.get('st')),
    server: einzeilig(kopf.get('server')),
    location: String(kopf.get('location') ?? '').slice(0, 512),
  };
}

export function istLokal(ip) {
  if (isIP(ip) !== 4) return false;
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

// Nur die Adresse, die selbst geantwortet hat. Sonst könnte ein Gerät den PC auf beliebige Ziele lenken.
export function erlaubteAdresse(location, absender) {
  try {
    const u = new URL(location);
    if (u.protocol !== 'http:' || u.username || u.password || u.hostname !== absender || !istLokal(absender)) return null;
    return u;
  } catch {
    return null;
  }
}

export function parseBeschreibung(xml) {
  const feld = (name) => {
    const roh = new RegExp(`<${name}>([^<]{0,300})</${name}>`, 'i').exec(xml)?.[1] ?? '';
    return einzeilig(
      roh.replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e]),
    );
  };
  // friendlyName, serialNumber und UDN werden bewusst nicht gelesen.
  return {
    typ: feld('deviceType'),
    hersteller: feld('manufacturer'),
    modell: feld('modelName'),
    modellnummer: feld('modelNumber'),
    beschreibung: feld('modelDescription'),
  };
}

export async function holeBeschreibung(location, absender, { timeout = 1500 } = {}) {
  const url = erlaubteAdresse(location, absender);
  if (!url) return null;
  try {
    const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(timeout) });
    if (!r.ok || !r.body) {
      await r.body?.cancel();
      return null;
    }
    const teile = [];
    let summe = 0;
    for await (const teil of r.body) {
      summe += teil.length;
      if (summe > MAX_XML) return null;
      teile.push(teil);
    }
    return parseBeschreibung(Buffer.concat(teile).toString('utf8'));
  } catch {
    return null;
  }
}
