// Kleiner Client für das DevTools-Protokoll, nur gegen 127.0.0.1.
import { setTimeout as warte } from 'node:timers/promises';

export async function seiten(port) {
  return (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(3000) })).json();
}

export async function verbinde(seite) {
  const url = new URL(seite.webSocketDebuggerUrl);
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('DevTools nur lokal');
  const ws = new WebSocket(url);
  await new Promise((ok, fehler) => {
    ws.onopen = ok;
    ws.onerror = () => fehler(new Error('DevTools nicht erreichbar'));
  });

  let id = 0;
  const offen = new Map();
  const ereignisse = [];
  // Netzwerkereignisse nur, wenn Network.enable gesendet wurde (Diagnose); die letzten 2000 bleiben.
  const netz = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id && offen.has(m.id)) {
      offen.get(m.id)(m);
      offen.delete(m.id);
    } else if (m.method?.startsWith('Network.')) {
      const p = m.params ?? {};
      netz.push({ zeit: new Date().toISOString(), art: m.method.slice(8), id: p.requestId,
        url: p.request?.url ?? p.response?.url, status: p.response?.status, fehler: p.errorText, abgebrochen: p.canceled });
      if (netz.length > 2000) netz.shift();
    } else if (m.method === 'Runtime.exceptionThrown') {
      ereignisse.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      ereignisse.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    }
  };

  const sende = (method, params = {}) => new Promise((ok, fehler) => {
    id += 1;
    const n = id;
    const timer = setTimeout(() => {
      offen.delete(n);
      fehler(new Error(`Zeitüberschreitung: ${method}`));
    }, 15000);
    offen.set(n, (m) => {
      clearTimeout(timer);
      if (m.error) fehler(new Error(`${method}: ${m.error.message}`));
      else ok(m.result);
    });
    ws.send(JSON.stringify({ id: n, method, params }));
  });

  await sende('Runtime.enable');

  return {
    sende,
    fehler: ereignisse,
    netz,
    async werte(ausdruck) {
      const r = await sende('Runtime.evaluate', { expression: ausdruck, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    },
    async klicke(x, y) {
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await sende('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 });
        await warte(40);
      }
    },
    async bild() {
      const nimm = async (extra) =>
        Buffer.from((await sende('Page.captureScreenshot', { format: 'png', ...extra })).data, 'base64');
      const b = await nimm({});
      // Chromium 79 liefert aus der Oberfläche teils eine leere weiße Fläche, dann die Fensteraufnahme nehmen.
      return b.length < 6000 ? nimm({ fromSurface: false }) : b;
    },
    schliesse: () => ws.close(),
  };
}
