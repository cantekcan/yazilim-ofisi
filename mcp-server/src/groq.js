import { getConfig } from './config.js';

/** retry-after başlığını ms'ye çevirir (saniye, "1m30s" ya da "2.5s" biçimleri). */
export function parseRetryAfter(value) {
  const fallback = 2000;
  if (value === null || value === undefined || value === '') return fallback;
  const s = String(value).trim();
  let ms;
  if (/^\d+(\.\d+)?$/.test(s)) {
    ms = parseFloat(s) * 1000;
  } else {
    const m = s.match(/^(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/);
    if (!m || (!m[1] && !m[2])) return fallback;
    ms = (m[1] ? parseInt(m[1], 10) * 60000 : 0) + (m[2] ? parseFloat(m[2]) * 1000 : 0);
  }
  return Math.min(Math.max(Math.ceil(ms), 500), 120000);
}

/** Model çıktısından JSON ayıklar (kod çiti ve fazladan metne toleranslı). */
export function parseJsonLoose(text) {
  if (typeof text !== 'string') throw new Error('Boş yanıt');
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error('Yanıt geçerli JSON değil');
  }
}

export function createGroq({
  fetchFn = globalThis.fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = () => Date.now(),
  config = getConfig(),
  maxRetries = 5,
} = {}) {
  let window = []; // son 60 sn içindeki istekler: {t, tokens}

  async function throttle(tokens) {
    for (;;) {
      const t = now();
      window = window.filter((e) => t - e.t < 60000);
      const used = window.reduce((n, e) => n + e.tokens, 0);
      if (window.length === 0) break;
      if (window.length < config.requestsPerMinute && used + tokens <= config.tokensPerMinute) break;
      await sleep(Math.max(60000 - (t - window[0].t), 0) + 50);
    }
    window.push({ t: now(), tokens });
  }

  async function chat({ system, user, json = false, maxTokens = 2500 }) {
    if (!config.apiKey) throw new Error('GROQ_API_KEY tanımlı değil. .env dosyasına ekleyin.');
    const est = Math.ceil((system.length + user.length) / 3) + maxTokens;
    const body = {
      model: config.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: 0.2,
      max_completion_tokens: maxTokens,
    };
    if (/gpt-oss/i.test(config.model)) body.reasoning_effort = 'low';
    if (json) body.response_format = { type: 'json_object' };

    for (let attempt = 0; ; attempt++) {
      await throttle(est);
      const res = await fetchFn(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify(body),
      });
      if (res.status === 429 && attempt < maxRetries) {
        await sleep(parseRetryAfter(res.headers?.get?.('retry-after')));
        continue;
      }
      if (res.status >= 500 && attempt < maxRetries) {
        await sleep(Math.min(1000 * 2 ** attempt, 15000));
        continue;
      }
      if (!res.ok) {
        const detail = (await res.text()).slice(0, 300);
        throw new Error(`Groq hatası ${res.status}: ${detail}`);
      }
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) throw new Error('Groq boş yanıt döndürdü (max token yetmemiş olabilir).');
      return content;
    }
  }

  return { chat, config };
}
