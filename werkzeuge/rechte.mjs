// Liest nur, wer das Projekt ändern darf: node werkzeuge/rechte.mjs
// Ändert nie Rechte, das macht der Besitzer.
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WURZEL } from '../src/kern/katalog.js';

const ORTE = ['.', '.schluessel', 'vertrauen', 'werkzeuge', 'src', '.git'];
const SYSTEM = ['S-1-5-18', 'S-1-5-32-544'];
// Schreiben, Anhängen, Attribute, Löschen, Rechte und Besitz ändern, dazu GENERIC_ALL und GENERIC_WRITE.
const AENDERN = 0x2 | 0x4 | 0x10 | 0x40 | 0x100 | 0x10000 | 0x40000 | 0x80000 | 0x10000000 | 0x40000000;

// ich: SID des Besitzers. eintraege: { ort, sid, rechte, erlaubt }.
export function bewerteRechte(ich, eintraege) {
  if (!/^S-1-5-21-/.test(ich ?? '') || !eintraege?.length) return { sicher: false, fremde: [], grund: 'Rechte nicht lesbar' };
  const erlaubt = new Set([ich, ...SYSTEM]);
  const fremde = eintraege.filter((e) => e.erlaubt && !erlaubt.has(e.sid) && (Number(e.rechte) & AENDERN) !== 0);
  return { sicher: fremde.length === 0, fremde, grund: fremde.length ? 'Andere Konten dürfen ändern' : '' };
}

export function projektrechte(wurzel = WURZEL) {
  if (process.platform !== 'win32') return Promise.resolve({ sicher: false, fremde: [], grund: 'Nur unter Windows prüfbar' });
  const skript = `
$ErrorActionPreference = 'Stop'
$art = [System.Security.Principal.SecurityIdentifier]
$aus = @(foreach ($ort in @(${ORTE.map((o) => `'${o}'`).join(',')})) {
  $acl = Get-Acl -LiteralPath (Join-Path $env:TVS_WURZEL $ort)
  foreach ($r in $acl.GetAccessRules($true, $true, $art)) {
    [pscustomobject]@{ ort = $ort; sid = $r.IdentityReference.Value; rechte = [int]$r.FileSystemRights; erlaubt = ($r.AccessControlType -eq 'Allow') }
  }
})
[pscustomobject]@{ ich = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value; eintraege = $aus } | ConvertTo-Json -Depth 4 -Compress`;
  const exe = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  // Eine geerbte Modulliste von PowerShell 7 verhindert hier das Laden von Get-Acl.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PSMODULEPATH'));
  return new Promise((fertig) => {
    execFile(exe, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(skript, 'utf16le').toString('base64')],
      { env: { ...env, TVS_WURZEL: wurzel }, timeout: 30000, windowsHide: true, encoding: 'utf8', maxBuffer: 2e6 },
      (e, stdout) => {
        try {
          if (e) throw e;
          const r = JSON.parse(stdout);
          fertig(bewerteRechte(r.ich, r.eintraege));
        } catch (fehler) {
          fertig({ sicher: false, fremde: [], grund: `Rechte nicht lesbar: ${fehler.message}` });
        }
      });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await projektrechte();
  console.log(r.sicher ? 'ABGESICHERT: nur Besitzer, SYSTEM und Administratoren dürfen ändern' : `NICHT ABGESICHERT: ${r.grund}`);
  for (const f of r.fremde) console.log(`  ${f.ort}: ${f.sid}`);
  process.exitCode = r.sicher ? 0 : 1;
}
