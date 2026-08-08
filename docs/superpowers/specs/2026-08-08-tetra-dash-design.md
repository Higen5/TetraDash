# TETRA DASH — Tasarım Dokümanı

**Tarih:** 2026-08-08
**Durum:** Onaylandı (uygulama planı bekliyor)

Geometry Dash ile Tetris'i birleştiren, tarayıcıda çalışan sonsuz koşu oyunu.

## 1. Konsept

Oyuncu bir tetromino'dur. Zeminde koşar, zıplar ve havada dönerek önüne gelen duvarlardaki
kendi şekline oyulmuş deliklerden geçmeye çalışır. Her duvarı geçtiğinde kuyruktaki bir
sonraki tetromino'ya dönüşür.

Her duvar aynı anda üç soru sorar:

1. Ne zaman zıplayacaksın?
2. Hangi rotasyonda olacaksın?
3. Delik hangi yükseklikte?

Tek mod vardır: sonsuz koşu. Bölüm, seviye editörü ve mobil dokunmatik destek kapsam dışıdır.

## 2. Kontroller

| Girdi | Etki |
|---|---|
| `Space` / sol tık | Zıpla — basma süresi yüksekliği belirler (bkz. 3.2) |
| `←` `→` | 90° döndür (saat yönü / tersi), havada ve yerde |
| `Space` | Menüde ve ölüm ekranında: başlat / yeniden başla |
| `P` | Duraklat / devam |
| `R` | Anında yeniden başla |
| `M` | Sesi aç / kapat |

Ekranın sağ üstünde ses ve duraklat düğmeleri her durumda görünür. Düğme alanına yapılan
tıklama zıplamayı tetiklemez.

## 3. Oyun mekaniği

### 3.1 Dünya ve kamera

Kamera sabittir. Dünya sola akar; oyuncu ekranın solunda sabit bir X konumunda durur.
Zemin ekranın altında yatay bir çizgidir. Yatay hız zamanla artar (bkz. 3.6).

### 3.2 Oyuncu

Oyuncu 4 hücreden oluşan bir tetromino'dur. Hücre boyutu sabittir (`CELL`). Konumu bir
piksel koordinatı (`x`, `y`) ve bir rotasyon indeksidir (0–3).

Fizik: sabit yerçekimi, zeminde zıplama. Zıplama anında dikey hız `v0` atanır.

**Zıplama Geometry Dash modelidir**, iki parçası var:

1. **Değişken yükseklik.** Tuş bırakıldığında yükseliş `JUMP_CUT` oranına kırpılır. Kısa
   dokunuş ~2 hücrelik hop, basılı tutma ~6 hücrelik tam zıplama verir.
2. **Otomatik tekrar.** Tuş basılı tutulduğu sürece parça yere değer değmez tekrar zıplar.

Delikler tam zıplama yüksekliğine göre üretilir (bkz. 3.4), dolayısıyla kısa hop yalnızca
oyuncuya ek kontrol verir; geçilebilirlik garantisini etkilemez.
Rotasyon anlıktır — çarpışma hesabı yeni rotasyonu hemen kullanır — ama görsel olarak
kısa bir tween ile döner. Bu ayrım önemlidir: oyuncu gördüğü ile çarptığı arasında fark
hissetmemeli, o yüzden tween süresi kısa tutulur.

### 3.3 Duvarlar

Duvar, ekran yüksekliğinde dikey bir hücre sütunudur (genişliği `WALL_COLS` hücre).
İçinde tek bir delik vardır.

Delik, oyuncunun **o duvara vardığı andaki tetromino'sunun** belirli bir rotasyonuna uyacak
şekilde oyulur. Şekil değişimi duvar geçildiği anda olur, yani N'inci duvarın şekli kuyruğun
N'inci elemanıdır. Kuyruk deterministik olduğu için üretici duvarı üretirken bu şekli
indeksinden okur.

Delik, şeklin siluetinin **dikeyde** `tolerance` hücre kadar genişletilmesiyle elde edilir.
Yatayda genişletme yapılmaz — duvar zaten şeklin genişliği kadar kalındır, yatay pay onu
tamamen delerdi.

`tolerance` zorlukla birlikte 2 → 1 hücreye iner ve **0'a inmez**: oyuncunun dikey konumu
sürekli bir fizik değeridir, ızgaraya hizalı değildir, dolayısıyla sıfır paylı bir delikten
geçmek şansa kalırdı.

Duvarın kalınlığı en az `WALL_MIN_COLS` (2) hücredir. Tek hücrelik duvarlar (dikey `I`)
görsel olarak neredeyse görünmez ve fark edilmeden geçilir; eksik kolonlarda son kolonun
profili tekrarlanır.

Bu mekanik **tam eşleştirme değil, sığdırmadır**: küçük kesitli bir şekil geniş bir delikten
geçebilir, ama büyük kesitli bir şekil dar bir yarığa sığmaz. Rotasyonu belirleyici kılan
budur.

### 3.4 Geçilebilirlik garantisi

**Bu tasarımın en kritik kuralı:** üretilen her duvar geçilebilir olmalıdır. Doğrulama
olmadan prosedürel üretim er geç imkânsız bir duvar üretir ve oyun haksızlaşır.

Üretici bir duvar oluşturduktan sonra iki koşulu doğrular:

1. **Erişilebilirlik:** deliğin oyuncu şekline ayrılmış boşluğunun alt kenarı, zemin
   hizası ile maksimum zıplama yüksekliği arasında olmalı. Ayrıca zıplama yayının o
   yükseklikte geçirdiği süre, oyuncunun duvar kalınlığını kat etmesine yetmeli — tepe
   noktasına çok yakın delikler pratikte geçilemez, o yüzden maksimum yüksekliğin hemen
   altında bir güvenlik payı bırakılır.
2. **Zaman:** bir önceki duvardan bu duvara kalan süre, gereken rotasyon sayısı ve zıplama
   zamanlaması için yeterli olmalı:

   ```
   t_mevcut  = mesafe / yatay_hız
   t_gerekli = REAKSIYON + ROTASYON_SÜRESİ × gerekenRotasyonSayısı
             + (zıplama gerekiyorsa ZIPLAMA_PAYI)
   t_mevcut >= t_gerekli
   ```

   `gerekenRotasyonSayısı` en fazla 2'dir, çünkü her iki yöne de dönülebilir.

Doğrulama başarısız olursa delik yeniden konumlandırılır. `MAX_DENEME` kez başarısız olursa
üretici **güvenli varsayılan duvara** düşer: geniş, zemin hizasında delik. Bu, üretimin
hiçbir koşulda oyunu kilitlememesini garanti eder.

### 3.5 Çarpışma ve ölüm

Duvarın hangi hücrelerinin dolu olduğunu ızgara belirler, ama test piksel dikdörtgeni
üzerinden yapılır: oyuncunun dikey konumu sürekli olduğu için ızgaraya yuvarlamak zıplamayı
kademeli ve kötü hissettirirdi. Oyuncunun 4 hücresinin piksel kutusu — küçük bir affetme
payıyla küçültülmüş — duvarın dolu bir hücresiyle çakışıyorsa ölüm.

Ölümde parça 4 küpe ayrılıp parçacık olarak dağılır, ekran sarsılır ve kısa bir kırmızı
flash olur. Ölüm animasyonundan sonra oyun `DEAD` durumunda tuş bekler.

### 3.6 Zorluk eğrisi

Tek mod sonsuz olduğu için öğretme işini eğrinin kendisi yapar.

**Isınma (0–15 sn):**
- Düşük yatay hız, geniş duvar aralığı
- `tolerance` = 2 hücre
- Kuyrukta yalnızca `O` ve `I` parçaları
- Ekranda sönümlenen ipuçları: önce "SPACE = ZIPLA", ardından "← → = DÖNDÜR"

**Isınma sonrası:**
- Yatay hız ve duvar sıklığı kademeli artar, tanımlı bir tavana kadar
- `tolerance` 2 → 1 → 0 hücreye iner
- 7 tetromino'nun tamamı kuyruğa girer

Tüm eğri katsayıları `CONFIG` içinde tek blokta durur; ince ayar koda dokunmadan yapılır.

### 3.7 Parça kuyruğu

**7-bag randomizer** (Tetris standardı): 7 parça karıştırılıp sırayla dağıtılır, torba
bitince yenisi karılır. Aynı parçanın uzun süre gelmemesini ve arka arkaya tekrarını önler.

Isınma fazında torba yalnızca `O` ve `I` içerir.

Oyun her zaman birkaç duvarı önceden üretip hazır tutar. Oyuncunun şekli, geçilmemiş ilk
duvarın şeklidir; HUD'daki "sıradaki 3 parça" ise hazır duvarlardan okunur. Böylece önizleme
bir tahmin değil, gerçek veridir. Planlamayı mümkün kılan şey budur.

Rotasyon her şekil değişiminde rastgele başlar — her duvar gerçekten bir döndürme kararı
gerektirsin diye.

### 3.8 Skor

- Kat edilen mesafe skora sürekli katkı yapar
- Her duvar geçişi sabit bonus × combo çarpanı verir
- Combo ardışık temiz geçişlerle artar, tanımlı bir tavanda durur, ölümde sıfırlanır
- En yüksek skor `localStorage`'da saklanır

## 4. Ses

WebAudio API ile **sentezlenmiş** chiptune: kare dalga arpej + kick/hat. Harici ses dosyası
yoktur, dolayısıyla telif sorunu ve yükleme gecikmesi de yoktur.

Duvar aralığı BPM'e hizalanır: iki duvar arası mesafe, bir vuruşun kat edilen mesafesinin
tam katı olacak şekilde yuvarlanır. Zorluk arttıkça bu kat sayısı düşer (örneğin 4 vuruş →
3 → 2), yani duvarlar sıklaşırken ritimle hizalı kalır. Yuvarlama sonucu 3.4'teki zaman
koşulunu ihlal ederse bir üst kata çıkılır — geçilebilirlik garantisi ritim hizasını ezer.
Geometry Dash hissinin asıl kaynağı bu senkrondur.

**Müzik varsayılan olarak kapalıdır** ve kapalıyken `AudioContext` hiç kurulmaz. Tercih
`localStorage`'da saklanır. Tarayıcılar kullanıcı etkileşimi olmadan ses başlatmaya izin
vermez; ses açıldığında context ilk girdide `resume()` edilir.

## 5. Görsel

Neon / synthwave. Koyu zemin, paralaks ızgara arka plan, parlayan bloklar, hareket izi ve
parçacıklar.

Renkler klasik Tetris paletidir: I=camgöbeği, O=sarı, T=mor, S=yeşil, Z=kırmızı, J=mavi,
L=turuncu.

HUD: skor, combo çarpanı, en yüksek skor, sıradaki 3 parça.

Canvas sabit bir iç çözünürlükte çizilir ve CSS ile ölçeklenir; `devicePixelRatio` hesaba
katılır.

## 6. Dosya yapısı

Build adımı yoktur. Tek JS dosyası kullanılır, böylece `file://` üzerinden çift tıkla
açıldığında da çalışır (ES modüllere bölünseydi yerel sunucu zorunlu olurdu).

```
index.html    canvas + HUD iskeleti
style.css     düzen, ölçekleme, HUD stilleri
game.js       oyunun tamamı
test.html     saf mantık testleri (bağımlılıksız)
```

### game.js iç yapısı

Tek dosya, ama net bantlara ayrılmış — her bant tek işten sorumlu:

| Bant | Sorumluluk |
|---|---|
| `CONFIG` | Tüm ayar sabitleri: yerçekimi, zıplama gücü, hücre boyutu, hız ve zorluk katsayıları |
| `TETROMINOES` | 7 şeklin hücre ve rotasyon tabloları |
| `RNG` | Seed'li rastgelelik + 7-bag kuyruğu |
| `Player` | Fizik, rotasyon, durum |
| `WallGenerator` | Duvar üretimi + geçilebilirlik doğrulaması |
| `Collision` | Hücre ızgarası çakışma testi |
| `Renderer` | Çizim — oyun durumunu okur, değiştirmez |
| `Audio` | WebAudio sentezi |
| `Loop` | Sabit adımlı fizik + durum makinesi |

**Kritik ayrım:** `Collision`, `WallGenerator` ve `RNG` saf mantıktır — çizimden, zamandan
ve DOM'dan bağımsız. Hata çıkarsa orada çıkar ve orayı ayrı test edebiliriz.

`game.js` ES modülü değil klasik script'tir (`file://` uyumluluğu için). Test edilebilir saf
parçalar tek bir global nesne altında dışa açılır, `test.html` bunu kullanır. Dosya kendini
otomatik başlatmaz: yalnızca sayfada oyun canvas'ı varsa oyunu kurar, böylece `test.html`
içine dahil edildiğinde oyun döngüsü çalışmaz.

## 7. Durum makinesi

```
MENU ──Space──> PLAYING ──çarpışma──> DEAD ──Space/R──> PLAYING
```

- **MENU:** başlık, en yüksek skor, "SPACE ile başla"
- **PLAYING:** oyun döngüsü
- **DEAD:** ölüm animasyonu, skor özeti, tuş bekler

## 8. Hata durumları ve sınır koşulları

| Durum | Davranış |
|---|---|
| Sekme arka plana alınır, `deltaTime` patlar | `deltaTime` bir tavana kırpılır; `visibilitychange` olayında oyun duraklatılır |
| `AudioContext` otomatik başlatılamaz | İlk kullanıcı girdisinde `resume()` |
| `localStorage` erişilemez (bazı tarayıcılarda `file://`) | `try/catch`; skor kaydı sessizce atlanır, oyun etkilenmez |
| Üretici doğrulaması sürekli başarısız | `MAX_DENEME` sonrası güvenli varsayılan duvar |
| Pencere yeniden boyutlandırılır | Canvas ölçeği yeniden hesaplanır; oyun mantığı iç çözünürlükte kalır |
| Tuş basılı tutulur | Zıplama tekrarlamaz (kenar tetiklemeli); rotasyon tekrarlamaz |

## 9. Test kapsamı (`test.html`)

Bağımlılıksız, tarayıcıda açılıp sonuçları listeleyen basit bir test sayfası. Yalnızca saf
mantık test edilir:

1. **Tetromino tabloları:** her şeklin 4 rotasyonu var ve her rotasyonda tam 4 hücre
2. **Çarpışma:** bilinen çakışan ve çakışmayan vakalar doğru sonuç veriyor
3. **7-bag:** ardışık her 7'lik grupta 7 parçanın her biri tam bir kez geçiyor
4. **Üretici (en önemlisi):** çok sayıda duvar üretilip hepsinin geçilebilirlik doğrulamasını
   geçtiği kontrol edilir — hem ısınma hem tavan zorluk ayarlarında
5. **Zorluk eğrisi:** hız ve tolerance zamanla monoton ilerliyor, sınır değerlerde tanımlı
   aralıkta kalıyor

## 10. Kapsam dışı

Bu sürümde yapılmayacaklar:

- Elle tasarlanmış bölümler, yüzde ilerleme çubuğu
- Seviye editörü ve paylaşım
- Mobil dokunmatik kontrol
- Yerçekimi ters çevirme portalları, uçuş modu
- Çevrimiçi skor tablosu
- Harici ses dosyaları

## 11. Ayarlanacak değerler

Fizik ve zorluk sabitlerinin (yerçekimi, zıplama gücü, hız aralığı, duvar aralığı, reaksiyon
payları, BPM) başlangıç değerleri uygulama sırasında belirlenip oynanarak ince ayar
yapılacaktır. Hepsi `CONFIG` içinde tek blokta durur ve şu bağıntıya uymalıdır: zıplamanın
havada kalma süresi, duvarlar arasındaki minimum sürenin altında kalmalı — aksi halde
oyuncu bir sonraki duvara hâlâ havadayken varır ve zıplama kararı anlamsızlaşır.
