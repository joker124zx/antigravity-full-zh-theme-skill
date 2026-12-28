import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';

const HOME = os.homedir();
const SCRIPTS_DIR = path.join(HOME, '.gemini', 'antigravity', 'scripts');
const APPDATA = process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming');
const PORT_FILE = path.join(APPDATA, 'Antigravity', 'DevToolsActivePort');
const EXE = path.join(SCRIPTS_DIR, 'ag-badge.exe');
const LOG = path.join(os.tmpdir(), 'ag-badge.log');

function log(msg) {
  try { fs.appendFileSync(LOG, new Date().toLocaleTimeString() + ' ' + msg + '\n', 'utf8'); } catch {}
}

let lastCount = -1;
let running = false;
let pending = null;
function setBadge(count) {
  if (count === lastCount && pending === null) return;
  pending = count;
  flush();
}
function flush() {
  if (running || pending === null) return;
  const c = pending;
  pending = null;
  if (c === lastCount) return;
  running = true;
  lastCount = c;
  execFile(EXE, [String(c)], { windowsHide: true, timeout: 4000 }, (err) => {
    running = false;
    log('badge=' + c + (err ? ' err=' + err.message : ' ok'));
    if (pending !== null) flush();
  });
}

let ws = null;
let wsUrl = '';
let seq = 1;
let lastReq = 0;

function ensureWs(url) {
  if (ws && wsUrl === url && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return ws;
  if (ws) { try { ws.close(); } catch {} ws = null; }
  wsUrl = url;
  const s = new WebSocket(url);
  s.addEventListener('open', () => log('ws open ' + url.slice(-10)));
  s.addEventListener('message', (ev) => {
    try {
      const m = JSON.parse(String(ev.data));
      if (lastReq && m.id === lastReq) {
        const v = m.result?.result?.value;
        if (typeof v === 'number' && v >= 0) setBadge(v);
      }
    } catch {}
  });
  const dead = () => { if (ws === s) { ws = null; wsUrl = ''; } };
  s.addEventListener('close', dead);
  s.addEventListener('error', dead);
  ws = s;
  return s;
}

async function tick() {
  if (!fs.existsSync(PORT_FILE) || !fs.existsSync(EXE)) return;
  try {
    const port = parseInt(fs.readFileSync(PORT_FILE, 'utf8').trim().split(/\r?\n/)[0], 10);
    if (!Number.isFinite(port) || port <= 0) return;
    const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1000) }).catch(() => null);
    if (!res || !res.ok) return;
    const list = await res.json().catch(() => []);
    const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl && /127\.0\.0\.1|localhost/.test(String(t.url || '')));
    if (!page) return;
    const s = ensureWs(page.webSocketDebuggerUrl);
    if (s.readyState === WebSocket.OPEN) {
      lastReq = ++seq;
      s.send(JSON.stringify({
        id: lastReq,
        method: 'Runtime.evaluate',
        params: {
          expression: "typeof window.__ag_scan_done_badge === 'function' ? window.__ag_scan_done_badge() : -1",
          returnByValue: true
        }
      }));
    }
  } catch {}
}

log('watcher started pid=' + process.pid);
tick();
setInterval(tick, 1200);
