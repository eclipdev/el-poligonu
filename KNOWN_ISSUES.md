# SHOOT — Bilinen sorunlar

| # | Sorun | Etki | Durum |
|---|---|---|---|
| KI-01 | Tablet ön ve arka kamerayı aynı anda açamıyor (NotReadableError). | Yüz + el için iki kamera kullanılamıyor; ADS tek kameradan el derinliğiyle hesaplanıyor. | Tasarım gereği (TD-09) |
| KI-02 | El takibi tablette saniyede 6–9 sonuç veriyor (~100 ms). | Nişan hızlı harekette geride kalabilir; yumuşatma bunu kısmen saklıyor. | Açık |
| KI-03 | Tablet ön kamerasında el kolayca kadrajın altına iniyor. | El kaybolur; oyun uyarı gösteriyor. Tablet hafif aşağı eğilmeli. | Kısmen çözüldü |
| KI-08 | El yokken tarama saniyede ~3 sonuç veriyor. | El ilk gösterildiğinde bulunması 0,3–0,6 s sürebilir. | Açık |
| KI-04 | Kalibrasyon kamera başına ayrı tutulmuyor. | Kamera değişince yeniden kalibrasyon gerekir. | Açık |
| KI-05 | Kalite ayarı (Düşük / Otomatik / Yüksek) henüz render çözünürlüğüne tam bağlı değil. | Ayarın etkisi sınırlı. | Açık |
| KI-06 | CDP ile alınan tablet ekran görüntülerinin altında koyu şerit. | Yalnızca test görüntüsü; oyunda görülmedi. | İzleniyor |
| KI-07 | MediaPipe ve three.js CDN'den yükleniyor. | İnternet yoksa oyun açılmaz. | Açık |
