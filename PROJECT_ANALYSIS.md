# SHOOT — Mevcut proje analizi (Faz 1)

Tarih: 2026-12-19. İncelenen sürüm: `dbf1188` (El Poligonu, GitHub Pages: https://eclipdev.github.io/el-poligonu/).

## 1. Dosya yapısı

| Dosya | Görev | Satır |
|---|---|---|
| `index.html` | Menü, HUD, sonuç kartı, tüm CSS; three.js importmap | ~170 |
| `app.js` | Her şey: çizim katmanları, kamera, jiroskop, ses, efektler, el takibi (ana iş parçacığı tarafı), silah duruşu, atış, oyun durumu, menü | ~520 |
| `worker.js` | MediaPipe Hand Landmarker + ten rengi maskesi (Web Worker) | ~100 |
| `glock.js` | Glock 17'yi gerçek ölçülerden kuran prosedürel model | ~120 |
| `range.js` | IPSC karton hedef, çelik popper, gong, alan ışıkları | ~170 |

Derleme adımı yok. Düz ES modülleri, tarayıcıda doğrudan çalışıyor. Sunucu tarafı yok.

## 2. Diller ve kütüphaneler

- JavaScript (ES2022 modülleri), HTML, CSS.
- three.js 0.160.0 (jsdelivr CDN, importmap ile): WebGLRenderer, PMREM + RoomEnvironment, GLTF kullanılmıyor.
- MediaPipe Tasks Vision 0.10.14 (jsdelivr), `hand_landmarker.task` float16 (Google Storage).
- Web Audio API: bütün sesler sentez (dosya yok).
- Başka bağımlılık yok, paket yöneticisi yok.

## 3. Render

- Altı katman üst üste: `bg` (2D, kamera görüntüsü), `glW` (WebGL, dünya ve hedefler, gölgeli), `handA` (2D, elin tamamı), `glG` (WebGL, silah), `handB` (2D, kabzayı saran el), `fx` (2D, hata ayıklama).
- Dünya ve silah ayrı renderer'larda, çünkü silah elin arkasına ve önüne aynı anda düşüyor (el maskesi iki parçaya bölünmüş).
- Çizim 30 kareyle sınırlı (kamera 30 kare veriyor, fazlası GPU'yu el algılamadan çalıyordu).
- ACES ton eşleme; pozlama kamera görüntüsünün parlaklığına göre ayarlanıyor.

## 4. Kamera

- `getUserMedia({facingMode: 'environment', 1280x720})`. Yalnızca arka kamera, seçim yok.
- Görüş açısı varsayılan 64° (ayarlanabilir); ekran "cover" yerleşimiyle dolduruluyor.
- Galaxy Tab S10 Lite'ta denendi: ön ve arka kamera aynı anda açılamıyor (her ikili NotReadableError, `android.hardware.camera.concurrent` özelliği yok).

## 5. El algılama

- Worker içinde Hand Landmarker, VIDEO modu, GPU delegesi (başarısızsa CPU). `?cpu` parametresi CPU'yu zorlar.
- Algılayıcı kareyi içte 192 piksele indirdiği için kol uzatılınca el kayboluyordu. Çözüm: el izlenirken elin çevresinden kare bir parça kesilip 320 piksele büyütülerek gönderiliyor; parça el içerideyken sabit tutuluyor (algılayıcının izleme modu bozulmasın diye). El yokken sırayla tüm kare, sol yarı, sağ yarı ve ortanın altı taranıyor.
- Ten rengi yedeği: eklemler kısa süre kaybolursa (en fazla 0,8 s) avuçtan öğrenilen YCbCr ten rengiyle köprü kuruluyor. Beyaz ve gri yüzeyler (Cr−Cb < 16) sayılmıyor; alan ve konum tutarlılığı aranıyor.
- Derinlik: bilek–orta parmak kökü (9 cm) ve işaret–serçe kökü (7,5 cm) uzunluklarından metrik mesafe.
- Yumuşatma: One Euro filtresi (x, y, derinlik) + çizimde üstel ara değer.
- Tetik: işaret parmağı bükülme açısı, uyarlanan referansa göre (+40° ateş, +22° bırakma). Açık avuç (4 parmak uzanmış) = şarjör.
- Yatırma (cant): işaret ve serçe köklerinin açısı, ±0,6 rad ile sınırlı.
- Ölçüm (Galaxy Tab S10 Lite): algılama ~90–100 ms, saniyede ~7 sonuç; çizim ~27–30 kare. Son düzeltmeden sonra 15 sn'de el hiç kopmadı.

## 6. El–silah eşleştirme

- Silahın kabzasındaki yumruk noktası elin metrik konumuna yerleşiyor (`camPoint`).
- Silahın yönü, gezin kamera ışını üzerinde kalacağı şekilde 3 yinelemeyle çözülüyor; böylece gez ve arpacık her zaman ekranda aynı noktada hizalı (nişan çizgisi = kamera ışını).
- `zoom` ayarı silahı göze yakın tutulmuş gibi büyütüyor.
- El maskesi: elin tamamı dünyanın üstüne, kunduz kuyruğunun altındaki kısım silahın üstüne çiziliyor.

## 7. Glock 17 modeli

- Tamamen kodla, milimetre ölçülerle: pahlı kızak (25,5 mm), arka tırtıklar, atım penceresi, namlu yatağı, U gez (beyaz çerçeve), noktalı arpacık, 22° kabza, parmak yuvaları, kunduz kuyruğu, şarjör tabanı, tetik, sürgü kilidi.
- Malzemeler PBR (metal kızak, mat polimer, pürüzlü kabza dokusu).
- Hazır GLB kullanılmıyor (ücretsiz gerçekçi model bulunamadı; düşük çokgenli PSX modelleri beğenilmedi).

## 8. Animasyonlar

- Geri tepme (yaylı sönümlü dönme ve geri itme), sürgü geri gidip dönüyor, son mermide sürgü açık kalıyor, şarjör değiştirme hareketi, hafif nefes salınımı.

## 9. Nişan ve atış

- Işın: gez → arpacık doğrultusu, kamera uzayından dünyaya jiroskop dönüşüyle çevriliyor.
- Raycaster ile hedef yüzeyine isabet; kağıtta bölge (A/C/D), çelikte devrilme.
- 17 mermi, 110 ms en kısa atış aralığı, titreşim.

## 10. Jiroskop ve AR

- `deviceorientation` → kuaterniyon (standart DeviceOrientationControls dönüşümü). Hedef dünyası odada sabit; "Hedefleri öne al" yalnızca yatay yönü sıfırlıyor.
- Konum takibi (6DoF) yok: yalnızca dönme. Tablet yürüyerek taşınırsa hedefler de taşınır.
- Zemin varsayımı: kameranın 1,35 m altı.

## 11–12. Hedefler, çarpışma

- 2 IPSC (5–6,5 m), 3 popper (9–10 m), 1 gong (14 m); mesafe ölçeği 0,6 / 1 / 1,6.
- Canvas dokulara mermi deliği ve çelik izi çiziliyor. Popper basit yerçekimiyle devriliyor, gong sönümlü sarkaç.
- Fizik motoru yok; isabet tamamen raycast.

## 13. Ses ve efektler

- Sentez silah sesi (yüksek geçiren tık + alçak geçiren gürültü + bas darbe + yankı), çelik çınlaması (mesafeye göre gecikmeli), kağıt, boş tık, şarjör, sürgü, bip.
- Namlu alevi (sprite + nokta ışık), duman, kovan (yerçekimli), toz.

## 14. Performans sorunları (ölçülmüş)

- El algılama tablet GPU'sunda 90–100 ms; çizimle GPU paylaşıldığı için saniyede ~7 sonuç. Hızlı hareketlerde silah geriden geliyor.
- Ana iş parçacığında algılama yapıldığında 12 kareye düşüyordu (çözüldü: Worker).
- El maskesi 256 px'den büyütüldüğü için kenarları basamaklı.
- CDP ekran görüntülerinde altta koyu bir şerit görünüyor (innerHeight 706, görüntü 802); gerçek ekranda olup olmadığı doğrulanmadı.

## 15. Masaüstü uyumluluğu

- Fare modu var ("kamerasız dene"): fare nişan, tık ateş, R şarjör.
- Masaüstünde web kamerası arka kamera gibi açılıyor; AR modu web kamerası için anlamlı değil (kullanıcıya bakıyor).

## 16. Eksikler (yeni hedeflere göre)

- Sanal FPS modu yok. Kamera seçimi ve yetenek testi yok. Kalibrasyon yok. ADS kontrolü yok (yalnızca sabit zoom ayarı). Yüz ve vücut takibi yok.
- Silahlar modüler değil (tek Glock, sabit sayılar). Oyun modu yalnızca serbest ve süreli. HUD'da isabet oranı, takip durumu, FPS yok.
- Tüm mantık tek dosyada (`app.js`).

## 17. Yeni mimari önerisi

```
index.html            SHOOT kabuğu: menüler, HUD, ayarlar, kalibrasyon ekranı
main.js               Menü, ayarlar, mod geçişi (UIManager + giriş noktası)
core/settings.js      Kalıcı ayarlar (localStorage)
core/camera.js        CameraManager + CameraCapabilityDetector
core/tracker.js       HandTrackingManager (worker.js ile konuşur; video-normalize çıktı)
core/aim.js           MotionController/AimController: kalibrasyon, ölü bölge, hassasiyet, ivme, sınırlar
core/audio.js         AudioManager
core/weapons.js       WeaponManager: silah tanımları (model, şarjör, geri tepme, ses, ADS konumu)
core/fx.js            Görsel efektler (alev, duman, kovan, toz)
modes/ar.js           SHOOT AR (mevcut El Poligonu davranışı korunarak taşındı)
modes/fps.js          SHOOT FPS (sanal harita, hareketle nişan, ADS)
range.js / glock.js   Hedefler ve Glock (korunuyor)
worker.js             Algılama worker'ı (korunuyor)
```

Mod arayüzü: `start(opts)`, `stop()`, kendi döngüsü; ortak modüller (takip, ses, silah, efekt) paylaşılıyor. Yüz/vücut takibi aynı worker'a ikinci görev olarak eklenecek (Faz 3–4).

## 18. Teknoloji tercihleri

- three.js ve MediaPipe Tasks Vision kalıyor (çalışıyor, ücretsiz, derleme gerektirmiyor).
- Algılama Web Worker'da kalıyor; WebGPU şimdilik yok (MediaPipe Tasks tarayıcıda WebGL/CPU kullanıyor).
- Fizik motoru şimdilik eklenmiyor: hedefler için raycast + basit dinamik yeterli; Faz 5'te gerekirse hafif bir kütüphane değerlendirilecek.
- Çok oyunculu için WebRTC DataChannel (eşler arası, yalnızca oyun durumu) + küçük bir sinyal sunucusu planlanıyor (Faz 7). Kamera görüntüsü asla gönderilmeyecek.
