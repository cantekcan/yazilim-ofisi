import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ROOT, modül yüklenmeden önce geçici bir klasöre yönlendirilir.
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'ofis-'));
process.env.OFIS_ROOT = tmp;
await fs.mkdir(path.join(tmp, 'data'));
await fs.mkdir(path.join(tmp, 'projects', 'demo'), { recursive: true });
await fs.mkdir(path.join(tmp, 'node_modules'));
await fs.copyFile(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data', 'agents.json'),
  path.join(tmp, 'data', 'agents.json'),
);
await fs.writeFile(path.join(tmp, 'ornek.js'), 'export const topla = (a, b) => a + b;\n');
await fs.writeFile(path.join(tmp, '.env'), 'GROQ_API_KEY=gizli\n');
await fs.writeFile(path.join(tmp, 'node_modules', 'x.js'), '1');

const { setAgentStatus, readState, listProjects } = await import('../src/state.js');
const { resolveInside, reviewDiff, generateStories, generateTests, generateDocs } = await import('../src/tools.js');

const fakeGroq = (...replies) => ({ chat: async () => replies.shift() });

test('set_agent_status durumu yazar ve geçmişi 10 ile sınırlar', async () => {
  for (let i = 0; i < 12; i++) {
    await setAgentStatus({ agent: 'backend', status: 'working', task: `iş ${i}`, project: 'demo', branch: 'story/1' });
  }
  const s = await readState();
  assert.equal(s.agents.backend.task, 'iş 11');
  assert.equal(s.agents.backend.history.length, 10);
  assert.equal(s.agents.backend.history[0].task, 'iş 11');
  assert.equal(s.agents.backend.branch, 'story/1');
  assert.equal(s.agents.qa.status, 'idle');
  assert.ok(!(await fs.readdir(path.join(tmp, 'data'))).some((f) => f.endsWith('.tmp')));
});

test('eşzamanlı yazımlar birbirini ezmez', async () => {
  await Promise.all(['analist', 'mimar', 'qa'].map((agent) => setAgentStatus({ agent, status: 'working', task: agent })));
  const s = await readState();
  for (const a of ['analist', 'mimar', 'qa']) assert.equal(s.agents[a].task, a);
});

test('bilinmeyen ajan reddedilir', async () => {
  await assert.rejects(setAgentStatus({ agent: 'yok', status: 'idle' }), /Bilinmeyen ajan/);
});

test('list_projects projects/ altını listeler', async () => {
  const p = await listProjects();
  assert.deepEqual(p.map((x) => x.ad), ['demo']);
});

test('resolveInside kök dışı, .env ve node_modules yollarını reddeder', async () => {
  assert.ok((await resolveInside('ornek.js')).endsWith('ornek.js'));
  await assert.rejects(resolveInside('../../etc/passwd'), /bulunamadı|içindeki/);
  // Windows'ta bu yol C:\\etc\\passwd olur ve bulunamaz; her iki durumda da reddedilmesi yeterli.
  await assert.rejects(resolveInside('/etc/passwd'), /bulunamadı|içindeki/);
  await assert.rejects(resolveInside('.env'), /gönderilemez/);
  await assert.rejects(resolveInside('node_modules/x.js'), /gönderilemez/);
});

test('reviewDiff: tek parçada Uygun', async () => {
  const r = await reviewDiff(fakeGroq('{"sonuc":"Uygun","gerekceler":[]}'), 'diff --git a/x b/x\n+1\n');
  assert.deepEqual(r, { sonuc: 'Uygun', gerekceler: [] });
});

test('reviewDiff: bir parça Düzeltilmeli ise genel sonuç Düzeltilmeli', async () => {
  const big = ('diff --git a/a.js b/a.js\n' + '+x\n'.repeat(4000)) + ('diff --git a/b.js b/b.js\n' + '+y\n'.repeat(4000));
  const groq = fakeGroq(
    '{"sonuc":"Uygun","gerekceler":[]}',
    '{"sonuc":"Düzeltilmeli","gerekceler":["SQL enjeksiyonu"]}',
    '{"sonuc":"Uygun","gerekceler":[]}',
    '{"sonuc":"Uygun","gerekceler":[]}',
  );
  const r = await reviewDiff(groq, big);
  assert.equal(r.sonuc, 'Düzeltilmeli');
  assert.match(r.gerekceler[0], /SQL enjeksiyonu/);
});

test('reviewDiff: bozuk JSON bir kez yeniden denenir', async () => {
  const r = await reviewDiff(fakeGroq('bozuk', '{"sonuc":"Uygun","gerekceler":[]}'), '+a');
  assert.equal(r.sonuc, 'Uygun');
});

test('reviewDiff: geçersiz sonuc değeri kabul edilmez', async () => {
  await assert.rejects(reviewDiff(fakeGroq('{"sonuc":"belki"}', '{"sonuc":"belki"}'), '+a'), /geçerli JSON/);
});

test('generateStories id ve alanları normalize eder', async () => {
  const r = await generateStories(fakeGroq('{"stories":[{"baslik":"Giriş","hikaye":"h","kabul_kriterleri":["a"]}]}'), 'giriş ekranı');
  assert.equal(r.stories[0].id, 'US-1');
  assert.equal(r.stories[0].oncelik, 'orta');
});

test('generateTests dosyayı okuyup çıktıyı döndürür', async () => {
  let seen;
  const groq = { chat: async (a) => { seen = a; return '# Senaryolar'; } };
  assert.equal(await generateTests(groq, 'ornek.js'), '# Senaryolar');
  assert.match(seen.user, /topla/);
});

test('generateDocs türü doğrular ve markdown döndürür', async () => {
  let seen;
  const groq = { chat: async (a) => { seen = a; return '# Proje'; } };
  assert.equal(await generateDocs(groq, 'readme', 'Komut: npm test'), '# Proje');
  assert.match(seen.system, /README/);
  await assert.rejects(generateDocs(groq, 'blog', 'x'), /kind/);
  await assert.rejects(generateDocs(groq, 'readme', ' '), /boş/);
});
