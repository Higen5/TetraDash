# TETRA DASH

Geometry Dash ile Tetris'i birleştiren, tarayıcıda çalışan sonsuz koşu oyunu.

**Sen bir tetromino'sun.** Zeminde koşuyorsun, zıplıyorsun ve havada dönerek önüne
gelen duvarlardaki kendi şekline oyulmuş deliklerden geçmeye çalışıyorsun. Her duvarı
geçtiğinde sıradaki tetromino'ya dönüşüyorsun.

Her duvar aynı anda üç soru sorar:

1. Ne zaman zıplayacaksın?
2. Hangi rotasyonda olacaksın?
3. Delik hangi yükseklikte?

## Oynamak için

`index.html` dosyasını herhangi bir tarayıcıda aç. Kurulum, derleme adımı, bağımlılık yok —
çift tıklaman yeterli.

## Kontroller

| Tuş | Etki |
|---|---|
| `Space` / tık | Zıpla — **basılı tut, daha yükseğe çık** |
| `←` `→` | 90° döndür |
| `P` | Duraklat / devam |
| `R` | Yeniden başla |
| `M` | Sesi aç / kapat |

**Zıplama Geometry Dash gibi çalışır.** Tuşu ne kadar basılı tuttuğun zıplama yüksekliğini
belirler: kısa dokunuş ~2 hücrelik bir hop, basılı tutmak ~6 hücrelik tam zıplama. Basılı
tutmaya devam edersen parça yere değer değmez kendiliğinden tekrar zıplar.

Sağ üstte ses ve duraklat düğmeleri her zaman görünür. **Müzik varsayılan olarak kapalıdır**;
açarsan tercih hatırlanır. Sol üstte skorun, sağda sıradaki 3 parçan görünür — önizleme
sayesinde oyun saf refleks olmaktan çıkar, hazırlanabilirsin.

## Nasıl çalışıyor

**Delik gerçekten senin şeklin.** Duvarın kalınlığı, o duvardaki tetromino'nun genişliği
kadardır ve delik şeklin gerçek silueti olarak oyulur. Yatay `I` için 1 satırlık geniş
yarık, dikey `I` için 4 satırlık dar yarık çıkar. Küçük kesitli bir şekil geniş bir
delikten geçebilir, ama büyük kesitli bir şekil dar bir yarığa asla sığmaz — rotasyonun
bu yüzden önemli.

**Her duvar geçilebilir.** Üretici bir duvar ürettikten sonra iki şeyi doğrular: deliğin
yüksekliği zıplama yayının erişebileceği bantta mı, ve bir önceki duvardan bu duvara kalan
süre tepki + rotasyon + zıplama zamanlaması için yeterli mi. Doğrulama başarısız olursa
delik yeniden konumlandırılır; ısrarla başarısız olursa üretici zemin hizasında delikli
güvenli bir duvara düşer. Bu garanti olmadan prosedürel üretim er geç imkânsız bir duvar
üretir ve oyun haksızlaşır.

**Zorluk eğrisi öğretiyor.** İlk 5 saniye duvarsız serbest koşu, ilk 15 saniye yalnızca
`O` ve `I` parçalarıyla geniş paylı ısınma. Sonra hız, duvar sıklığı ve delik hassasiyeti
kademeli sıkışır, 7 parçanın tamamı devreye girer. Parçalar **7-bag** yöntemiyle dağıtılır
(Tetris standardı): her torbada 7 parçanın her biri bir kez geçer.

**Ses sentezlenmiş.** Chiptune müzik WebAudio ile üretilir — harici ses dosyası ve telif
sorunu yok. Duvar aralıkları vuruşa hizalanır, yani engeller müzikle senkron gelir. Varsayılan
olarak kapalı; açmadıkça ses bağlamı hiç kurulmaz.

## Dosyalar

| Dosya | İçerik |
|---|---|
| `index.html` | Canvas iskeleti |
| `style.css` | Düzen ve ölçekleme |
| `game.js` | Oyunun tamamı — sıfır bağımlılık |
| `test.html` | Saf mantık testleri |

`game.js` klasik script'tir (ES modülü değil), bu yüzden `file://` üzerinden de çalışır.
Saf mantık — çarpışma, duvar üretici, rastgelelik, zorluk eğrisi — `window.TETRA` altında
dışa açılır ve çizimden, zamandan, DOM'dan bağımsızdır.

## Testler

`test.html` dosyasını tarayıcıda aç. 52 test koşar: tetromino rotasyon tabloları, 7-bag
dağılımı, çarpışma vakaları, zıplama yüksekliği ve otomatik tekrar zıplama, HUD düğmelerinin
hedef alanları, zorluk eğrisinin monotonluğu ve — en önemlisi — 3000 üretilmiş duvarın
tamamının geçilebilirlik doğrulamasından geçtiği.

## Tasarım ve plan

Oyunun tasarım dokümanı ve uygulama planı `docs/superpowers/` altında.

## Lisans

MIT
