// Messung zu test/erkennung.test.js:74 (2026-11-29). Bildet den Testablauf nach, ohne Test oder Zeitgrenze zu aendern:
// lokaler HTTP-Server auf 127.0.0.1, dann (1) der echte Aufruf holeBeschreibung('/gut') aus src/erkennung/ssdp.js mit
// Standardgrenze 1500 ms und (2) ein identischer fetch, der den Fehler NICHT verschluckt (Fehlername, Dauer).
// Ausgabe: eine JSON-Zeile je Prozess. Aufruf: node lauf.mjs <kennung>
import { createServer } from 'node:http';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
const t0 = performance.now();
const { holeBeschreibung } = await import('file:///F:/Projekte/TV-SMARTTV/src/erkennung/ssdp.js');
const tImport = performance.now();
const h = monitorEventLoopDelay({ resolution: 10 }); h.enable();
const server = createServer((req, res) => res.end('<root><manufacturer>Beispiel &amp; Co</manufacturer><modelName>TV-9</modelName></root>'));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const tListen = performance.now();
const url = `http://127.0.0.1:${server.address().port}/gut`;
const a = performance.now();
const r = await holeBeschreibung(url, '127.0.0.1');
const echtMs = performance.now() - a;
const b = performance.now();
let fehler = null;
try { const x = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(1500) }); await x.text(); } catch (e) { fehler = `${e.name}: ${e.message}`; }
const zweitMs = performance.now() - b;
h.disable(); server.closeAllConnections(); server.close();
console.log(JSON.stringify({
  id: process.argv[2], import_ms: +(tImport - t0).toFixed(1), listen_ms: +(tListen - tImport).toFixed(1),
  erster_aufruf_ms: +echtMs.toFixed(1), erster_ok: r?.hersteller === 'Beispiel & Co', zweiter_fetch_ms: +zweitMs.toFixed(1), zweiter_fehler: fehler,
  eventloop_max_ms: +(h.max / 1e6).toFixed(1), eventloop_p99_ms: +(h.percentile(99) / 1e6).toFixed(1),
}));
