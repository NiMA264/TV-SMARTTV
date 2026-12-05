// Schreibt docs/HARDWAREMATRIX.md aus data/: node werkzeuge/hardwarematrix.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WURZEL } from '../src/kern/katalog.js';
import { hardwarematrix, ladeHardware } from '../src/hardware/matrix.js';

export function matrixAlsMarkdown(daten = ladeHardware()) {
  const { anforderungen: a } = daten;
  const matrix = hardwarematrix(daten);
  const zeile = (zellen) => `| ${zellen.join(' | ')} |`;
  const kopf = (zellen) => [zeile(zellen), zeile(zellen.map(() => '---'))];
  const z = [
    '# Hardware-Unterstützungsmatrix',
    '',
    'Erzeugt aus `data/soc-familien.json` und `data/hardware-anforderungen.json`, nicht von Hand ändern.',
    '',
    `**Unterstützbar für ein eigenständiges System: ${matrix.filter((f) => f.unterstuetzbar).length} von ${matrix.length} Familien.**`,
    'Dafür muss jeder Baustein auf der Hardware erprobt sein. Quellcode allein genügt nicht.',
  ];
  for (const f of a.funktionen) {
    z.push('', `## ${f.name}`, '', ...kopf(['SoC-Familie', ...f.bausteine.map((b) => a.bausteine[b])]));
    for (const m of matrix) {
      const fn = m.funktionen.find((x) => x.id === f.id);
      z.push(zeile([m.name, ...fn.bausteine.map((b) => a.staende[b.stand])]));
    }
  }

  z.push('', '## Belege', '', ...kopf(['Familie', 'Baustein', 'Befund', 'Quelle']));
  for (const m of matrix) {
    for (const b of m.funktionen.flatMap((x) => x.bausteine).filter((x) => x.quelle)) z.push(zeile([m.name, b.id, b.grund, b.quelle]));
  }

  z.push('', '## Speicherbedarf', '', `**${a.hinweis}**`, '', ...kopf(['Profil', 'RAM MB', 'Flash MB', 'Grad', 'Grund']));
  for (const p of a.profile) z.push(zeile([p.name, p.ram_mb, p.flash_mb, p.grad, p.grund]));
  return `${z.join('\n')}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(join(WURZEL, 'docs', 'HARDWAREMATRIX.md'), matrixAlsMarkdown());
  console.log('docs/HARDWAREMATRIX.md aktualisiert');
}
