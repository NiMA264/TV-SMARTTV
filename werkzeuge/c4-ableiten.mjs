// Leitet Startumgebung (tvsmart.env) und FIT-Vorlage (tvs.its) fuer echte ARM64-Boards aus denen des Emulatorprofils
// qemu-aarch64 ab. Die Startlogik (A/B, Anti-Rollback, Wiederherstellung, dm-verity) bleibt eine einzige Quelle;
// ersetzt werden nur Geraetebefehle, Adressen, Geraetenamen und die Konsole. Jede Ersetzung muss genau so oft
// greifen wie angegeben, sonst Abbruch (die Vorlage hat sich geaendert).
//   node werkzeuge/c4-ableiten.mjs [board ...]            schreibt die Dateien (Vorgabe: alle Boards)
//   node werkzeuge/c4-ableiten.mjs --pruefe [board ...]   prueft, ob die Dateien aktuell sind
// Boards: odroid-c4, rockpro64 (Name der Datei aus 0.9.1-M1 beibehalten).
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const Q = new URL('../os/br2-external/board/tvsmart-qemu-aarch64/', import.meta.url);

export const BOARDS = {
  'odroid-c4': {
    ordner: 'tvsmart-odroid-c4', titel: 'ODROID-C4', mmc: 0, linux: '/dev/mmcblk0p', konsole: 'ttyAML0,115200',
    kernel: '0x08080000', fdt: '0x08008000', its_name: 'odroid-c4', fdt_text: 'Devicetree ODROID-C4 fuer Linux',
    hinweis: ' * ODROID-C4: microSD ist mmc ${tvs_mmc} (U-Boot) bzw. /dev/mmcblk0 (Linux, Alias im Devicetree), das\n' +
      ' * Installationsmedium ein USB-Stick (usb 0, /dev/sda). Der Mindestzaehler (Anti-Rollback) liegt in zwei Kopien\n' +
      ' * ab 3 MiB im unpartitionierten Bereich der microSD (Block 0x1800 und 0x1c00), hinter dem Bootloader (ab Sektor 1,\n' +
      ' * hoechstens bis 3 MiB) und vor der ersten Partition (4 MiB). Anders als die Flash-Bank in QEMU ist er damit nicht\n' +
      ' * gegen Austausch der Karte geschuetzt (bekannte Einschraenkung, kein eFuse/OTP/RPMB).\n' +
      ' * Speicher: FIT ab 0x10000000, Puffer 0x0ff00000; Kernel wird nach 0x08080000 entpackt, Devicetree 0x08008000.\n',
  },
  rockpro64: {
    ordner: 'tvsmart-rockpro64', titel: 'RockPro64', mmc: 1, linux: '/dev/mmcblk1p', konsole: 'ttyS2,1500000',
    kernel: '0x02000000', fdt: '0x01f00000', its_name: 'rockpro64', fdt_text: 'Devicetree RockPro64 fuer Linux',
    hinweis: ' * RockPro64 (RK3399): microSD ist mmc ${tvs_mmc} (U-Boot) bzw. /dev/mmcblk1 (Linux, Alias mmc1 = sdmmc im\n' +
      ' * Devicetree), das Installationsmedium ein USB-Stick (usb 0, /dev/sda). Bootloader: idbloader (TPL+SPL) ab Sektor 64,\n' +
      ' * u-boot.itb (TF-A BL31 + U-Boot) ab 8 MiB. Mindestzaehler in zwei Kopien bei 3 MiB und 3,5 MiB (Block 0x1800 und\n' +
      ' * 0x1c00), dazwischen frei; erste Partition ab 16 MiB. Nicht gegen Austausch der Karte geschuetzt (kein OTP/RPMB).\n' +
      ' * Speicher: FIT ab 0x10000000, Puffer 0x0ff00000; Kernel wird nach 0x02000000 entpackt, Devicetree 0x01f00000.\n',
  },
};

const kopf = (b) => `/*\n * ERZEUGT von werkzeuge/c4-ableiten.mjs aus board/tvsmart-qemu-aarch64/tvsmart.env. Nicht von Hand aendern.\n${b.hinweis} */\n`;

export function ersetzungenEnv(b) {
  return [
    ['tvs_puffer=0x47f00000', 'tvs_puffer=0x0ff00000', 1],
    ['tvs_pruefadr=0x47f00380', 'tvs_pruefadr=0x0ff00380', 1],
    ['tvs_fit=0x48000000', 'tvs_fit=0x10000000', 1],
    ['tvs_sicher_adr=0x04000000', 'tvs_sicher_adr=0x1800', 1],
    ['tvs_sicher_adr2=0x04040000', `tvs_sicher_adr2=0x1c00\ntvs_mmc=${b.mmc}`, 1],
    ['read virtio 0:', 'read mmc ${tvs_mmc}:', 2],
    ['write virtio 0:1', 'write mmc ${tvs_mmc}:1', 1],
    ['read virtio ${tvs_whgeraet}:', 'read ${tvs_whtyp} ${tvs_whgeraet}:', 1],
    ['cp.b ${tvs_sadr} ${tvs_puffer} 0x400;', 'mmc dev ${tvs_mmc}; mmc read ${tvs_puffer} ${tvs_sadr} 2;', 1],
    ['protect off ${tvs_sadr} +0x40000;\n\terase ${tvs_sadr} +0x40000;\n\tcp.b ${tvs_puffer} ${tvs_sadr} 0x400',
      'mmc dev ${tvs_mmc}; mmc write ${tvs_puffer} ${tvs_sadr} 2', 1],
    ['setenv tvs_quelle intern; setenv tvs_whgeraet 0; setenv tvs_whteil 6; setenv tvs_whlinux /dev/vda6;',
      `setenv tvs_quelle intern; setenv tvs_whtyp mmc; setenv tvs_whgeraet \${tvs_mmc}; setenv tvs_whteil 6; setenv tvs_whlinux ${b.linux}6;`, 1],
    ['setenv tvs_quelle medium; setenv tvs_whgeraet 1; setenv tvs_whteil 1; setenv tvs_whlinux /dev/vdb1;',
      'setenv tvs_quelle medium; usb start; setenv tvs_whtyp usb; setenv tvs_whgeraet 0; setenv tvs_whteil 1; setenv tvs_whlinux /dev/sda1;', 1],
    ['setenv tvs_wgeraet /dev/vda${teil};', `setenv tvs_wgeraet ${b.linux}\${teil};`, 1],
    ['console=ttyAMA0,115200', `console=${b.konsole}`, 1],
    ['\tvirtio scan;', '\tmmc dev ${tvs_mmc};', 1],
  ];
}

export function ersetzungenIts(b) {
  return [
    ['/* FIT-Abbild des Systems fuer qemu-aarch64', `/* ERZEUGT von werkzeuge/c4-ableiten.mjs aus board/tvsmart-qemu-aarch64/tvs.its.\n * FIT-Abbild des Systems fuer ${b.titel}, abgeleitet vom Emulatorprofil qemu-aarch64`, 1],
    ['description = "TV-SMARTTV qemu-aarch64";', `description = "TV-SMARTTV ${b.its_name}";`, 1],
    ['load = <0x40400000>;', `load = <${b.kernel}>;`, 1],
    ['entry = <0x40400000>;', `entry = <${b.kernel}>;`, 1],
    ['description = "Devicetree der Maschine qemu virt fuer Linux";', `description = "${b.fdt_text}";`, 1],
    ['load = <0x47e00000>;', `load = <${b.fdt}>;`, 1],
  ];
}

const VERBOTEN_ENV = [/virtio/, /\/dev\/vd[a-z]/, /ttyAMA/, /0x4[0-9a-f]{7}/, /protect off|erase /];

export function ersetze(text, liste, name) {
  let t = text;
  for (const [alt, neu, soll] of liste) {
    const ist = t.split(alt).length - 1;
    if (ist !== soll) throw new Error(`${name}: "${alt.slice(0, 50)}" ${ist}x statt ${soll}x gefunden`);
    t = t.split(alt).join(neu);
  }
  return t;
}

export function ableiten(board = 'odroid-c4') {
  const b = BOARDS[board];
  if (!b) throw new Error(`unbekanntes Board ${board}`);
  // Kommentare der Vorlage beschreiben die Emulatorgeraete; sie entfallen hier (Erklaerung steht in der Vorlage).
  const vorlage = readFileSync(new URL('tvsmart.env', Q), 'utf8').replace(/\/\*[\s\S]*?\*\/\n?/g, '');
  const k = kopf(b);
  const env = k + ersetze(vorlage, ersetzungenEnv(b), `${board}/tvsmart.env`);
  for (const v of VERBOTEN_ENV) {
    if (v.test(env.slice(k.length))) throw new Error(`${board}/tvsmart.env: Rest des Emulatorprofils (${v})`);
  }
  const its = ersetze(readFileSync(new URL('tvs.its', Q), 'utf8'), ersetzungenIts(b), `${board}/tvs.its`);
  if (/qemu|0x4[0-9a-f]{7}/.test(its.replace(/abgeleitet vom Emulatorprofil qemu-aarch64|aus board\/tvsmart-qemu-aarch64\/tvs\.its/g, ''))) {
    throw new Error(`${board}/tvs.its: Rest des Emulatorprofils`);
  }
  return { env, its };
}

export const ziel = (board) => new URL(`../os/br2-external/board/${BOARDS[board].ordner}/`, import.meta.url);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pruefe = process.argv.includes('--pruefe');
  const liste = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  let fehler = 0;
  for (const board of liste.length ? liste : Object.keys(BOARDS)) {
    const { env, its } = ableiten(board);
    const Z = ziel(board);
    if (pruefe) {
      const alt = (n) => { try { return readFileSync(new URL(n, Z), 'utf8'); } catch { return ''; } };
      if (alt('tvsmart.env') !== env || alt('tvs.its') !== its) { console.error(`${board}: veraltet`); fehler = 1; }
      else console.log(`${board}: aktuell`);
    } else {
      writeFileSync(new URL('tvsmart.env', Z), env);
      writeFileSync(new URL('tvs.its', Z), its);
      console.log(`${board}: tvsmart.env und tvs.its geschrieben`);
    }
  }
  process.exit(fehler);
}
