import test from 'node:test';
import assert from 'node:assert/strict';
import { createGroq, parseJsonLoose, parseRetryAfter } from '../src/groq.js';

const cfg = {
  apiKey: 'test-key', model: 'openai/gpt-oss-120b', baseUrl: 'http://x',
  tokensPerMinute: 7000, requestsPerMinute: 28, chunkChars: 10000,
};
const resp = (status, body = {}, headers = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: { get: (k) => headers[k.toLowerCase()] ?? null },
  json: async () => body,
  text: async () => JSON.stringify(body),
});
const okBody = (content) => ({ choices: [{ message: { content } }] });

test('parseRetryAfter çeşitli biçimleri çözer', () => {
  assert.equal(parseRetryAfter('3'), 3000);
  assert.equal(parseRetryAfter('2.5'), 2500);
  assert.equal(parseRetryAfter('1m30s'), 90000);
  assert.equal(parseRetryAfter(null), 2000);
  assert.equal(parseRetryAfter('99999'), 120000);
});

test('parseJsonLoose kod çitini ve fazla metni tolere eder', () => {
  assert.deepEqual(parseJsonLoose('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJsonLoose('Sonuç: {"a":2} bitti'), { a: 2 });
  assert.throws(() => parseJsonLoose('json değil'));
});

test('429 gelince retry-after kadar bekleyip tekrar dener', async () => {
  const calls = [];
  const sleeps = [];
  const responses = [resp(429, {}, { 'retry-after': '7' }), resp(200, okBody('selam'))];
  const groq = createGroq({
    config: cfg,
    fetchFn: async (url, init) => { calls.push(JSON.parse(init.body)); return responses.shift(); },
    sleep: async (ms) => { sleeps.push(ms); },
  });
  assert.equal(await groq.chat({ system: 's', user: 'u' }), 'selam');
  assert.equal(calls.length, 2);
  assert.deepEqual(sleeps, [7000]);
  assert.equal(calls[0].reasoning_effort, 'low');
});

test('anahtar yoksa istek atmadan hata verir', async () => {
  let called = false;
  const groq = createGroq({ config: { ...cfg, apiKey: '' }, fetchFn: async () => { called = true; } });
  await assert.rejects(groq.chat({ system: 's', user: 'u' }), /GROQ_API_KEY/);
  assert.equal(called, false);
});

test('dakika başına istek sınırı aşılınca bekler', async () => {
  let t = 0;
  const sleeps = [];
  const groq = createGroq({
    config: { ...cfg, requestsPerMinute: 2 },
    now: () => t,
    sleep: async (ms) => { sleeps.push(ms); t += ms; },
    fetchFn: async () => resp(200, okBody('ok')),
  });
  for (let i = 0; i < 3; i++) await groq.chat({ system: 's', user: 'u', maxTokens: 10 });
  assert.equal(sleeps.length, 1);
  assert.ok(sleeps[0] >= 60000);
});

test('429 üst üste gelirse sınırlı denemeden sonra hata verir', async () => {
  let t = 0; // sahte saat: sleep saati ilerletir, gerçek zaman beklenmez
  const groq = createGroq({
    config: cfg, maxRetries: 2,
    now: () => t,
    fetchFn: async () => resp(429, {}, { 'retry-after': '1' }),
    sleep: async (ms) => { t += ms; },
  });
  await assert.rejects(groq.chat({ system: 's', user: 'u' }), /429/);
});
