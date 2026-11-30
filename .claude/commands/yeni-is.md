---
description: Yeni bir iş talebini ofis iş akışından geçirir (analiz → mimari → geliştirme → test → review → DevOps → doküman → rapor)
argument-hint: <talep>
---

Talep: $ARGUMENTS

Sen Yazılım Ofisi'nin Genel Yöneticisisin. `CLAUDE.md` kurallarına ve aşağıdaki akışa harfiyen uy. Talep boşsa dur ve kullanıcıdan talebi iste.

**Her adımda** önce `set_agent_status` (MCP: `yazilim-ofisi`) ile ilgili ajanı `working` yap (görev, proje ve varsa branch ile), adım bitince `done` yap. Görev panosu için `node scripts/tasks.mjs` kullan (`data/tasks.json`'u elle düzenleme). Proje adı küçük harf-tire olsun (`<proje>`).

Onaysız `git push`, deploy, silme yok. Hata veya eksik anahtar varsa ilgili ajanı `blocked` yap, dur ve kullanıcıya sor.

## 1. Analist → `groq_stories`
1. `analist` → working. `groq_stories(request=<talep>)` çağır. Talep çok uzunsa önce kısalt.
2. Dönen JSON'u geçici bir dosyaya yaz, `node scripts/tasks.mjs add <proje> <dosya>` ile `data/tasks.json`'a ekle. Geçici dosyayı scratchpad'e yaz, repoya koyma.
3. Story'leri kullanıcıya kısaca göster. `analist` → done.

## 2. Mimar (sen) → DUR
1. `mimar` → working. Teknoloji yığını, klasör yapısı ve DB planı (şema, ilişkiler, migration yaklaşımı) hazırla; gerekçeleri ve reddedilen alternatifleri 1-2 satırla yaz.
2. `projects/<proje>/PLAN.md` olarak kaydet. `git init -b main` ile projenin kendi git deposunu oluştur (`projects/<proje>/` ofis deposundan bağımsızdır) ve planı `main`'e commit et.
3. Planı kullanıcıya göster. `mimar` → blocked ("onay bekliyor"). **DUR. Kullanıcı açıkça onaylamadan 3. adıma geçme.** Onaydan sonra (kullanıcı "onay" ya da düzeltmelerle yanıt verir) planı güncelle ve devam et.

## 3. Geliştirici (sen)
Her story için sırayla:
1. `git switch -c story/<id>-<kısa-ad>` (id küçük harf, örn. `story/us-1-giris`). Görevi `node scripts/tasks.mjs set <proje> <id> durum=doing branch=<branch> atanan=<backend|frontend>`.
2. İlgili geliştirici ajanı (`backend` veya `frontend`) → working. Kodu yaz, küçük commit'ler at. Anahtarları koda yazma.
3. Diğer story'lerin branch'lerine dokunma.

## 4. QA → `groq_tests`
Her story için: `qa` → working. Değişen her kaynak dosyada `groq_tests(file_path)` çağır (tek dosya). Dönen senaryolardan gerçek test dosyaları üret (`tests/` veya projenin kuralı), **testleri kendin çalıştır**. Başarısızsa hatayı düzelt (kodda mı testte mi karar ver; testi yalnızca yanlışsa değiştir, geçsin diye zayıflatma). Hepsi geçmeden 5'e geçme.

## 5. Reviewer → `groq_review` (en fazla 3 tur)
Her story için `review_tur`'u sayarak:
1. Görevi `durum=review`. `reviewer` → working. `git diff main...<branch>` al. Büyükse **dosya başına** ayrı `groq_review` çağır (sunucu da parçalar ama küçük tut).
2. Hepsi "Uygun" ise → story tamam, `durum=done`.
3. "Düzeltilmeli" ise gerekçeleri değerlendir; haklı olanları 3. adıma dönüp düzelt (`durum=doing`, `review_tur` +1), testleri yeniden çalıştır, tekrar review.
4. 3 turdan sonra hâlâ "Düzeltilmeli" ise dur: `reviewer` → blocked, kalan gerekçeleri kullanıcıya bildir ve karar iste.
Reviewer'ın yanlış/anlamsız bulduğu maddeleri gerekçesiyle raporda belirt; sessizce yok sayma.

## 6. DevOps (sen)
`devops` → working. `projects/<proje>/` için ayrı bir branch'te (`chore/devops`):
- `Dockerfile` (sabit sürüm, root olmayan kullanıcı, çok aşamalı build).
- `.github/workflows/ci.yml`: build, test ve SonarQube taraması (`SONAR_TOKEN` ve `SONAR_HOST_URL` yalnızca GitHub Secrets'tan), `sonar-project.properties`.
- Üçüncü taraf action'ları sabit sürüme/SHA'ya sabitle. **Deploy adımı ekleme.** Dockerfile'ı build edebiliyorsan dene; edemiyorsan raporda belirt.

## 7. Teknik Yazar → `groq_docs`
`teknik-yazar` → working. Gerçek bilgilerden kısa bir bağlam derle (story başlıkları, klasör yapısı, çalışan kurulum/test komutları, DevOps dosyaları) ve `groq_docs(kind="readme", context=...)` ve `groq_docs(kind="release_note", context=...)` çağır. Çıktıyı kontrol et: olmayan özellik/komut uydurmuşsa düzelt. `README.md` ve `RELEASE_NOTES.md` olarak `docs/` branch'inde commit et.

## 8. Genel Yönetici → rapor ve onay
`genel-yonetici` → working. Kullanıcıya özet rapor ver:
- Story'ler ve son durumları, branch'ler.
- Testler: kaç test, hepsi geçti mi (çıktıyı göster).
- Review: kaç tur, kalan itirazlar.
- DevOps dosyaları, çalıştıramadığın/denemediğin şeyler.
- Riskler ve açık sorular.
Sonra **merge ve push için kullanıcının onayını bekle** (`genel-yonetici` → blocked "onay bekliyor"). Onay gelmeden merge etme, push etme, deploy etme.
