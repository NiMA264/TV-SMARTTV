// Der persönliche adb-Schlüssel ist nur für Emulatoren freigegeben.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OHNE_USB, adbUmgebung, istBeschraenkt } from '../plattformen/androidtv/adb.js';

const gut = `adb -L tcp:5137 fork-server server --reply-fd 596 --one-device ${OHNE_USB}`;
const FAELLE = {
  'beschränkter Server': [gut, true],
  'beschränkter neben fremdem Port': [`adb -L tcp:5037 fork-server server\n${gut}`, true],
  'ohne USB-Sperre': ['adb -L tcp:5137 fork-server server --reply-fd 5', false],
  'echtes Gerät freigegeben': ['adb -L tcp:5137 fork-server server --one-device R58M1', false],
  'zwei Server auf dem Port': [`${gut}\nadb -L tcp:127.0.0.1:5137 server nodaemon`, false],
  'nur anderer Port': [`adb -L tcp:51370 fork-server server --one-device ${OHNE_USB}`, false],
  'kein Server': ['', false],
};
for (const [name, [prozesse, soll]] of Object.entries(FAELLE)) {
  test(`adb-Schutz: ${name}`, () => assert.equal(istBeschraenkt(prozesse), soll));
}

test('fremde Umgebungsvariablen lenken adb nicht um', () => {
  const e = adbUmgebung({
    Path: 'x', ADB_SERVER_SOCKET: 'tcp:fremd:1', adb_vendor_keys: 'k', ANDROID_SERIAL: 'TV', ANDROID_ADB_SERVER_ADDRESS: 'fremd',
  });
  assert.deepEqual(Object.keys(e).sort(), ['ADB_MDNS_AUTO_CONNECT', 'ANDROID_ADB_SERVER_PORT', 'ANDROID_USER_HOME', 'Path']);
});
