import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'panel-'));
process.env.OFIS_ROOT = tmp;
await fs.mkdir(path.join(tmp, 'data'));
await fs.writeFile(path.join(tmp, 'data', 'agents.json'), JSON.stringify([{ id: 'qa', unvan: 'QA', rol: 'r', model: 'groq' }]));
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
  for (const p of ['/server.js', '/package.json', '/node_modules/three/package.json', '/%2e%2e/data/agents.json', '/vendor/three/../../server.js', '/..%2f.env']) {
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
      const m = [...buf.matchAll(/data: (.*)\n\n/g)].map((x) => JSON.parse(x[1])).find(pred);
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
