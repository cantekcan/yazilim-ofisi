# Yazılım Ofisi

Yapay zekâ ajanlarının yazılım projeleri geliştirdiği sanal ofis. Ağır işleri (mimari, kod, DevOps) Claude Code, hafif işleri (code review, test senaryosu, user story, dokümantasyon) Groq API yapar. Kurallar için `CLAUDE.md`'ye bakın.

## Kurulum

Gereksinim: Node 20+.

```bash
cp .env.example .env        # sonra GROQ_API_KEY değerini .env içine yazın
npm run setup               # mcp-server ve panel bağımlılıklarını kurar
npm test                    # birim testleri
```

MCP sunucusunu Claude Code'a kaydetme (proje kapsamında):

```bash
claude mcp add yazilim-ofisi --scope project -- node mcp-server/src/index.js
```

`.env` dosyası kök dizinden okunur; anahtar `.mcp.json`'a yazılmaz.

## Slash komutları

Claude Code'u bu klasörde açın: `/yeni-is <talep>` (tam iş akışı, mimari ve merge/push adımlarında onay bekler), `/durum`, `/review [proje] [branch|dosya]`, `/rapor [proje]`. Akış `CLAUDE.md` ve `.claude/commands/` içinde tanımlıdır. Görev panosu `scripts/tasks.mjs` ile güncellenir.

## 3B Panel

```bash
npm run panel               # http://127.0.0.1:3333
```

9 masalı 3B ofis. `data/office_state.json` değişince SSE ile canlı güncellenir: çalışan ajanın etiketi turuncu yanıp söner ve altında yaptığı iş yazar. Masaya tıklayınca yan panelde son 10 iş, açık görev, proje ve branch görünür. Üstteki pano `data/tasks.json` dosyasını gösterir (Yapılacak / Yapılıyor / Review / Bitti). Sunucu yalnızca `127.0.0.1`'e bağlanır (`HOST` ve `PORT` ile değiştirilebilir).

## Genel Yönetici ile sohbet

Panelin sol altındaki **"Genel Yönetici ile konuş"** kutusundan göreviniz yazın (ör. "Basit bir not defteri uygulaması yapalım"). Yönetici, bilgisayarınızdaki Claude Code'u (`claude -p`) arka planda çalıştırır ve `/yeni-is` akışını yürütür; mimari planda, merge/push ve deploy adımlarında durup onayınızı **sohbetten** ister. Oturum `--resume` ile sürer, panel yenilense de geçmiş kalır (`data/chat.json`). **Durdur** çalışan işi keser, **Yeni sohbet** oturumu sıfırlar.

Gereksinim: `claude` komutu kurulu ve giriş yapılmış olmalı (`npm install -g @anthropic-ai/claude-code`). Başsız çalışmada izinler `config/yonetici-settings.json` ile belirlenir: dosya/komut/araç kullanımı serbest; `git push`, silme komutları, ağ araçları (`curl`, `gh` vb.) ve `.env` okuma yasak. Bu liste bir koruma katmanıdır, tam bir sanal alan değildir; push ve merge'i her zaman siz yaparsınız.

Güvenlik: sunucu yalnızca `127.0.0.1`'e bağlanır; `Host`/`Origin` doğrulanır ve JSON dışı istekler reddedilir (başka sitelerden komut gönderilemez). Farklı bir adres kullanırsanız `ALLOWED_HOSTS=adres:port` verin.

## Dizin yapısı

| Yol | İçerik |
|---|---|
| `CLAUDE.md` | Ofisin kuralları ve iş akışı |
| `mcp-server/` | MCP sunucusu (Groq araçları, ofis durumu) |
| `data/agents.json` | 9 ajan: rol, model, sistem promptu |
| `data/tasks.json` | Story'ler ve durumları (`todo`/`doing`/`review`/`done`) |
| `panel/` | 3B panel (Node + Three.js) ve Genel Yönetici sohbeti |
| `config/yonetici-settings.json` | Sohbetteki yöneticinin izin listesi |
| `data/office_state.json` | Canlı durum (çalışma anında oluşur, git'e girmez) |
| `projects/` | Ofisin geliştirdiği projeler |
| `.claude/commands/` | Slash komutları (Aşama 3) |

## Groq limitleri

Free tier ~8K token/dk ve 30 istek/dk. Sunucu girdiyi ~10K karakterlik parçalara böler, dakikalık limite göre bekler ve 429'da `retry-after` kadar bekleyip yeniden dener. `.env` ile ayarlanabilir: `GROQ_TPM`, `GROQ_RPM`, `GROQ_CHUNK_CHARS`.
