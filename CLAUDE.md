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
| `set_agent_status(agent,status,task[,project,branch])` | `data/office_state.json` güncelle (panel canlı izler) |
| `get_office_state()` | Ofisin güncel durumu |
| `list_projects()` | `projects/` altındaki projeler |

Ajan id'leri: `genel-yonetici`, `analist`, `mimar`, `backend`, `frontend`, `qa`, `reviewer`, `devops`, `teknik-yazar`. Durumlar: `idle`, `working`, `blocked`, `done`.

Bir işe başlarken `set_agent_status(..., "working", "<yapılan iş>")`, bitirince `done` ya da `idle` yaz.

## İş akışı

_(Aşama 3'te `/yeni-is` komutuyla birlikte buraya eklenecek.)_
