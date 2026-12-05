// Windows-USB-Schreibassistent fuer USB-INSTALLER-V1.
//
// Bereitet einen USB-Stick mit einem bootfaehigen TV-SMARTTV-Installationsabbild vor. Der Assistent zeigt den
// gewaehlten Datentraeger eindeutig an, prueft die Groesse, verlangt eine ausdrueckliche Bestaetigung, schreibt
// das Abbild roh (mit eigener Partitionstabelle, keine automatische Formatierung), verifiziert das Geschriebene
// per SHA-256 und bereitet den Stick zur sicheren Entnahme vor.
//
//   node werkzeuge/usb-schreiben.mjs --abbild ABBILD.img [--pruefsumme SHA256SUMS.txt]
//       (ohne --ziel: listet nur die Wechseldatentraeger und beendet)
//   node werkzeuge/usb-schreiben.mjs --abbild ABBILD.img --ziel 2        echter Datentraeger Nr. 2 (nur mit Adminrechten)
//   node werkzeuge/usb-schreiben.mjs --abbild ABBILD.img --ziel virtuell:ZIEL.img [--kapazitaet BYTES] [--ja]
//       virtueller Datentraeger (Datei) fuer gefahrlose Pruefungen; --ja ueberspringt die Rueckfrage NUR virtuell.
//
// Sicherheit: Auf einen echten Datentraeger wird nur nach interaktiver, woertlicher Bestaetigung geschrieben; ein
// nicht entfernbarer oder Systemdatentraeger wird abgelehnt. Dieses Werkzeug formatiert nie von sich aus.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, createReadStream, existsSync, openSync, readFileSync, readSync, statSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';

const MIB = 1024 * 1024;

// ---------- Kernfunktionen (ohne Konsolenein-/ausgabe, damit testbar) ----------

export function sha256Datei(pfad) {
  const h = createHash('sha256');
  const fd = openSync(pfad, 'r');
  try {
    const puffer = Buffer.alloc(1 << 20);
    let n;
    while ((n = readSync(fd, puffer, 0, puffer.length, null)) > 0) h.update(puffer.subarray(0, n));
  } finally {
    closeSync(fd);
  }
  return h.digest('hex');
}

// SHA-256 ueber die ersten `bytes` Bytes einer Datei (fuer die Verifikation des geschriebenen Abbilds).
export function sha256Anfang(pfad, bytes) {
  const h = createHash('sha256');
  const fd = openSync(pfad, 'r');
  try {
    const puffer = Buffer.alloc(1 << 20);
    let rest = bytes;
    while (rest > 0) {
      const n = readSync(fd, puffer, 0, Math.min(puffer.length, rest), null);
      if (n <= 0) break;
      h.update(puffer.subarray(0, n));
      rest -= n;
    }
    return { sha: h.digest('hex'), gelesen: bytes - rest };
  } finally {
    closeSync(fd);
  }
}

// Bestaetigungstext: verlangt die Datentraegerkennung und einen Teil der Pruefsumme, damit niemand versehentlich
// den falschen Datentraeger bestaetigt.
export const bestaetigungstext = (zielkennung, sha) => `SCHREIBEN ${zielkennung} ${sha.slice(0, 12)}`;

export function groessePruefung(abbildBytes, kapazitaetBytes) {
  if (!Number.isFinite(kapazitaetBytes) || kapazitaetBytes <= 0) {
    return { ok: false, grund: 'Kapazität des Datenträgers unbekannt' };
  }
  if (abbildBytes > kapazitaetBytes) {
    return { ok: false, grund: `Abbild ${(abbildBytes / MIB).toFixed(1)} MiB größer als der Datenträger ${(kapazitaetBytes / MIB).toFixed(1)} MiB` };
  }
  return { ok: true, grund: `Abbild ${(abbildBytes / MIB).toFixed(1)} MiB passt auf ${(kapazitaetBytes / MIB).toFixed(1)} MiB` };
}

// Erwartete Pruefsumme aus einer SHA256SUMS.txt heraussuchen (Zeilen "<sha>  <name>").
export function erwarteteSumme(sha256sumsPfad, abbildName) {
  const text = readFileSync(sha256sumsPfad, 'utf8');
  for (const z of text.split(/\r?\n/)) {
    const m = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(z.trim());
    if (m && (m[2] === abbildName || m[2].endsWith(`/${abbildName}`) || m[2].endsWith(`\\${abbildName}`))) return m[1].toLowerCase();
  }
  return null;
}

// Virtueller Datenträger: schreibt das Abbild in eine Datei fester Kapazität (mit Nullen aufgefüllt), ohne
// Adminrechte und ohne echtes Gerät. Für gefahrlose Prüfungen des gesamten Ablaufs.
export function schreibeVirtuell({ abbild, ziel, kapazitaet }) {
  const abbildBytes = statSync(abbild).size;
  const kap = kapazitaet ?? abbildBytes;
  const g = groessePruefung(abbildBytes, kap);
  if (!g.ok) throw new Error(g.grund);
  const quelle = openSync(abbild, 'r');
  const senke = openSync(ziel, 'w');
  try {
    const puffer = Buffer.alloc(1 << 20);
    let n;
    while ((n = readSync(quelle, puffer, 0, puffer.length, null)) > 0) writeSync(senke, puffer, 0, n);
  } finally {
    closeSync(quelle);
    closeSync(senke);
  }
  return { abbildBytes, kapazitaet: kap };
}

// Verifikation: SHA-256 der ersten abbildBytes des Ziels muss der SHA-256 des Abbilds entsprechen.
export function verifiziere({ abbild, ziel }) {
  const abbildBytes = statSync(abbild).size;
  const shaAbbild = sha256Datei(abbild);
  const { sha: shaZiel, gelesen } = sha256Anfang(ziel, abbildBytes);
  return { ok: gelesen === abbildBytes && shaZiel === shaAbbild, bytes: abbildBytes, gelesen, sha_abbild: shaAbbild, sha_ziel: shaZiel };
}

// ---------- Windows-spezifisch (echte Datenträger) ----------

function ps(skript) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', skript], { encoding: 'utf8', windowsHide: true });
}

// Wechseldatenträger (USB) auflisten. Systemdatenträger und feste Platten bleiben außen vor.
export function listeDatentraeger() {
  const skript =
    "Get-Disk | Where-Object { $_.BusType -eq 'USB' -or $_.BusType -eq 'SD' } | " +
    'Select-Object Number, FriendlyName, Size, PartitionStyle, IsSystem, IsBoot, OperationalStatus, ' +
    '@{N=\'Volumes\';E={ (Get-Partition -DiskNumber $_.Number -ErrorAction SilentlyContinue | Get-Volume -ErrorAction SilentlyContinue | ' +
    'ForEach-Object { $_.DriveLetter } ) -join \',\' }} | ConvertTo-Json -Depth 3';
  const roh = ps(skript).trim();
  if (!roh) return [];
  const daten = JSON.parse(roh);
  return Array.isArray(daten) ? daten : [daten];
}

const admin = () => {
  try {
    return /True/.test(ps('[bool]([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)'));
  } catch {
    return false;
  }
};

export default { sha256Datei, sha256Anfang, bestaetigungstext, groessePruefung, erwarteteSumme, schreibeVirtuell, verifiziere, listeDatentraeger };

// ---------- CLI ----------

function zeige(t = '') { console.log(t); }

async function frage(text) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise((ok) => rl.question(`${text}: `, (a) => ok(a.trim())));
  } finally {
    rl.close();
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    abbild: { type: 'string' }, ziel: { type: 'string' }, kapazitaet: { type: 'string' },
    pruefsumme: { type: 'string' }, ja: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (values.help || !values.abbild) {
    zeige('node werkzeuge/usb-schreiben.mjs --abbild ABBILD.img [--ziel N|virtuell:DATEI] [--kapazitaet BYTES] [--pruefsumme SHA256SUMS.txt] [--ja]');
    return;
  }
  if (!existsSync(values.abbild)) throw new Error(`Abbild nicht gefunden: ${values.abbild}`);
  const abbildBytes = statSync(values.abbild).size;
  const abbildName = values.abbild.replace(/.*[\\/]/, '');
  const sha = sha256Datei(values.abbild);
  zeige(`Abbild:    ${values.abbild}`);
  zeige(`Größe:     ${(abbildBytes / MIB).toFixed(1)} MiB`);
  zeige(`SHA-256:   ${sha}`);
  if (values.pruefsumme) {
    const soll = erwarteteSumme(values.pruefsumme, abbildName);
    if (!soll) throw new Error(`Keine Prüfsumme für ${abbildName} in ${values.pruefsumme}`);
    if (soll !== sha) throw new Error(`Prüfsumme des Abbilds stimmt nicht (${values.pruefsumme})`);
    zeige('Prüfsumme des Abbilds bestätigt.');
  }

  // Virtueller Datenträger (gefahrlos, kein Gerät)
  if (values.ziel && values.ziel.startsWith('virtuell:')) {
    const ziel = values.ziel.slice('virtuell:'.length);
    const kapazitaet = values.kapazitaet ? Number(values.kapazitaet) : abbildBytes;
    const g = groessePruefung(abbildBytes, kapazitaet);
    zeige(`Ziel:      virtueller Datenträger ${ziel} (${(kapazitaet / MIB).toFixed(1)} MiB)`);
    zeige(`Prüfung:   ${g.grund}`);
    if (!g.ok) throw new Error('Abbild passt nicht auf den Datenträger');
    const token = bestaetigungstext(`virtuell:${ziel}`, sha);
    if (!values.ja) {
      zeige(`\nAlle Daten in ${ziel} werden überschrieben.`);
      const a = await frage(`Zum Fortfahren eingeben: ${token}`);
      if (a !== token) { zeige('Abgebrochen.'); process.exitCode = 1; return; }
    }
    schreibeVirtuell({ abbild: values.abbild, ziel, kapazitaet });
    const v = verifiziere({ abbild: values.abbild, ziel });
    zeige(`Geschrieben und verifiziert: ${v.ok ? 'OK' : 'FEHLER'} (${v.bytes} Bytes, SHA-256 ${v.sha_ziel.slice(0, 12)}…)`);
    zeige('Sichere Entnahme: Datei geschlossen.');
    if (!v.ok) process.exitCode = 1;
    return;
  }

  // Echte Datenträger
  const traeger = listeDatentraeger();
  if (!values.ziel) {
    zeige('\nWechseldatenträger (USB/SD):');
    if (!traeger.length) zeige('  keine gefunden. Stick einstecken und erneut ausführen.');
    for (const d of traeger) zeige(`  [${d.Number}] ${d.FriendlyName} – ${(d.Size / MIB).toFixed(0)} MiB${d.Volumes ? `, Laufwerke ${d.Volumes}` : ''}${d.IsSystem ? ' (SYSTEM!)' : ''}`);
    zeige('\nMit --ziel N den Datenträger wählen. Schreiben auf einen echten Datenträger erfordert Adminrechte.');
    return;
  }
  const nr = Number(values.ziel);
  const ziel = traeger.find((d) => d.Number === nr);
  if (!ziel) throw new Error(`Datenträger ${nr} ist kein Wechseldatenträger (USB/SD) oder nicht vorhanden`);
  if (ziel.IsSystem || ziel.IsBoot) throw new Error(`Datenträger ${nr} ist ein System-/Startdatenträger und wird abgelehnt`);
  const g = groessePruefung(abbildBytes, ziel.Size);
  zeige(`\nZiel:      [${nr}] ${ziel.FriendlyName}, ${(ziel.Size / MIB).toFixed(0)} MiB${ziel.Volumes ? `, Laufwerke ${ziel.Volumes} (werden gelöscht)` : ''}`);
  zeige(`Prüfung:   ${g.grund}`);
  if (!g.ok) throw new Error('Abbild passt nicht auf den Datenträger');
  if (!admin()) {
    zeige('\nKein Adminrecht. Zum tatsächlichen Schreiben PowerShell als Administrator starten und den Befehl erneut ausführen.');
    zeige('Es wurde nichts geschrieben.');
    process.exitCode = 1;
    return;
  }
  const token = bestaetigungstext(String(nr), sha);
  zeige(`\nACHTUNG: Alle Daten auf Datenträger ${nr} (${ziel.FriendlyName}) gehen verloren. Keine automatische Formatierung – das Abbild bringt seine eigene Partitionstabelle mit.`);
  const a = await frage(`Zum Fortfahren genau eingeben: ${token}`);
  if (a !== token) { zeige('Abgebrochen. Es wurde nichts geschrieben.'); process.exitCode = 1; return; }
  // Rohes Schreiben auf Wechselmedien: Set-Disk -IsOffline wird von Wechselmedien nicht unterstützt
  // ("Removable media cannot be set to offline"). Stattdessen die Volume(s) der Disk per
  // FSCTL_LOCK_VOLUME + FSCTL_DISMOUNT_VOLUME exklusiv sperren und aushängen, dann die Bytes roh auf
  // \\.\PhysicalDriveN schreiben. Die gesperrten Handles bleiben bis nach dem Schreiben offen.
  zeige('Schreibe … (das kann einige Minuten dauern)');
  const letters = String(ziel.Volumes || '').split(',').map((s) => s.trim()).filter(Boolean);
  const cs = [
    'using System;',
    'using System.IO;',
    'using System.Collections.Generic;',
    'using System.Runtime.InteropServices;',
    'using Microsoft.Win32.SafeHandles;',
    'public static class TvsRaw {',
    '  const uint GENERIC_READ=0x80000000, GENERIC_WRITE=0x40000000;',
    '  const uint FILE_SHARE_READ=1, FILE_SHARE_WRITE=2, OPEN_EXISTING=3;',
    '  const uint FSCTL_LOCK_VOLUME=0x00090018, FSCTL_DISMOUNT_VOLUME=0x00090020;',
    '  [DllImport("kernel32",SetLastError=true,CharSet=CharSet.Unicode)]',
    '  static extern SafeFileHandle CreateFileW(string n,uint a,uint s,IntPtr sa,uint c,uint f,IntPtr t);',
    '  [DllImport("kernel32",SetLastError=true)]',
    '  static extern bool DeviceIoControl(SafeFileHandle h,uint code,IntPtr ib,uint ibs,IntPtr ob,uint obs,out uint br,IntPtr ov);',
    '  static SafeFileHandle Open(string p){',
    '    var h=CreateFileW(p,GENERIC_READ|GENERIC_WRITE,FILE_SHARE_READ|FILE_SHARE_WRITE,IntPtr.Zero,OPEN_EXISTING,0,IntPtr.Zero);',
    '    if(h.IsInvalid) throw new IOException("CreateFile "+p+" Fehler "+Marshal.GetLastWin32Error());',
    '    return h;',
    '  }',
    '  public static void Write(int drive,string img,string[] letters){',
    '    var vol=new List<SafeFileHandle>();',
    '    foreach(var dl in letters){',
    '      var vh=Open("\\\\\\\\.\\\\"+dl+":"); uint br;',
    '      if(!DeviceIoControl(vh,FSCTL_LOCK_VOLUME,IntPtr.Zero,0,IntPtr.Zero,0,out br,IntPtr.Zero)) throw new IOException("LOCK "+dl+" Fehler "+Marshal.GetLastWin32Error());',
    '      if(!DeviceIoControl(vh,FSCTL_DISMOUNT_VOLUME,IntPtr.Zero,0,IntPtr.Zero,0,out br,IntPtr.Zero)) throw new IOException("DISMOUNT "+dl+" Fehler "+Marshal.GetLastWin32Error());',
    '      vol.Add(vh);',
    '    }',
    '    var ph=Open("\\\\\\\\.\\\\PhysicalDrive"+drive);',
    '    using(var dev=new FileStream(ph,FileAccess.ReadWrite))',
    '    using(var src=File.OpenRead(img)){',
    '      var buf=new byte[1<<20]; int r;',
    '      while((r=src.Read(buf,0,buf.Length))>0) dev.Write(buf,0,r);',
    '      dev.Flush(true);',
    '    }',
    '    foreach(var vh in vol) vh.Close();',
    '  }',
    '}',
  ].join('\n');
  const psHelfer = [
    `$ErrorActionPreference='Stop'`,
    `Add-Type -TypeDefinition @'`,
    cs,
    `'@`,
    `[TvsRaw]::Write(${nr}, ${JSON.stringify(values.abbild)}, @(${letters.map((l) => `'${l}'`).join(',')}))`,
  ].join('\n');
  const helferPfad = join(tmpdir(), `tvs-usbwrite-${process.pid}.ps1`);
  writeFileSync(helferPfad, psHelfer, 'utf8');
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', helferPfad], { stdio: 'inherit', windowsHide: true });
  } finally {
    try { unlinkSync(helferPfad); } catch { /* egal */ }
  }
  const v = verifiziere({ abbild: values.abbild, ziel: `\\\\.\\PhysicalDrive${nr}` });
  zeige(`Verifikation: ${v.ok ? 'OK' : 'FEHLER'} (${v.bytes} Bytes, SHA-256 ${v.sha_ziel.slice(0, 12)}…)`);
  zeige('Sichere Entnahme: Schreibpuffer geleert, Volume ausgehängt. Der Stick kann entfernt werden.');
  if (!v.ok) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('usb-schreiben.mjs')) {
  main().catch((e) => { console.error(`\n${e.message}`); process.exitCode = 1; });
}
