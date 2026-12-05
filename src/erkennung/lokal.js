// Was der PC selbst sieht: Bildschirmkennung (EDID) über HDMI und Debug-Geräte an USB. Nur lesend.
import { execFile } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { einzeilig } from '../kern/text.js';

const ausfuehren = promisify(execFile);

// Fester Befehl ohne Eingaben von außen. Seriennummern werden nicht abgefragt.
const WINDOWS = `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
function T($a) { if ($a) { -join ($a | Where-Object { $_ -gt 0 } | ForEach-Object { [char]$_ }) } else { '' } }
$b = @(Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorID -ErrorAction SilentlyContinue | ForEach-Object {
  @{ kennung = (T $_.ManufacturerName); name = (T $_.UserFriendlyName); jahr = [int]$_.YearOfManufacture }
})
$u = @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.Class -eq 'AndroidUsbDeviceClass' } | ForEach-Object {
  @{ name = [string]$_.FriendlyName }
})
@{ bildschirme = $b; usb = $u } | ConvertTo-Json -Depth 4 -Compress
`;

export function parseEdid(b) {
  if (b.length < 128 || !b.subarray(0, 8).equals(Buffer.from([0, 255, 255, 255, 255, 255, 255, 0]))) return null;
  const id = b.readUInt16BE(8);
  const kennung = [10, 5, 0].map((s) => String.fromCharCode(64 + ((id >> s) & 31))).join('');
  let name = '';
  for (let i = 54; i <= 108; i += 18) {
    if (b[i] === 0 && b[i + 1] === 0 && b[i + 3] === 0xfc) name = b.toString('latin1', i + 5, i + 18).split('\n')[0].trim();
  }
  return { kennung: einzeilig(kennung), name: einzeilig(name), jahr: b[17] ? 1990 + b[17] : 0 };
}

export async function sucheLokal(system = process.platform) {
  try {
    if (system === 'win32') {
      const { stdout } = await ausfuehren(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(WINDOWS, 'utf16le').toString('base64')],
        { timeout: 30000, windowsHide: true },
      );
      const r = JSON.parse(stdout.trim());
      return {
        bildschirme: r.bildschirme.map((b) => ({ kennung: einzeilig(b.kennung), name: einzeilig(b.name), jahr: b.jahr })),
        usb: r.usb.map((u) => ({ name: einzeilig(u.name) })),
        warnungen: [],
      };
    }
    if (system === 'linux') {
      const bildschirme = [];
      for (const port of readdirSync('/sys/class/drm')) {
        try {
          const edid = parseEdid(readFileSync(join('/sys/class/drm', port, 'edid')));
          if (edid) bildschirme.push(edid);
        } catch {
          // Anschluss ohne EDID.
        }
      }
      return { bildschirme, usb: [], warnungen: ['USB-Erkennung ist unter Linux noch nicht implementiert.'] };
    }
    return { bildschirme: [], usb: [], warnungen: [`Lokale Erkennung ist für ${system} nicht implementiert.`] };
  } catch (e) {
    return { bildschirme: [], usb: [], warnungen: [`Lokale Erkennung fehlgeschlagen: ${e.code ?? e.name}`] };
  }
}
