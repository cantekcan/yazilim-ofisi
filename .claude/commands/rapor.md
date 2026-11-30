---
description: Genel Yönetici olarak insana özet rapor hazırlar
argument-hint: [proje]
---

Hedef proje: $ARGUMENTS (boşsa tüm projeler)

1. `genel-yonetici` → working.
2. `get_office_state`, `list_projects`, `node scripts/tasks.mjs list` ve her proje için `git -C projects/<proje> log --oneline -15` ile `git branch -vv` çıktısını topla.
3. Varsa proje testlerini çalıştır ve gerçek çıktıyı özetle (çalıştıramıyorsan söyle).
4. Raporu şu başlıklarla yaz, kısa ve dürüst: **Özet**, **Story durumları**, **Testler**, **Review sonuçları**, **Riskler / açık konular**, **Onayını bekleyenler** (merge, push, deploy; hiçbirini kendin yapma).
5. `genel-yonetici` → blocked ("onay bekliyor") eğer onay bekleyen bir şey varsa, yoksa done.
