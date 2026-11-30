---
description: Ofisin ve projelerin güncel durumunu özetler
---

Yazılım Ofisi'nin güncel durumunu özetle. Hiçbir şeyi değiştirme.

1. `get_office_state` ve `list_projects` araçlarını çağır.
2. `node scripts/tasks.mjs list` çıktısını al.
3. Her proje için `git -C projects/<proje> branch -vv` ve `git -C projects/<proje> status --short` çalıştır.
4. Kısa bir tablo ver: ajan → durum → görev; ardından pano (Yapılacak / Yapılıyor / Review / Bitti) ve onay bekleyen işler. Takılı (`blocked`) ajan varsa nedenini söyle.
5. Panel çalışıyorsa adresi hatırlat: http://127.0.0.1:3333 (`npm run panel`).
