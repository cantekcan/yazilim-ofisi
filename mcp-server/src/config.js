import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Ofisin kök dizini (testlerde OFIS_ROOT ile değiştirilebilir).
export const ROOT = process.env.OFIS_ROOT
  ? path.resolve(process.env.OFIS_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** .env dosyasını okuyup process.env'e ekler (var olan değerlerin üzerine yazmaz). */
export function loadEnv(file = path.join(ROOT, '.env')) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return;
  }
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let val = m[2];
    if (/^(['"]).*\1$/.test(val)) val = val.slice(1, -1);
    else val = val.replace(/\s+#.*$/, '');
    if (process.env[m[1]] === undefined) process.env[m[1]] = val;
  }
}

export function getConfig() {
  return {
    apiKey: process.env.GROQ_API_KEY || '',
    model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
    baseUrl: (process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, ''),
    // Groq free tier: ~8K token/dk, 30 istek/dk. Güvenlik payı bırakıyoruz.
    tokensPerMinute: Number(process.env.GROQ_TPM) || 7000,
    requestsPerMinute: Number(process.env.GROQ_RPM) || 28,
    chunkChars: Number(process.env.GROQ_CHUNK_CHARS) || 10000,
  };
}
