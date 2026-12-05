// USB-Installationsmanager. Er ordnet ein und bereitet höchstens einen Datenträger vor.
// Er formatiert nicht, legt keinen Autostart an und schreibt nie Firmware.
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { einzeilig } from '../kern/text.js';
import { ladeSchluessel, pruefeAppPaket } from '../installation/paket.js';

export const ARTEN = {
  datentraeger: { nummer: 1, name: 'Datenträger für ein App-Paket' },
  update: { nummer: 2, name: 'Updateweg des Herstellers' },
  installation: { nummer: 3, name: 'Boot- oder Installationsweg' },
  ohne: { nummer: 4, name: 'USB ohne ausführbare Installationsmöglichkeit' },
};

const ORDNER = 'TV-SMARTTV';

export function bewerteUsb(adapter, anschluss = 'unbekannt') {
  const arten = ['datentraeger', 'update', 'installation'].map((id) => {
    const eintrag = adapter?.usb?.[id];
    return {
      id,
      ...ARTEN[id],
      beleg: anschluss === 'fehlt' ? 'nicht-vorgesehen' : (eintrag?.beleg ?? 'ungeklaert'),
      grund: anschluss === 'fehlt' ? 'Kein USB-Anschluss vorhanden.' : (eintrag?.grund ?? 'Für diese Plattform nicht belegt.'),
      quellen: (eintrag?.quellen ?? []).map((q) => adapter.quellen[q].fundstelle),
    };
  });
  const moeglich = (id, ...grade) => grade.includes(arten.find((a) => a.id === id).beleg);

  // Ein Firmware-Update des Herstellers führt keine fremden Programme aus.
  const ausfuehrbar =
    moeglich('datentraeger', 'dokumentiert', 'nicht-verifiziert') || moeglich('installation', 'dokumentiert', 'nicht-verifiziert');
  arten.push({
    id: 'ohne',
    ...ARTEN.ohne,
    beleg: ausfuehrbar ? 'trifft-nicht-zu' : 'trifft-zu',
    grund: ausfuehrbar ? 'Es gibt einen möglichen Weg, siehe oben.' : 'USB dient hier nur Daten oder Herstellerupdates.',
    quellen: [],
  });

  return {
    arten,
    ausfuehrbar,
    datentraegerVorbereitbar: moeglich('datentraeger', 'dokumentiert', 'nicht-verifiziert'),
    menueAufTv:
      anschluss !== 'fehlt' && moeglich('installation', 'dokumentiert') && adapter.usb.installation.menue_auf_tv === true,
  };
}

export const usbBestaetigung = (plattform, sha256) => `KOPIEREN ${plattform} ${sha256.slice(0, 12)}`;

export async function bereiteDatentraegerVor({ katalog, plattform, paket, ziel, bestaetige, schluessel = ladeSchluessel() }) {
  const ende = (status, grund) => ({ status, grund: einzeilig(grund) });
  const adapter = katalog.adapter.get(plattform);
  if (!adapter || !bewerteUsb(adapter).datentraegerVorbereitbar) {
    return ende('GESPERRT', 'Diese Plattform nimmt keine App-Pakete von USB an');
  }
  const eigenes = paket && Object.fromEntries(Object.entries(paket).map(([k, v]) => [k, Buffer.from(v)]));
  const { fehler, manifest } = pruefeAppPaket(eigenes, { plattform, schluessel, kanal: 'test' });
  if (fehler) return ende('GESPERRT', fehler);

  const endung = adapter.paketendung ?? '';
  if (!/^\.[a-z0-9]{2,8}$/.test(endung)) return ende('GESPERRT', 'Adapter nennt kein Paketformat');
  if (typeof ziel !== 'string' || !isAbsolute(ziel) || !existsSync(ziel) || !statSync(ziel).isDirectory()) {
    return ende('GESPERRT', 'Zielordner existiert nicht oder ist nicht absolut angegeben');
  }
  const ordner = join(ziel, ORDNER);
  if (existsSync(ordner)) return ende('GESPERRT', `${ORDNER} existiert dort bereits und wird nicht überschrieben`);

  const erwartet = usbBestaetigung(plattform, manifest.sha256);
  if ((await bestaetige?.(erwartet)) !== erwartet) return ende('ABGEBROCHEN', 'Nicht bestätigt');

  let angelegt = false;
  try {
    mkdirSync(ordner);
    angelegt = true;
    writeFileSync(join(ordner, `tv-smarttv${endung}`), eigenes.daten, { flag: 'wx' });
    writeFileSync(join(ordner, 'LIESMICH.txt'), [
      `TV-SMARTTV Testpaket für ${adapter.name}`,
      `Version ${manifest.version}, SHA-256 ${manifest.sha256}`,
      '',
      'Dieser Stick startet nichts von selbst und zeigt kein Installationsmenü auf dem Fernseher.',
      `${adapter.usb.datentraeger.grund}`,
      'Die Installation auf realer Hardware ist noch nicht freigegeben.',
      '',
    ].join('\r\n'), { flag: 'wx' });
  } catch (e) {
    if (angelegt) rmSync(ordner, { recursive: true, force: true });
    return ende('FEHLER', e.message);
  }
  return { status: 'VORBEREITET', grund: 'Paket kopiert, nichts installiert', ordner };
}
