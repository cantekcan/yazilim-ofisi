---
description: Bir diff, branch veya dosyayı Groq code reviewer'dan geçirir
argument-hint: [proje] [branch | dosya]  (boşsa çalışma dizinindeki değişiklikler)
---

Hedef: $ARGUMENTS

1. `reviewer` → working (`set_agent_status`).
2. Diff'i belirle: argüman yoksa `git diff` (ve `git diff --staged`); `<proje> <branch>` ise `git -C projects/<proje> diff main...<branch>`; dosya ise o dosyanın `git diff`'i. Diff boşsa dur ve söyle.
3. Diff'i **dosya başına** ayır; her biri için `groq_review(diff)` çağır (Groq'a yalnızca küçük girdi gider; 429'da sunucu bekleyip yeniden dener).
4. Sonuçları birleştir: genel `Uygun`/`Düzeltilmeli`, dosya bazlı gerekçeler. Gerekçeleri kendi yorumunla değerlendir; haksız görünenleri belirt.
5. `reviewer` → done. Kod değiştirme; yalnızca raporla. Düzeltme için kullanıcıdan yönlendirme bekle.
