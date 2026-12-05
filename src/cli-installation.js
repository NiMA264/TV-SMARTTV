// Bedienung von Installationsschnittstelle und USB-Manager.
import { resolve } from 'node:path';
import { liesPaket } from './installation/paket.js';
import { AKTIONEN, ERFOLGE, SIMULATION, findeZiele, fuehrePlanAus, plane, testbestaetigung } from './installation/testinstallation.js';
import { druckbar } from './kern/text.js';
import { bereiteDatentraegerVor, bewerteUsb } from './usb/manager.js';

const zeige = (text = '') => console.log(druckbar(text));
const ERFOLG = [...ERFOLGE, 'VORBEREITET'];

function melde(r) {
  zeige(`\nErgebnis: ${r.status}. ${r.grund}`);
  if (r.geltung) zeige(`Geltung: ${r.geltung.text}`);
  if (r.protokoll?.length) zeige(`Ablauf: ${r.protokoll.join(' > ')}`);
  return ERFOLG.includes(r.status);
}

export async function zeigeZiele(katalog) {
  const { ziele, warnungen } = await findeZiele(katalog);
  for (const w of warnungen) zeige(`Hinweis: ${w}`);
  if (!ziele.length) zeige('Kein Installationsziel verbunden.');
  ziele.forEach((z, i) => {
    const klasse = katalog.geraeteklassen.klassen.get(z.klasse)?.name ?? z.klasse;
    zeige(`  ${i + 1} = ${z.ziel} [${z.plattform}, ${z.verbindung}, ${z.zustand}] ${klasse}, Schreiben: ${z.schreibzugriff}`);
  });
  return ziele;
}

function zeigePlan(katalog, p) {
  zeige(`\n${SIMULATION.text}`);
  zeige(`\nINSTALLATIONSPLAN: ${p.aktion} auf ${p.ziel} (${katalog.adapter.get(p.plattform)?.name ?? p.plattform})`);
  const g = p.geraet;
  if (g) {
    const klasse = katalog.geraeteklassen.klassen.get(g.klasse)?.name ?? g.klasse;
    zeige(`Gerät:     ${g.marke} ${g.modell}, Version ${g.version}, API ${g.sdk}, CPU ${g.abis?.join('/')}`);
    zeige(`Klasse:    ${klasse}`);
  }
  if (p.app) zeige(`App:       ${p.app}${p.version ? `, Version ${p.version}` : ''}`);
  p.schritte.forEach((s, i) => zeige(`  ${i + 1}. ${s}`));
  if (p.wiederherstellung) zeige(`Rückweg:   ${p.wiederherstellung}`);
  for (const x of p.grenzen) zeige(`Grenze:    ${x}`);
  for (const s of p.sperren) zeige(`GESPERRT:  ${s}`);
}

export async function installationsablauf(katalog, { plattform, ziel, aktion, paketdatei, frage }) {
  const mitPaket = Object.hasOwn(AKTIONEN, aktion) && AKTIONEN[aktion].paket;
  if (!plattform || !ziel || (mitPaket && !paketdatei)) {
    zeige('Benötigt werden --plattform, --ziel und beim Installieren oder Aktualisieren --paket.');
    return false;
  }
  let paket;
  if (mitPaket) {
    try {
      paket = liesPaket(paketdatei);
    } catch (e) {
      zeige(`GESPERRT: Paket nicht lesbar: ${e.message}`);
      return false;
    }
  }
  const plan = await plane({ katalog, plattform, ziel, aktion, paket });
  zeigePlan(katalog, plan);
  if (!plan.erlaubt) return false;

  const bestaetige = async (text) => {
    zeige(`\nZum Bestätigen genau eingeben: ${testbestaetigung(plan)}`);
    const antwort = await frage('Bestätigung (leer = abbrechen)');
    return antwort === text ? text : null;
  };
  return melde(await fuehrePlanAus({ katalog, plan, paket, bestaetige }));
}

export function zeigeUsb(katalog, plattform, anschluss) {
  const adapter = katalog.adapter.get(plattform) ?? null;
  const u = bewerteUsb(adapter, anschluss);
  zeige(`\nUSB-Installationsmanager: ${adapter?.name ?? 'Plattform unbekannt'}`);
  for (const a of u.arten) {
    zeige(`  ${a.nummer}. ${a.name}: ${a.beleg.toUpperCase()}`);
    zeige(`     ${a.grund}`);
  }
  zeige(`Automatisches Menü auf dem Fernseher: ${u.menueAufTv ? 'unterstützt' : 'nicht eingeplant, von der Plattform nicht belegt'}`);
  return u;
}

export async function usbVorbereiten(katalog, { plattform, paketdatei, nach, frage }) {
  if (!paketdatei || !nach) {
    zeige('Benötigt werden --paket und --nach.');
    return false;
  }
  const bestaetige = async (text) => {
    zeige(`\nEs wird nur kopiert. Zum Bestätigen genau eingeben: ${text}`);
    return (await frage('Bestätigung (leer = abbrechen)')) === text ? text : null;
  };
  try {
    return melde(await bereiteDatentraegerVor({ katalog, plattform, paket: liesPaket(paketdatei), ziel: resolve(nach), bestaetige }));
  } catch (e) {
    zeige(`GESPERRT: ${e.message}`);
    return false;
  }
}
