# SHOOT — Yol haritası

Durum işaretleri: [x] yapıldı ve test edildi · [~] yapıldı, kısmen test edildi · [ ] yapılmadı

## Faz 1 — Analiz
- [x] Mevcut El Poligonu kodunun incelenmesi (PROJECT_ANALYSIS.md)
- [x] Teknik kararlar (TECHNICAL_DECISIONS.md)

## Faz 2 — Mimari ve SHOOT kimliği
- [x] Ortak çekirdek: core/settings, camera, tracker, aim, audio, weapons, fx, ui
- [x] AR modunun yeni çekirdeğe taşınması (modes/ar.js) — tablette çalıştı
- [x] SHOOT ana menüsü, ayarlar, kontroller sayfası
- [x] Kamera yetenek testi (ön + arka aynı anda açılabiliyor mu)
- [x] Kamerasız (fare/klavye) oynanış

## Faz 3 — SHOOT FPS çekirdeği
- [x] Kapalı atış poligonu haritası (modes/fps.js)
- [~] El ile nişan: kalibrasyon, ölü bölge, hıza bağlı yumuşatma, kenarda dönme — kod hazır, gerçek elle ayar yapılmadı
- [~] Eli yüze yaklaştırarak ADS (tek kamera, derinlik oranı) — fareyle ADS test edildi, elle test edilmedi
- [~] 4 adımlı kalibrasyon ekranı — tablette açıldı, el ile tamamlanmadı
- [ ] Yüz takibiyle (Face Landmarker) ADS — el-yüz mesafesi doğrudan ölçülecek
- [ ] Kalibrasyon verisinin kamera başına ayrı saklanması

## Faz 4 — Oyun modları
- [x] Serbest atış, Süreli parkur (AR ve FPS)
- [x] Refleks modu (FPS) — tepki süreleri ölçülüyor
- [ ] Hareketli hedefler
- [ ] Hassasiyet modu (küçük hedef, uzak mesafe)
- [ ] Survival (artan zorluk)
- [ ] Antrenman modu (rehberli)

## Faz 5 — Silahlar
- [x] Modüler silah tanımı (core/weapons.js), Glock 17
- [ ] İkinci silah ve silah seçimi
- [ ] Farklı nişangah türleri

## Faz 6 — Vücut ve kafa takibi
- [ ] Kafa yönüyle bakış (Face Landmarker yaw/pitch)
- [ ] Gövde eğilmesiyle siper alma (Pose Landmarker)

## Faz 7 — Çok oyunculu (yalnızca plan)
- [ ] WebRTC DataChannel, yalnızca oyun durumu paylaşımı (TD-10)

## Faz 8 — Performans
- [ ] Otomatik kalite seviyesinin gerçek ölçüme bağlanması
- [ ] Düşük cihazlarda takip hızı uyarısı

## Faz 9 — Cila
- [ ] Ses tasarımı, harita çeşitliliği, ilerleme ve istatistik ekranı
