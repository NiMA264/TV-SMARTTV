import { MODI, STARTBILDSCHIRM, TORE } from './kern/schema.js';
import { einzeilig, normalisiere } from './kern/text.js';

// Eingaben, Dateinamen und Netzwerkantworten dürfen das Markdown nicht verändern.
const sauber = (wert) => einzeilig(wert || 'unbekannt', 500).replace(/[\\`*_[\]<>|#!]/g, '\\$&');

const NAECHSTER_SCHRITT = {
  T1: 'Typenschild, Softwareversion und Mainboard-Kennung belegen.',
  T2: 'Einen Startweg für eigenen Code recherchieren, ohne das Gerät zu verändern.',
  T3: 'Eine vollständige Sicherung und deren Wiederherstellung an einem Testgerät nachweisen.',
  T4: 'RAM, Flash, Treiber und Netzwerk belegen.',
  T5: 'Die Installation an einem entbehrlichen Testgerät prüfen.',
};

export function erstelleAuftrag({ beobachtung: b, ergebnis: e, analyse = null, datum = new Date() }) {
  const p = e.profil;
  const z = [
    `# Entwicklungsauftrag: ${sauber(b.marke)} ${sauber(b.modell)}`,
    '',
    `- Erstellt: ${datum.toISOString()}`,
    `- Angaben stammen aus: ${sauber(b.quelle ?? 'manueller Eingabe')}`,
    `- Mainboard (Angabe): ${sauber(b.board)}`,
    `- Softwareversion (Angabe): ${sauber(b.firmware)}`,
    `- Erkennung: ${e.erkennung.stufe}`,
    `- Geräteklasse: ${sauber(e.geraet.klasse.name)} (${sauber(e.geraet.klasse.herkunft)})`,
    `- Kompatibilität: **${e.status}**`,
    `- Begründung: ${sauber(e.grund)}`,
    `- Installation: **${e.freigegeben ? 'freigegeben' : 'gesperrt'}**`,
    '',
    '## Prüfstufen',
    '',
  ];
  for (const [key, { titel }] of Object.entries(TORE)) z.push(`- ${key} ${titel}: ${p?.tore[key].status ?? 'offen'}`);

  z.push('', '## Installationswege', '');
  z.push(`Plattform: ${sauber(e.plattform.name)} (${sauber(e.plattform.herkunft)})`, '');
  if (e.plattform.konflikt) z.push('**Plattformangaben widersprechen sich.**', '');
  for (const w of e.wege) {
    z.push(`- ${w.name}: **${w.technisch}** (Anschluss ${w.anschluss.status}, ${sauber(w.anschluss.herkunft)}). ${sauber(w.grund)}`);
    if (w.methode) z.push(`  - Verfahren: ${sauber(w.methodenname)}, ${MODI[w.modus]}, ${STARTBILDSCHIRM[w.startbildschirm]}`);
    z.push(`  - Implementierung: ${w.implementierung}, Test: ${w.test}, Freigabe: ${w.freigabe ? 'JA' : 'NEIN'}`);
    for (const q of w.quellen) z.push(`  - ${q}`);
  }
  z.push('', 'Ein dokumentierter Weg ist keine Freigabe.');
  z.push('', '## Erkannte Fähigkeiten', '');
  for (const f of e.geraet.faehigkeiten) z.push(`- ${sauber(f.name)}`);
  if (!e.geraet.faehigkeiten.length) z.push('- keine erkannt');
  z.push('', '## Sichere Diagnose', '');
  for (const d of e.geraet.diagnose) z.push(`- ${sauber(d.text)}`);

  z.push('', '## Smart-TV-Runtime', '', `${e.runtime.art}: ${sauber(e.runtime.grund)}`);

  if (p?.merkmale?.length) {
    z.push('', '## Bekannte Merkmale', '');
    for (const m of p.merkmale) z.push(`- ${sauber(m.name)}: ${sauber(m.wert)} (${sauber(p.quellen[m.quelle].art)})`);
  }

  if (analyse) {
    z.push('', '## Dateien vom Fernseher', '', 'Kennungen sind Hinweise und kein Nachweis.', '');
    for (const d of analyse.dateien) {
      const funde = d.kennungen.map((k) => `${sauber(k.art)} ${sauber(k.wert)}`).join(', ') || 'keine Kennung';
      z.push(`- ${sauber(d.name)}: ${d.bytes} Bytes, SHA-256 ${d.sha256}, ${funde}`);
    }
    for (const d of analyse.ausgelassen) z.push(`- Ausgelassen: ${sauber(d.name)} (${d.grund})`);
  }

  z.push('', '## Nächste Schritte', '');
  for (const [key, schritt] of Object.entries(NAECHSTER_SCHRITT)) {
    if (p?.tore[key].status !== 'bestanden') z.push(`- ${key}: ${schritt}`);
  }

  z.push(
    '',
    '## Sicherheit',
    '',
    '- Keine fremde Firmware einspielen und nichts über den Hotelmodus importieren.',
    '- Keine Signaturen oder Geräteschutzmechanismen umgehen.',
    '- Keine Werte im Servicemenü ändern.',
    '- Das Gehäuse nicht selbst öffnen, das Netzteil kann auch ausgesteckt gefährlich sein.',
    '',
  );
  return z.join('\n');
}

export function dateiname(b, datum = new Date()) {
  const teil = (wert) => [...normalisiere(wert)].slice(0, 40).join('') || 'UNBEKANNT';
  return `${teil(b.marke)}-${teil(b.modell)}-${datum.toISOString().replace(/[:.]/g, '-')}.md`;
}
