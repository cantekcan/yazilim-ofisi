import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.OFIS_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'tasks-'));
const { add, set, load } = await import('./tasks.mjs');

test('add story ekler, tekrar eklemeyi reddeder', () => {
  assert.equal(add('demo', { stories: [{ id: 'US-1', baslik: 'a', hikaye: 'h', kabul_kriterleri: ['k'] }] }), 1);
  assert.equal(load().tasks[0].durum, 'todo');
  assert.throws(() => add('demo', [{ id: 'US-1' }]), /zaten var/);
  assert.throws(() => add('Kötü Ad', [{ id: 'x' }]), /Proje adı/);
});

test('set geçerli alanları günceller, geçersizleri reddeder', () => {
  const t = set('demo', 'US-1', { durum: 'doing', branch: 'story/us-1', review_tur: '2' });
  assert.deepEqual([t.durum, t.branch, t.review_tur], ['doing', 'story/us-1', 2]);
  assert.throws(() => set('demo', 'US-1', { durum: 'bitti' }), /Geçersiz durum/);
  assert.throws(() => set('demo', 'US-1', { x: '1' }), /Geçersiz alan/);
  assert.throws(() => set('demo', 'US-9', { durum: 'done' }), /Görev yok/);
});
