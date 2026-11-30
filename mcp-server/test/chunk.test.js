import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkText } from '../src/chunk.js';

test('küçük girdi tek parça kalır', () => {
  assert.deepEqual(chunkText('merhaba', 100), ['merhaba']);
});

test('diff dosya sınırlarından bölünür ve hiçbir parça sınırı aşmaz', () => {
  const file = (n) => `diff --git a/f${n}.js b/f${n}.js\n` + '+satir\n'.repeat(40);
  const diff = [1, 2, 3, 4].map(file).join('');
  const chunks = chunkText(diff, 400);
  assert.ok(chunks.length > 1);
  for (const c of chunks) assert.ok(c.length <= 400, `parça ${c.length} karakter`);
  assert.equal(chunks.join('').replace(/diff --git a\/f\d\.js b\/f\d\.js\n/g, '').length,
    diff.replace(/diff --git a\/f\d\.js b\/f\d\.js\n/g, '').length);
});

test('tek dev dosya satırlardan bölünür, devam parçaları başlığı taşır', () => {
  const diff = 'diff --git a/big.js b/big.js\n' + '+x = 1;\n'.repeat(300);
  const chunks = chunkText(diff, 500);
  assert.ok(chunks.length > 1);
  for (const c of chunks) {
    assert.ok(c.length <= 500);
    assert.ok(c.startsWith('diff --git a/big.js'));
  }
});

test('çok uzun tek satır zorla kesilir', () => {
  const chunks = chunkText('a'.repeat(5000), 1000);
  assert.ok(chunks.length >= 5);
  for (const c of chunks) assert.ok(c.length <= 1000);
});
