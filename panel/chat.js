import { spawn } from 'node:child_process';
import fsp from 'node:fs/promises';
import path from 'node:path';

const MAX_LOG = 200;
const MAX_TEXT = 8000;
const WIN = process.platform === 'win32';

const PREAMBLE = [
  'Sen Yazılım Ofisi\'nin Genel Yöneticisisin (data/agents.json). CLAUDE.md kurallarına harfiyen uy.',
  'Kullanıcı seninle web panelindeki sohbet kutusundan konuşuyor; kısa ve Türkçe yanıt ver.',
  'Basit soruları (durum, rapor, açıklama) doğrudan yanıtla. Durum için get_office_state, list_projects ve `node scripts/tasks.mjs list` kullanabilirsin.',
  'Yeni bir iş/proje talebi gelirse .claude/commands/yeni-is.md dosyasını oku ve oradaki akışı, kullanıcının talebini $ARGUMENTS yerine koyarak uygula.',
  'Onay gereken her yerde (mimari planı, merge, push, deploy, silme) DUR, durumu anlat ve kullanıcının sohbetten vereceği onayı bekle.',
  'Bu oturumda git push, silme ve deploy yapamazsın; onaylanan merge/push işlemini kullanıcıya komut olarak ver.',
  'Her adımda set_agent_status ile ilgili ajanın durumunu güncelle. Anahtarlara (.env) dokunma, içeriğini yazma.',
].join('\n');

function short(v, n = 200) {
  const s = typeof v === 'string' ? v : JSON.stringify(v ?? '');
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

function toolSummary(block) {
  const i = block.input ?? {};
  const name = String(block.name ?? '').replace(/^mcp__yazilim-ofisi__/, '');
  return `${name}: ${short(i.command ?? i.file_path ?? i.pattern ?? i.path ?? i, 160)}`;
}

/**
 * Genel Yönetici sohbeti: yerel Claude Code'u (claude -p) başsız çalıştırır, oturumu --resume ile sürdürür.
 * onEvent({type:'item'|'busy'|'reset', ...}) panele SSE ile iletilir.
 */
export function createChat({ root, onEvent, setStatus = async () => {} }) {
  const file = path.join(root, 'data', 'chat.json');
  const bin = process.env.CLAUDE_BIN || 'claude';
  const preArgs = (process.env.CLAUDE_PREARGS || '').split(' ').filter(Boolean);
  let sessionId = null;
  let log = [];
  let child = null;
  let busy = false;
  let stopped = false;
  let turnError = false; // bu turda hata mesajı gösterildi mi

  async function load() {
    try {
      const j = JSON.parse(await fsp.readFile(file, 'utf8'));
      sessionId = j.session_id ?? null;
      log = Array.isArray(j.log) ? j.log.slice(-MAX_LOG) : [];
    } catch {
      /* ilk çalıştırma */
    }
  }
  async function save() {
    await fsp.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify({ session_id: sessionId, log }, null, 2));
    await fsp.rename(tmp, file);
  }
  function push(kind, text, extra = {}) {
    const item = { id: `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), kind, text, ...extra };
    if (kind === 'error') turnError = true;
    log.push(item);
    if (log.length > MAX_LOG) log.splice(0, log.length - MAX_LOG);
    onEvent({ type: 'item', item });
  }

  function handleLine(line) {
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      return;
    }
    if (o.session_id && (o.type === 'system' || o.type === 'result')) sessionId = o.session_id;
    if (o.type === 'assistant') {
      for (const b of o.message?.content ?? []) {
        if (b.type === 'text' && b.text?.trim()) push('assistant', b.text);
        else if (b.type === 'tool_use') push('tool', toolSummary(b));
      }
    } else if (o.type === 'result' && o.is_error) {
      push('error', short(o.result || 'Claude Code hata döndürdü.', 600));
    }
  }

  function send(raw) {
    const text = String(raw ?? '').trim();
    if (busy) throw Object.assign(new Error('Yönetici şu an başka bir mesajla meşgul.'), { status: 409 });
    if (!text) throw Object.assign(new Error('Mesaj boş.'), { status: 400 });
    if (text.length > MAX_TEXT) throw Object.assign(new Error(`Mesaj en fazla ${MAX_TEXT} karakter olabilir.`), { status: 400 });

    busy = true;
    stopped = false;
    turnError = false;
    push('user', text);
    onEvent({ type: 'busy', busy: true });
    setStatus('working', `Sohbet: ${short(text, 60)}`);

    // Basit argümanlar: Windows'ta shell:true ile boşluklu değer taşımamak için ayarlar dosyadan okunur.
    const args = [...preArgs, '-p', '--output-format', 'stream-json', '--verbose', '--settings', 'config/yonetici-settings.json', '--mcp-config', '.mcp.json'];
    if (sessionId) args.push('--resume', sessionId);

    let buf = '';
    let err = '';
    let finished = false;
    const finish = (code) => {
      if (finished) return;
      finished = true;
      if (buf.trim()) handleLine(buf);
      if (code && !stopped && !turnError) {
        push('error', `Claude Code kapandı (kod ${code}). ${short(err.trim(), 400)}`.trim());
      }
      if (stopped) push('error', 'Durduruldu.');
      child = null;
      busy = false;
      onEvent({ type: 'busy', busy: false });
      setStatus('idle', '').catch?.(() => {});
      save().catch(() => {});
    };

    try {
      child = spawn(bin, args, { cwd: root, shell: WIN, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    } catch (e) {
      push('error', `Claude Code başlatılamadı: ${e.message}`);
      finish(1);
      return;
    }
    child.on('error', (e) => {
      push('error', e.code === 'ENOENT'
        ? 'Claude Code bulunamadı. Kurmak için: npm install -g @anthropic-ai/claude-code'
        : `Claude Code başlatılamadı: ${e.message}`);
      finish(1);
    });
    child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        handleLine(buf.slice(0, i));
        buf = buf.slice(i + 1);
      }
    });
    child.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    child.on('close', finish);
    child.stdin.on('error', () => {});
    child.stdin.end(`${sessionId ? '' : `${PREAMBLE}\n\n`}Kullanıcı mesajı:\n${text}`);
  }

  function stop() {
    if (!child) return false;
    stopped = true;
    if (WIN) spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true });
    else child.kill('SIGTERM');
    return true;
  }

  async function reset() {
    if (busy) throw Object.assign(new Error('Önce çalışan işi durdurun.'), { status: 409 });
    sessionId = null;
    log = [];
    await save();
    onEvent({ type: 'reset' });
  }

  return { load, send, stop, reset, state: () => ({ items: log, busy }), get sessionId() { return sessionId; } };
}
