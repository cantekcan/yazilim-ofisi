# Yazılım Ofisi – Kurallar

Bu klasörde "Yazılım Ofisi" adında sanal bir yazılım şirketi çalışır. Ajanlar (bkz. `data/agents.json`) yazılım projeleri geliştirir. **Tek insan kullanıcıdır; dışarı çıkan her şeyi o onaylar.**

## Değişmez kurallar

1. **Anahtarlar yalnızca `.env` dosyasındadır** (`.gitignore`'da). Koda, loglara, commit'lere, sohbete veya dokümana yazılmaz. Eksik anahtar varsa dur ve kullanıcıya sor.
2. **Onaysız `git push`, deploy ve silme yok.** Dosya/klasör/branch silmeden, push veya deploy yapmadan önce kullanıcının açık onayını bekle.
3. **Her iş ayrı branch'te yapılır** (`story/<id>-<kısa-ad>`). Ana branch'e doğrudan commit atılmaz.
4. **Her değişiklik merge öncesi review'dan geçer** (`groq_review`). "Düzeltilmeli" çıkarsa geliştiriciye dönülür (en fazla 3 tur), sonra insana bildirilir.
5. **Projeler `projects/` altında** yaşar: `projects/<proje>/`.
6. **Her aşama/adım öncesi plan gösterilir ve onay beklenir**; her aşama sonunda test edilir, commit atılır, kısa özet verilir.

## Model dağılımı

- **Claude (ben):** mimari, kod yazma, DevOps, testleri çalıştırma, koordinasyon.
- **Groq (MCP araçları):** code review, test senaryosu, user story, dokümantasyon.
  - Groq free tier dar (~8K token/dk, 30 istek/dk): yalnızca **küçük girdi** gönder (tek dosya veya tek diff). Büyük girdi MCP sunucusunda otomatik parçalanır; yine de diff'leri story başına küçük tut.
  - 429 gelirse sunucu `retry-after` kadar bekleyip yeniden dener.

## MCP araçları (`mcp-server/`)

| Araç | Amaç |
|---|---|
| `groq_review(diff)` | `{"sonuc":"Uygun"\|"Düzeltilmeli","gerekceler":[...]}` |
| `groq_tests(file_path)` | Test senaryoları + unit test taslağı |
| `groq_stories(request)` | User story + kabul kriterleri (JSON) |
| `groq_docs(kind,context)` | README / release note taslağı (`readme`\|`release_note`) |
| `set_agent_status(agent,status,task[,project,branch])` | `data/office_state.json` güncelle (panel canlı izler) |
| `get_office_state()` | Ofisin güncel durumu |
| `list_projects()` | `projects/` altındaki projeler |

Ajan id'leri: `genel-yonetici`, `analist`, `mimar`, `backend`, `frontend`, `qa`, `reviewer`, `devops`, `teknik-yazar`. Durumlar: `idle`, `working`, `blocked`, `done`.

Bir işe başlarken `set_agent_status(..., "working", "<yapılan iş>")`, bitirince `done` ya da `idle` yaz.

## Projeler ve görev panosu

- Her proje `projects/<proje>/` altında, **kendi git deposudur** (`git init -b main`); ofis deposu `projects/*` içeriğini izlemez.
- Story başına branch: `story/<id>-<kısa-ad>`. DevOps ve doküman işleri ayrı branch'te (`chore/devops`, `docs/readme`).
- Görev panosu `data/tasks.json`'dur; **elle düzenlenmez**, `node scripts/tasks.mjs add|set|list` kullanılır. Durumlar: `todo`, `doing`, `review`, `done`.
- Panel: `npm run panel` → http://127.0.0.1:3333
- Panelden **Genel Yönetici ile sohbet**: mesajlar `claude -p` ile bu kurallar altında işlenir. Sohbet oturumunda `git push`, silme ve deploy yoktur (bkz. `config/yonetici-settings.json`); onay gereken adımlarda dur ve kullanıcıdan sohbetten onay iste.

## İş akışı (`/yeni-is <talep>`)

Her adımda ilgili ajan `set_agent_status` ile `working`, bitince `done` yapılır (panel canlı izler). Ayrıntılı talimat: `.claude/commands/yeni-is.md`.

1. **Analist** (Groq `groq_stories`) → story'ler `data/tasks.json`'a.
2. **Mimar** (Claude) → teknoloji, klasör yapısı, DB planı (`PLAN.md`). **DUR: kullanıcı onayı beklenir.**
3. **Geliştirici** (Claude) → `projects/<proje>/` altında, her story için ayrı branch.
4. **QA** (Groq `groq_tests`) → testler üretilir, Claude çalıştırır; hepsi geçmeden ilerlenmez.
5. **Reviewer** (Groq `groq_review`) → "Düzeltilmeli" ise geliştiriciye dönülür, **en fazla 3 tur**; sonra insana bildirilir.
6. **DevOps** (Claude) → Dockerfile + GitHub Actions (build, test, SonarQube). Deploy yok.
7. **Teknik Yazar** (Groq `groq_docs`) → README + release note (uydurma içerik kontrol edilir).
8. **Genel Yönetici** → insana özet rapor; **merge/push için onay beklenir**.

Diğer komutlar: `/durum` (güncel durum), `/review` (diff/branch review), `/rapor` (özet rapor).
