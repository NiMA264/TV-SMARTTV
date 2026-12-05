// Prüfwerkzeuge: fehlende Ergebnisse zählen nie als bestanden, nur eigene Prozesse werden beendet.
import assert from 'node:assert/strict';
import test from 'node:test';
import { eigeneAusListe } from '../werkzeuge/eigene-prozesse.mjs';
import { eigeneQemuAusListe } from '../werkzeuge/os-abnahme.mjs';
import { ordneDumpEin } from '../werkzeuge/uiautomator-diagnose.mjs';

test('QEMU: nur der Prozess mit der eigenen Seriell-Datei', () => {
  const eigen = '/mnt/f/Projekte/TV-SMARTTV/docs/nachweise/0.7.0/os/lauf-x/a-haupt-seriell.log';
  const ps = [
    '  101 sh /mnt/f/Projekte/TV-SMARTTV/os/bauhost/qemu-lauf.sh /opt/x.qcow2 ' + eigen,
    `  202 qemu-system-x86_64 -M q35 -serial file:${eigen} -qmp tcp:127.0.0.1:47123,server`,
    '  303 qemu-system-x86_64 -M q35 -serial file:/mnt/f/Fremd/seriell.log',
    `  404 qemu-system-x86_64 -serial file:${eigen}.alt`,
    '  505 /usr/bin/qemu-system-aarch64 -M virt -serial file:/tmp/anders.log',
  ].join('\n');
  // 101 ist die Startschale, nicht QEMU; 404 nennt nur einen längeren Dateinamen mit gleichem Anfang.
  assert.deepEqual(eigeneQemuAusListe(ps, eigen), [202]);
  assert.throws(() => eigeneQemuAusListe(ps, ''), /Seriell/);
});

test('uiautomator: nur ein echter Baum ist ein Ergebnis', () => {
  assert.equal(ordneDumpEin('UI hierchary dumped to: /data/local/tmp/tvs.xml', '<?xml?><hierarchy rotation="0"></hierarchy>'), 'baum');
  assert.equal(ordneDumpEin('ERROR: null root node returned by UiTestAutomationBridge.', ''), 'kein-wurzelknoten');
  assert.equal(ordneDumpEin('ERROR: could not get idle state.', 'cat: /data/local/tmp/tvs.xml: No such file or directory'), 'nie-ruhig');
  assert.equal(ordneDumpEin('Killed', ''), 'abbruch');
  assert.equal(ordneDumpEin('', 'cat: /data/local/tmp/tvs.xml: No such file or directory'), 'keine-datei');
  assert.equal(ordneDumpEin('', ''), 'keine-datei');
  assert.equal(ordneDumpEin('etwas anderes', '<xml/>'), 'unbekannt');
});

test('Prozesse: nur die mit eigenem Arbeitsordner werden ausgewählt', () => {
  const ordner = 'F:\\Projekte\\TV-SMARTTV\\.toolchain\\webos\\abnahme-AbC123';
  const liste = [
    { ProcessId: 1, ExecutablePath: `${ordner}\\temp\\x\\webOS_TV_6.0_Simulator.exe`, CommandLine: null },
    { ProcessId: 2, ExecutablePath: 'F:\\Projekte\\TV-SMARTTV\\.toolchain\\webos\\sim-6.0\\webOS_TV_6.0_Simulator.exe',
      CommandLine: `"…exe" --user-data-dir=${ordner.toLowerCase()}\\profil --type=renderer` },
    { ProcessId: 3, ExecutablePath: 'C:\\Fremd\\webOS_TV_6.0_Simulator.exe', CommandLine: '"…exe" --user-data-dir=C:\\Fremd\\profil' },
    { ProcessId: 4, ExecutablePath: null, CommandLine: null },
    { ProcessId: 5, ExecutablePath: `${ordner}-anders\\x.exe`, CommandLine: '' },
  ];
  // 5 liegt in einem Ordner mit gleichem Namensanfang und gehört nicht dazu.
  assert.deepEqual(eigeneAusListe(liste, ordner), [1, 2]);
  assert.deepEqual(eigeneAusListe(liste, `${ordner}\\`), [1, 2]);
  assert.throws(() => eigeneAusListe(liste, ''), /Arbeitsordner/);
  assert.throws(() => eigeneAusListe(liste, 'F:\\'), /Arbeitsordner/);
});
