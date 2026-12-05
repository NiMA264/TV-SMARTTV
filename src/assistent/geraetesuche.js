// Gemeinsame Suche für CLI und Assistent: Bildschirme, USB, Netz, Installationsziele. Nur lesend.
import { ausBildschirm, ausNetzwerk } from '../erkennung/beobachtung.js';
import { sucheLokal } from '../erkennung/lokal.js';
import { sucheNetzwerk } from '../erkennung/netzwerk.js';
import { findeZiele } from '../installation/testinstallation.js';

export async function sucheGeraete(katalog) {
  const [lokal, netz, ziele] = await Promise.all([sucheLokal(), sucheNetzwerk(katalog.adapter), findeZiele(katalog)]);
  const funde = [
    ...lokal.bildschirme.map((b) => ({
      art: 'Bildschirm am PC',
      zusatz: [b.kennung, b.jahr].filter(Boolean).join(', '),
      beobachtung: ausBildschirm(katalog, b),
    })),
    ...lokal.usb.map((u) => ({
      art: 'USB-Debug-Gerät',
      zusatz: '',
      beobachtung: { marke: '', modell: u.name, quelle: 'USB', dienste: ['adb'], hinweise: [] },
    })),
    ...ziele.ziele.map((z) => ({
      art: 'Installationsziel',
      zusatz: z.verbindung,
      ziel: z,
      beobachtung: {
        marke: '', modell: z.ziel, quelle: 'Debug-Verbindung', dienste: ['adb'],
        klasse: z.klasse, klassenherkunft: 'Installer-Prüfung', hinweise: [{ plattform: z.plattform }],
      },
    })),
    ...netz.geraete.map((g) => ({ art: 'Netzwerk', zusatz: g.adresse, beobachtung: ausNetzwerk(katalog, g) })),
  ];
  return { funde, warnungen: [...lokal.warnungen, ...netz.warnungen, ...ziele.warnungen] };
}
