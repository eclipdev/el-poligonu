# SHOOT — Geliştirme günlüğü

## 2026-12-19 — Faz 1–3 başlangıcı

**Yapılan**
- El Poligonu analiz edildi; PROJECT_ANALYSIS.md ve TECHNICAL_DECISIONS.md yazıldı.
- Tek dosyalık app.js parçalandı: core/ altında ayarlar, kamera, el takibi, nişan, ses, silah, efekt ve arayüz modülleri; modes/ar.js ve modes/fps.js.
- Proje SHOOT olarak yeniden adlandırıldı: yeni ana menü, logo, ayarlar ve kontroller sayfaları. Adres ve dosya yolları değişmedi.
- SHOOT FPS: kapalı poligon haritası, kalibrasyon, el ile nişan, ADS, Serbest / Süreli / Refleks modları.
- Ayarlar localStorage'da (`shootAyar`); eski `poligonAyar` içe alınıyor.

**Test edilen**
- Bilgisayar (yerleşik tarayıcı, fare modu): menü, FPS haritası 60 fps, atış ve isabet (3/3 A bölgesi), sağ tıkla ADS (görüş 60° → 37°), refleks modunda 6 plaka ve tepki süreleri (0.20–0.29 s). Konsolda hata yok.
- Tablet (Galaxy Tab S10 Lite, Chrome): SHOOT AR 29 fps, takip 9/s; SHOOT FPS ön kamerayla 43–45 fps, takip 6–7/s; kalibrasyon ekranı ve kamera önizlemesi açılıyor.

**Test edilmeyen**
- Gerçek elle FPS nişanı, kalibrasyonun dört adımı ve elle ADS. Bunlar kullanıcının kameranın karşısına geçmesini gerektiriyor.

**Düzeltilen hatalar**
- Fare kilitli değilken sağ tık ADS'yi açmıyordu.
- Refleks modunda gizli karton hedefler ışın testinde mermiyi yutuyordu.
- Kalibrasyon katmanı kamera önizlemesini örtüyordu; nişan çubuğu düğmelerle çakışıyordu.

## 2026-12-19 — FPS el kontrolünde kararlılık

**Sorun (kullanıcı):** "stabil çalışmıyor". Tablette 12 s kayıt: 21 atışta 1 isabet, nişan 25–30° sıçrıyor, ADS kendi kendine açılıp kapanıyor.

**Kök nedenler ve düzeltmeler**
- Ten rengi yedeği nişanı sıçratıyordu → FPS'te kapalı (`tracker.allowSkin = false`); AR'da açık kalır.
- Derinlik el dönünce kısalan kemiklerden hesaplanıyordu (0,29 → 0,54 m) → en az kısalan kemik esas, 5 sonuçluk medyan.
- ADS eşik gürültüsü → histerezis (açılış 0,62, kapanış 0,38), kalibrasyonda en az %18 derinlik farkı.
- Eli yüze çekmek görüntüde eli kaydırıp nişanı yere indiriyordu → kalibrasyon ADS konumunu da kaydediyor, nötr nokta ADS ilerlemesiyle kayıyor; el hareketi derinlikle ölçekleniyor.
- Tek karelik parmak bükülmesi ateş ediyordu → iki ardışık sonuç gerekiyor.
- Ani konum sıçraması ve yeniden bulunan elin ilk algısı → iki tutarlı sonuçla doğrulanıyor.
- El kadrajdan taşınca kalibrasyonda ve oyunda uyarı; kalibrasyon önizlemesinde hedef alan çerçevesi.
- Uzun takip kaybında dikey nişan yavaşça ufka dönüyor.
- Eski kalibrasyonlar geçersiz sayılıyor (sürüm 3), yeniden kalibrasyon isteniyor.

**Ölçüm (tablet, ön kamera, kullanıcı oynarken):** sabit elde nişan titremesi ±1–2°, ADS yalnızca istenince açılıyor, 45 s'de 7 atış.
