import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.OFIS_ROOT ? path.resolve(process.env.OFIS_ROOT) : path.resolve(HERE, '..');
const DATA = path.join(ROOT, 'data');
const PORT = Number(process.env.PORT) || 3333;
const HOST = process.env.HOST || '127.0.0.1';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

// Yalnızca bu önekler diskten sunulur; hepsi kendi kökü içinde kalmak zorundadır.
const MOUNTS = [
  ['/vendor/three/', path.join(HERE, 'node_modules', 'three')],
  ['/', HERE],
];
const BLOCKED = new Set(['server.js', 'package.json', 'package-lock.json', 'test']);

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export async function snapshot() {
  const [agents, state, tasks] = await Promise.all([
    readJson(path.join(DATA, 'agents.json'), []),
    readJson(path.join(DATA, 'office_state.json'), { agents: {} }),
    readJson(path.join(DATA, 'tasks.json'), { tasks: [] }),
  ]);
  return { agents, state, tasks: Array.isArray(tasks) ? tasks : tasks.tasks ?? [], at: new Date().toISOString() };
}

function safeFile(urlPath) {
  let p;
  try {
    p = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (p.includes('\0')) return null;
  for (const [prefix, base] of MOUNTS) {
    if (!p.startsWith(prefix)) continue;
    const rel = p === '/' ? 'index.html' : p.slice(prefix.length);
    const abs = path.resolve(base, rel);
    if (abs !== base && !abs.startsWith(base + path.sep)) return null;
    const first = path.relative(base, abs).split(path.sep)[0];
    if (prefix === '/' && (BLOCKED.has(first) || first === 'node_modules')) return null;
    return abs;
  }
  return null;
}

const clients = new Set();
async function broadcast() {
  if (!clients.size) return;
  const payload = `event: snapshot\ndata: ${JSON.stringify(await snapshot())}\n\n`;
  for (const res of clients) res.write(payload);
}

export function createServer() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET') {
      res.writeHead(405).end();
      return;
    }
    if (url.pathname === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write(`retry: 2000\nevent: snapshot\ndata: ${JSON.stringify(await snapshot())}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url.pathname === '/api/snapshot') {
      res.writeHead(200, { 'Content-Type': TYPES['.json'] }).end(JSON.stringify(await snapshot()));
      return;
    }
    const file = safeFile(url.pathname);
    if (!file) {
      res.writeHead(404).end('Bulunamadı');
      return;
    }
    try {
      const body = await fsp.readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end('Bulunamadı');
    }
  });

  // Atomik yazım (tmp + rename) dosya izlemeyi bozmasın diye klasör izlenir.
  let timer;
  let watcher;
  try {
    fs.mkdirSync(DATA, { recursive: true });
    watcher = fs.watch(DATA, (_evt, name) => {
      if (name && !/^(office_state|tasks|agents)\.json$/.test(name)) return;
      clearTimeout(timer);
      timer = setTimeout(() => broadcast().catch(() => {}), 60);
    });
  } catch (err) {
    console.error('Dosya izleme başlatılamadı:', err.message);
  }
  const beat = setInterval(() => {
    for (const res of clients) res.write(': ping\n\n');
  }, 25000);
  server.on('close', () => {
    watcher?.close();
    clearInterval(beat);
    clearTimeout(timer);
    for (const res of clients) res.end();
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer().listen(PORT, HOST, () => console.log(`Yazılım Ofisi paneli: http://${HOST}:${PORT}`));
}
