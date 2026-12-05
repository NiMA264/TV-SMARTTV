import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saubereBeobachtung } from '../src/assistent/server.js';

test('Eingetipptes gilt nie als Selbstauskunft des Geräts', () => {
  const b = saubereBeobachtung({ marke: 'X', board: 'B1', firmware: '1.0', quelle: 'Debug-Verbindung' });
  assert.deepEqual([b.board, b.firmware, b.quelle], ['B1', '1.0', undefined]);
});
