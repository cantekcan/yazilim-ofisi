import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'panel-'));
process.env.OFIS_ROOT = tmp;
await fs.mkdir(path.join(tmp, 'data'));
await fs.writeFile(path.join(tmp, 'data', 'agents.json'), JSON.stringify([
  { id: 'qa', unvan: 'QA', rol: 'r', model: 'groq' },
  { id: 'genel-yonetici', unvan: 'Genel Yönetici', rol: 'r', model: 'claude' },
]));
process.env.CLAUDE_BIN = process.execPath;
process.env.CLAUDE_PREARGS = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'fake-claude.mjs');
await fs.writeFile(path.join(tmp, '.env'), 'GROQ_API_KEY=gizli');

const { createServer } = await import('../server.js');
const server = createServer();
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.closeAllConnections?.(); server.close(); });

test('index.html ve three sunulur', async () => {
  assert.equal((await fetch(`${base}/`)).status, 200);
  const r = await fetch(`${base}/vendor/three/build/three.module.js`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /javascript/);
});

test('sunucu kodu, paket dosyaları ve kök dışı yollar sunulmaz', async () => {
  for (const p of ['/server.js', '/chat.js', '/package.json', '/node_modules/three/package.json', '/%2e%2e/data/agents.json', '/vendor/three/../../server.js', '/..%2f.env']) {
    const r = await fetch(`${base}${p}`);
    assert.equal(r.status, 404, p);
  }
});

test('POST reddedilir', async () => {
  assert.equal((await fetch(`${base}/api/snapshot`, { method: 'POST' })).status, 405);
});

test('SSE: durum dosyası değişince yeni snapshot gelir', async () => {
  const res = await fetch(`${base}/events`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const next = async (pred) => {
    for (;;) {
      const { value, done } = await Promise.race([
        reader.read(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('zaman aşımı')), 4000)),
      ]);
      if (done) throw new Error('akış kapandı');
      buf += dec.decode(value);
      const m = [...buf.matchAll(/event: snapshot\ndata: (.*)\n\n/g)].map((x) => JSON.parse(x[1])).find(pred);
      if (m) return m;
    }
  };
  const first = await next(() => true);
  assert.equal(first.agents[0].id, 'qa');
  // Atomik yazım: tmp + rename
  const f = path.join(tmp, 'data', 'office_state.json');
  await fs.writeFile(f + '.tmp', JSON.stringify({ agents: { qa: { status: 'working', task: 'test yazıyor' } } }));
  await fs.rename(f + '.tmp', f);
  const upd = await next((s) => s.state.agents?.qa?.status === 'working');
  assert.equal(upd.state.agents.qa.task, 'test yazıyor');
  await reader.cancel();
});

/* ---------- Genel Yönetici sohbeti ---------- */
const post = (p, body, headers = {}) =>
  fetch(`${base}${p}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base, ...headers },
    body: JSON.stringify(body ?? {}),
  });

async function openChatStream() {
  const res = await fetch(`${base}/events`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const events = [];
  (async () => {
    for (;;) {
      const { value, done } = await reader.read().catch(() => ({ done: true }));
      if (done) return;
      buf += dec.decode(value);
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const m = block.match(/^event: chat\ndata: (.*)$/m);
        if (m) events.push(JSON.parse(m[1]));
      }
    }
  })();
  const until = async (pred, ms = 5000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const hit = events.find(pred);
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error('olay gelmedi: ' + JSON.stringify(events.slice(-4)));
  };
  return { events, until, close: () => reader.cancel() };
}

test('sohbet: kötü Host, Origin ve içerik tipi reddedilir', async () => {
  assert.equal((await post('/api/chat', { text: 'x' }, { Origin: 'http://evil.example' })).status, 403);
  const noOrigin = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"text":"x"}' });
  assert.equal(noOrigin.status, 403);
  const form = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: base }, body: 'x' });
  assert.equal(form.status, 415);
  // DNS rebinding: Host başlığı bizim adresimiz değil
  const http = await import('node:http');
  const status = await new Promise((resolve) => {
    http.request({ host: '127.0.0.1', port: server.address().port, path: '/api/snapshot', headers: { Host: 'evil.example' } }, (r) => { r.resume(); resolve(r.statusCode); }).end();
  });
  assert.equal(status, 403);
});

test('sohbet: mesaj gider, yanıt ve araç akışı SSE ile gelir; ikinci mesaj oturumu sürdürür', async () => {
  const s = await openChatStream();
  assert.equal((await post('/api/chat', { text: '' })).status, 400);
  assert.equal((await post('/api/chat', { text: 'merhaba' })).status, 202);
  const a = await s.until((e) => e.type === 'item' && e.item.kind === 'assistant');
  assert.match(a.item.text, /Yanıt: merhaba \| resume=null \| persona=true \| ayar=true/);
  assert.ok(s.events.some((e) => e.type === 'item' && e.item.kind === 'tool' && /get_office_state/.test(e.item.text)));
  await s.until((e) => e.type === 'busy' && e.busy === false);

  assert.equal((await post('/api/chat', { text: 'ikinci' })).status, 202);
  const b = await s.until((e) => e.type === 'item' && e.item.kind === 'assistant' && /ikinci/.test(e.item.text));
  assert.match(b.item.text, /resume=sess-1 \| persona=false/);
  await s.until((e) => e.type === 'busy' && e.busy === false && s.events.filter((x) => x.type === 'busy' && x.busy === false).length >= 2);

  // Panel yeniden bağlanınca geçmiş gelir
  const s2 = await openChatStream();
  const log = await s2.until((e) => e.type === 'log');
  assert.ok(log.items.some((i) => i.kind === 'user' && i.text === 'merhaba'));
  s.close(); s2.close();
});

test('sohbet: meşgulken 409, durdurunca iş kesilir; hata mesajı gösterilir', async () => {
  const s = await openChatStream();
  assert.equal((await post('/api/chat', { text: 'YAVAS iş' })).status, 202);
  assert.equal((await post('/api/chat', { text: 'ikincisi' })).status, 409);
  assert.equal((await (await post('/api/chat/stop')).json()).stopped, true);
  await s.until((e) => e.type === 'item' && e.item.kind === 'error' && /Durduruldu/.test(e.item.text));
  await s.until((e) => e.type === 'busy' && e.busy === false && s.events.filter((x) => x.type === 'busy').length >= 2);

  assert.equal((await post('/api/chat', { text: 'HATA' })).status, 202);
  const err = await s.until((e) => e.type === 'item' && e.item.kind === 'error' && /kod 3/.test(e.item.text));
  assert.match(err.item.text, /sahte hata/);
  s.close();
});

test('sohbet: yönetici masası çalışırken working, sonra idle olur; yeni sohbet geçmişi siler', async () => {
  const s = await openChatStream();
  await new Promise((r) => setTimeout(r, 300)); // önceki testin kapanışı otursun
  assert.equal((await post('/api/chat', { text: 'YAVAS durum' })).status, 202);
  await new Promise((r) => setTimeout(r, 400));
  const during = JSON.parse(await fs.readFile(path.join(tmp, 'data', 'office_state.json'), 'utf8'));
  assert.equal(during.agents['genel-yonetici'].status, 'working');
  assert.match(during.agents['genel-yonetici'].task, /^Sohbet: /);
  await post('/api/chat/stop');
  await s.until((e) => e.type === 'busy' && e.busy === false);
  await new Promise((r) => setTimeout(r, 400));
  const after = JSON.parse(await fs.readFile(path.join(tmp, 'data', 'office_state.json'), 'utf8'));
  assert.equal(after.agents['genel-yonetici'].status, 'idle');

  assert.equal((await post('/api/chat/reset')).status, 200);
  await s.until((e) => e.type === 'reset');
  const saved = JSON.parse(await fs.readFile(path.join(tmp, 'data', 'chat.json'), 'utf8'));
  assert.deepEqual([saved.session_id, saved.log.length], [null, 0]);
  s.close();
});
