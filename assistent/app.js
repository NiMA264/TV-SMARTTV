'use strict';

// Alle Daten werden als Text eingefügt, nie als HTML.
const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
try {
  if (token) sessionStorage.setItem('tvs', token);
} catch {
  // Ohne Sitzungsspeicher gilt das Token bis zum Neuladen.
}
const sitzung = token || (() => {
  try { return sessionStorage.getItem('tvs') || ''; } catch { return ''; }
})();
const zustand = { pakete: [], gewaehlt: 0 };

function el(tag, inhalt, klasse) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (Array.isArray(inhalt)) e.append(...inhalt.filter(Boolean));
  else if (inhalt !== undefined && inhalt !== null) e.textContent = inhalt;
  return e;
}
const finde = (s) => document.querySelector(s);

async function api(pfad, daten) {
  const r = await fetch(pfad, {
    method: daten ? 'POST' : 'GET',
    headers: { 'x-tvs-token': sitzung, ...(daten ? { 'content-type': 'application/json' } : {}) },
    body: daten ? JSON.stringify(daten) : undefined,
  });
  const wert = await r.json();
  if (!r.ok) throw new Error(wert.fehler || `HTTP ${r.status}`);
  return wert;
}

function farbe(wert) {
  if (['hoch', 'FREIGEGEBEN', 'DOKUMENTIERT', 'pruefsumme', 'BESTANDEN', 'VORHANDEN'].includes(wert)) return 'gut';
  if (['mittel', 'prototyp', 'installierbar-test', 'struktur', 'ANSCHLUSS PRÜFEN', 'NICHT VERIFIZIERT', 'unsicher', 'hinweis'].includes(wert)) return 'mittel';
  return 'schlecht';
}
const etikett = (text, wert = text) => el('span', text, `etikett ${farbe(wert)}`);
const antwort = (frage, ...zeilen) => el('dl', [el('dt', frage), ...zeilen.map((z) => el('dd', z))], 'antwort');

function wegKarte(w) {
  const dl = el('dl');
  for (const [k, v] of [
    ['Technisch', w.grund],
    ['Wird verändert', w.aendert],
    ['Bleibt erhalten', w.bleibt],
    ['Startbildschirm ersetzbar', w.startbildschirm.text],
    ['Risiken', w.risiken],
    ['Rückweg', w.rueckweg],
    ['Warum gesperrt', w.sperren.join('; ') || 'nicht gesperrt'],
  ]) dl.append(el('dt', k), el('dd', v));
  return el('div', [
    el('h3', `${w.transport}: ${w.verfahren}`),
    etikett(w.technisch),
    etikett(`Installer ${w.implementierung}`, w.implementierung),
    etikett(`Test ${w.test}`, w.test),
    etikett(w.freigabe),
    dl,
  ], 'weg');
}

function merkmale(d) {
  return el('div', [
    el('h2', 'Geräteidentifikation'),
    el('div', [el('table', [
      el('tr', ['Merkmal', 'Wert', 'Vertrauen'].map((t) => el('th', t))),
      ...d.identifikation.merkmale.map((m) => el('tr', [el('td', m.name), el('td', m.wert), el('td', [etikett(m.vertrauen)])])),
    ])], 'tabelle'),
    el('h2', 'Hardwarefähigkeiten'),
    el('div', [el('table', d.hardware.map((h) => el('tr', [
      el('td', h.name),
      el('td', h.wert === null ? 'unbekannt' : h.wert === true ? 'ja' : h.wert === false ? 'nein' : String(h.wert)),
      el('td', [etikett(h.stand)]),
    ])))], 'tabelle'),
    ...d.systemeignung.map((p) => el('p', `${p.name}: ${p.ergebnis}. Entwurfsziel ${p.soll.ram_mb} MB RAM, ${p.soll.flash_mb} MB Flash, nicht gemessen.`, 'leise')),
  ]);
}

function stufenKarte(s) {
  const dl = el('dl');
  const methoden = s.methoden.map((m) => {
    const kann = m.implementiert ? `implementiert: ${m.faehigkeiten.join(', ')}` : 'nicht implementiert';
    return el('div', `${m.name} (${m.transporte.join(', ')}): ${m.beleg}, ${kann}`);
  });
  for (const [k, v] of [
    ['Das ist', s.ist],
    ['Das ist es nicht', s.ist_nicht],
    ['Methoden', methoden.length ? methoden : 'keine bekannt'],
    ['Voraussetzungen', s.voraussetzungen.map((v) => el('div', `${v.erfuellt ? 'ERFÜLLT' : 'OFFEN'}: ${v.text}`))],
    ['Risiko', `${s.risiko.stufe.toUpperCase()}. ${s.risiko.text}`],
    ['Sicherung nötig', s.sicherung],
    ['Rückweg nötig', s.wiederherstellung],
    ['Nachweis Dokumentation', s.nachweis.dokumentiert],
    ['Nachweis Implementierung', s.nachweis.implementierung],
    ['Nachweis Simulation', s.nachweis.simulation],
    ['Nachweis echtes Gerät', s.nachweis.geraet],
  ]) dl.append(el('dt', k), el('dd', v));
  return el('div', [el('h3', `${s.name}: ${s.aussage}`), etikett(s.freigegeben ? 'FREIGEGEBEN' : 'GESPERRT'), dl], 'weg');
}

function testinstallation(ziel) {
  const kasten = el('div', [el('h2', 'Simulation: App in dieser Testumgebung installieren')]);
  const pakete = zustand.pakete.filter((p) => p.plattform === ziel.plattform);
  const auswahl = el('select', pakete.map((p) => {
    const o = el('option', p.name);
    o.value = p.id;
    return o;
  }));
  auswahl.setAttribute('aria-label', 'Paket');
  const aus = el('div');

  async function plane(aktion) {
    aus.replaceChildren(el('p', 'Plane ...', 'leise'));
    try {
      const r = await api('/api/plan', { plattform: ziel.plattform, ziel: ziel.ziel, aktion, paket: Number(auswahl.value) });
      const p = r.plan;
      aus.replaceChildren(
        el('p', `${aktion}: ${p.app || ''} ${p.version || ''} auf ${p.ziel}`),
        el('ul', p.schritte.map((s) => el('li', s))),
        el('p', `Rückweg: ${p.wiederherstellung || 'keiner'}`),
        ...p.grenzen.map((g) => el('p', `Grenze: ${g}`, 'leise')),
        ...p.sperren.map((g) => el('p', `Gesperrt: ${g}`, 'schlecht')),
      );
      if (!r.id) return;
      const feld = el('input');
      feld.setAttribute('aria-label', 'Bestätigungstext');
      feld.autocomplete = 'off';
      const los = el('button', 'Ausführen', 'haupt');
      los.type = 'button';
      los.disabled = true;
      feld.oninput = () => { los.disabled = feld.value !== r.bestaetigung; };
      los.onclick = async () => {
        los.disabled = true;
        feld.disabled = true;
        const meldung = el('p', 'Läuft ...');
        aus.append(meldung);
        try {
          const e = await api('/api/ausfuehren', { id: r.id, bestaetigung: feld.value });
          meldung.textContent = `${e.geltung ? `${e.geltung.text}. ` : ''}${e.status}: ${e.grund}`;
          meldung.className = ['INSTALLIERT', 'AKTUALISIERT', 'ENTFERNT'].includes(e.status) ? 'gut' : 'schlecht';
        } catch (fehler) {
          meldung.textContent = fehler.message;
          meldung.className = 'schlecht';
        }
      };
      aus.append(el('div', [el('p', 'Zum Bestätigen genau eingeben:'), el('code', r.bestaetigung), feld, los], 'bestaetigung'));
    } catch (fehler) {
      aus.replaceChildren(el('p', fehler.message, 'schlecht'));
    }
  }

  if (pakete.length) {
    const knopf = el('button', 'Installation planen');
    knopf.type = 'button';
    knopf.onclick = () => plane('installieren');
    const update = el('button', 'Aktualisierung planen');
    update.type = 'button';
    update.onclick = () => plane('aktualisieren');
    kasten.append(auswahl, knopf, update);
  } else {
    kasten.append(el('p', 'Kein gebautes Paket für diese Plattform.', 'leise'));
  }
  const weg = el('button', 'Entfernen planen');
  weg.type = 'button';
  weg.onclick = () => plane('entfernen');
  kasten.append(weg, aus);
  return kasten;
}

function zeigeDetail(d, ziel) {
  const benannt = d.wege.filter((w) => w.methode);
  const ohne = d.wege.filter((w) => !w.methode);
  const start = new Set(benannt.map((w) => w.startbildschirm.wert));
  let ersatz = 'Unbekannt';
  if (start.has('ja')) ersatz = 'Ja, bei einem der Wege';
  else if (start.has('unsicher')) ersatz = 'Unsicher, nicht belegt';
  else if (start.size === 1 && start.has('nein')) ersatz = 'Nein';

  const moeglich = [...new Set(benannt
    .filter((w) => ['DOKUMENTIERT', 'ANSCHLUSS PRÜFEN'].includes(w.technisch))
    .map((w) => `${w.verfahren}${w.technisch === 'DOKUMENTIERT' ? '' : ' (Anschluss prüfen)'}`))];
  const erster = benannt.find((w) => d.vorschlag && w.transport === d.vorschlag.transport && w.verfahren === d.vorschlag.verfahren);

  const klasse = d.geraet.klasse;
  finde('#detail').replaceChildren(
    el('h2', d.geraet.name),
    etikett(klasse.extern ? `${klasse.name}, externes Gerät` : klasse.name, klasse.belegt ? 'hoch' : 'mittel'),
    etikett(d.status, d.freigegeben ? 'FREIGEGEBEN' : 'GESPERRT'),
    etikett(d.unterstuetzung.text, d.unterstuetzung.stufe),
    el('div', [
      antwort('Welches Gerät wurde gefunden?', d.geraet.name, `${d.geraet.quelle}, Plattform: ${d.geraet.plattform.name} (${d.geraet.plattform.herkunft})`),
      antwort('Wie zuverlässig ist das?', d.identifikation.stufe.toUpperCase(), d.identifikation.begruendung.join('; ')),
      antwort('Was ist technisch möglich?', moeglich.join(', ') || 'Kein belegter Installationsweg', d.freigegeben ? 'Ein Weg ist freigegeben' : 'Für dieses Gerät ist nichts freigegeben'),
      antwort('Was würde verändert?', erster ? erster.aendert : 'Nichts, es gibt keinen belegten Weg'),
      antwort('Startbildschirm ersetzbar?', ersatz),
      antwort('Risiken und Rückweg?', erster ? erster.risiken : 'Keine Installation, kein Eingriff', erster ? `Rückweg: ${erster.rueckweg}` : ''),
    ], 'antworten'),
    ...d.grenzen.map((g) => el('p', `Grenze: ${g}`, 'leise')),
    ...(ziel && ziel.schreibzugriff === 'testinstallation' ? [testinstallation(ziel)] : []),
    merkmale(d),
    el('h2', 'App, Launcher oder Betriebssystem?'),
    ...d.stufen.map(stufenKarte),
    el('h2', 'Installationswege'),
    ...(benannt.length ? benannt.map(wegKarte) : [el('p', 'Für diese Plattform ist kein Verfahren bekannt.', 'schlecht')]),
    el('details', [el('summary', `Anschlüsse ohne Installationsweg (${ohne.length})`), ...ohne.map(wegKarte)]),
    el('h2', 'USB'),
    el('ul', d.usb.arten.map((a) => el('li', `${a.nummer}. ${a.name}: ${a.beleg}. ${a.grund}`))),
    el('p', `Menü auf dem Fernseher: ${d.usb.menueAufTv ? 'unterstützt' : 'nicht möglich oder nicht belegt'}`),
    el('h2', 'Sichere Diagnose'),
    el('ul', d.geraet.diagnose.map((x) => el('li', x.text))),
  );
}

finde('#suchen').onclick = async (ereignis) => {
  const knopf = ereignis.currentTarget;
  const liste = finde('#funde');
  knopf.disabled = true;
  liste.replaceChildren(el('p', 'Suche am PC und im Netz ...', 'leise'));
  try {
    const r = await api('/api/suche');
    liste.replaceChildren(...r.warnungen.map((w) => el('p', w, 'leise')));
    r.funde.forEach((f) => {
      const k = f.darstellung.geraet.klasse;
      const b = el('button', [
        el('span', f.darstellung.geraet.name),
        el('small', `${k.name}${k.extern ? ', extern' : ''}, ${f.art}`),
        el('small', `Erkennung: ${f.darstellung.identifikation.stufe}`),
      ], 'fund');
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      b.onclick = () => {
        zustand.gewaehlt += 1;
        document.querySelectorAll('.fund').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        zeigeDetail(f.darstellung, f.ziel);
      };
      liste.append(b);
    });
    if (!r.funde.length) liste.append(el('p', 'Nichts gefunden. Das heißt nicht, dass kein Fernseher da ist.'));
  } catch (fehler) {
    liste.replaceChildren(el('p', fehler.message, 'schlecht'));
  } finally {
    knopf.disabled = false;
  }
};

finde('#manuell').onsubmit = async (ereignis) => {
  ereignis.preventDefault();
  zustand.gewaehlt += 1;
  const nummer = zustand.gewaehlt;
  try {
    const d = await api('/api/pruefe', { beobachtung: Object.fromEntries(new FormData(ereignis.target)) });
    if (nummer !== zustand.gewaehlt) return;
    document.querySelectorAll('.fund').forEach((x) => x.setAttribute('aria-pressed', 'false'));
    zeigeDetail(d);
  } catch (fehler) {
    finde('#detail').replaceChildren(el('p', fehler.message, 'schlecht'));
  }
};

finde('#fw').onsubmit = async (ereignis) => {
  ereignis.preventDefault();
  const ziel = finde('#fw-ergebnis');
  ziel.replaceChildren(el('p', 'Lese ...', 'leise'));
  try {
    const r = await api('/api/firmware', { pfad: new FormData(ereignis.target).get('pfad').replace(/^"|"$/g, '') });
    const zeilen = Object.values(r.bereiche).map((b) => el('tr', [
      el('td', b.titel),
      el('td', [etikett(b.stand)]),
      el('td', b.befunde.map((x) => el('div', `${x.text}${x.ab === null ? '' : ` [Offset 0x${x.ab.toString(16)}]`}, Beleg: ${x.quelle}`))),
    ]));
    ziel.replaceChildren(
      el('h3', `${r.klasse.id}: ${r.klasse.name}`),
      el('p', `${r.klasse.begruendung} ${r.klasse.grund}`),
      el('ul', [
        el('li', `App installieren: ${r.klasse.app}`),
        el('li', `Firmware anpassen: ${r.klasse.anpassung}`),
        el('li', `Betriebssystem austauschen: ${r.klasse.austausch}`),
      ]),
      el('p', `SoC-Familie laut Textfund: ${r.klassifikation.soc.map((s) => s.name).join(', ') || 'nicht erkennbar'}. Für ein eigenes System ist keine davon unterstützbar.`),
      el('div', [el('table', zeilen)], 'tabelle'),
      ...[...r.warnungen, ...r.grenzen].map((g) => el('p', g, 'leise')),
    );
  } catch (fehler) {
    ziel.replaceChildren(el('p', fehler.message, 'schlecht'));
  }
};

document.querySelectorAll('nav button').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('nav button').forEach((x) => {
      if (x === b) x.setAttribute('aria-current', 'page');
      else x.removeAttribute('aria-current');
    });
    document.querySelectorAll('main > section').forEach((s) => { s.hidden = s.id !== b.dataset.seite; });
  };
});

(async () => {
  try {
    const r = await api('/api/plattformen');
    zustand.pakete = r.pakete;
    for (const p of r.plattformen) {
      const o = el('option', p.name);
      o.value = p.id;
      finde('select[name=plattform]').append(o);
    }
    const kopf = el('tr', ['Plattform', 'Tatsächlicher Stand', 'Getestet in', 'Grenzen'].map((t) => el('th', t)));
    const zeilen = r.plattformen.map((p) => el('tr', [
      el('td', p.name),
      el('td', [etikett(p.text, p.stufe)]),
      el('td', p.erprobung.join(', ') || 'nirgends'),
      el('td', p.grenzen.join(' ') || ''),
    ]));
    finde('#matrix').replaceChildren(el('div', [el('table', [kopf, ...zeilen])], 'tabelle'));
  } catch (fehler) {
    finde('#detail').replaceChildren(el('p', `${fehler.message}. Bitte den Assistenten über ASSISTENT.cmd öffnen.`, 'schlecht'));
  }
})();
