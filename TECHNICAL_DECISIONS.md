# Teknik kararlar

Her karar: ne, neden, ne zaman yeniden düşünülür.

## TD-01 Derlemesiz ES modülleri + CDN (2026-12-19)
GitHub Pages'te statik yayın, tablette `adb reverse` ile anında deneme. Paket yöneticisi eklenmedi.
Yeniden düşün: dosya sayısı 30'u geçerse ya da çevrim dışı (PWA) gerekirse.

## TD-02 El algılama Web Worker'da (2026-12-19)
Ana iş parçacığında algılama kareyi 12'ye düşürüyordu (ölçüldü). Worker klasik türde, çünkü MediaPipe içerde `importScripts` kullanıyor; modül worker'da çalışmıyor (denendi).

## TD-03 Kırpmalı algılama (2026-12-19)
Hand Landmarker kareyi içte 192 piksele indiriyor; uzatılmış kolda el çok küçük kalıyor. Elin çevresinden kesilen kare parça büyütülerek veriliyor, el içerideyken parça sabit tutuluyor (izleme modu korunuyor). Sonuç: 15 sn'de 0 kopma (önce ~%50).

## TD-04 Ten rengi yedeği sınırlı (2026-12-19)
Sınırsız ten rengi takibi beyaz masaya kilitleniyordu. Yalnızca son eklem algılamasından sonraki 0,8 sn içinde, alan ve konum tutarlıysa ve renk doygunsa kullanılıyor.

## TD-05 Çizim 30 kare (2026-12-19)
Kamera 30 kare; 60 kare çizim GPU'yu algılamadan çalıyordu (algılama 160 ms → 93 ms).

## TD-06 Prosedürel Glock (2026-12-19)
Ücretsiz, gerçekçi, lisansı uygun GLB bulunamadı. Ölçülere dayalı kod modeli, silah tanımına `build()` olarak bağlanıyor; ileride GLB'li silahlar da aynı arayüzle eklenebilir.

## TD-07 İki mod, ortak çekirdek (2026-12-19)
AR (arka kamera, el üstünde silah) ve FPS (sanal dünya, kamera yalnızca hareket için) aynı takip, silah, ses ve efekt modüllerini kullanır. Takip çıktısı video-normalize koordinatlarda (0–1) ve metre cinsinden derinlik; ekran eşlemesini her mod kendisi yapar.

## TD-08 FPS'te göreli nişan (2026-12-19)
Ekran koordinatını doğrudan nişana bağlamak yerine kalibre edilmiş rahat pozisyona göre açı: ölü bölge, hassasiyet, hıza bağlı ivme, sınır; sınırın dış %20'si "dönme bölgesi" (el kenarda tutuldukça vücut döner).

## TD-09 Tek kamerayla ADS (2026-12-19)
Ön ve arka kamera aynı anda açılamayan cihazlar için: el kameradan uzaklaştıkça (yüze yaklaştıkça) derinlik oranı D/D0 artar; kalibrasyonda ölçülen "yüze yakın" derinliğe göre 0–1 arası kademeli ADS. Yüz takibi (Face Landmarker) Faz 3'te bu sinyali güçlendirmek için eklenecek.

## TD-10 Çok oyunculu: WebRTC DataChannel (plan)
Yalnızca oyun durumu (poz, atış olayları, skor) paylaşılır, kamera görüntüsü gönderilmez. Sinyal için ücretsiz katmanda küçük bir WebSocket sunucusu (ör. Cloudflare Worker / Durable Object). Ücretli servis gerekirse onay alınacak.
