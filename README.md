# Yazılım Ofisi

Yapay zekâ ajanlarının yazılım projeleri geliştirdiği sanal ofis. Ağır işleri (mimari, kod, DevOps) Claude Code, hafif işleri (code review, test senaryosu, user story, dokümantasyon) Groq API yapar. Kurallar için `CLAUDE.md`'ye bakın.

## Kurulum

Gereksinim: Node 20+.

```bash
cp .env.example .env        # sonra GROQ_API_KEY değerini .env içine yazın
npm run setup               # mcp-server bağımlılıklarını kurar
npm test                    # birim testleri
```

MCP sunucusunu Claude Code'a kaydetme (proje kapsamında):

```bash
claude mcp add yazilim-ofisi --scope project -- node mcp-server/src/index.js
```

`.env` dosyası kök dizinden okunur; anahtar `.mcp.json`'a yazılmaz.

## Dizin yapısı

| Yol | İçerik |
|---|---|
| `CLAUDE.md` | Ofisin kuralları ve iş akışı |
| `mcp-server/` | MCP sunucusu (Groq araçları, ofis durumu) |
| `data/agents.json` | 9 ajan: rol, model, sistem promptu |
| `data/office_state.json` | Canlı durum (çalışma anında oluşur, git'e girmez) |
| `projects/` | Ofisin geliştirdiği projeler |
| `.claude/commands/` | Slash komutları (Aşama 3) |

## Groq limitleri

Free tier ~8K token/dk ve 30 istek/dk. Sunucu girdiyi ~10K karakterlik parçalara böler, dakikalık limite göre bekler ve 429'da `retry-after` kadar bekleyip yeniden dener. `.env` ile ayarlanabilir: `GROQ_TPM`, `GROQ_RPM`, `GROQ_CHUNK_CHARS`.
