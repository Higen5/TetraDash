# TETRA DASH Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tarayıcıda çalışan, oyuncunun bir tetromino olduğu Geometry Dash tarzı sonsuz koşu oyunu.

**Architecture:** Build adımı yok. Klasik `<script>` ile yüklenen tek `game.js`, `file://` üzerinden açılabilir. Saf mantık (`Shapes`, `Rng`, `Collision`, `WallGen`, `Difficulty`) global `TETRA` nesnesi altında dışa açılır; `test.html` bunları bağımlılıksız test eder. Oyun yalnızca sayfada `#game` canvas'ı varsa başlar.

**Tech Stack:** Vanilla JS (ES2020), Canvas 2D, WebAudio API, localStorage. Sıfır bağımlılık.

## Global Constraints

- Dosyalar: `index.html`, `style.css`, `game.js`, `test.html`. Başka dosya yok.
- `game.js` ES modülü DEĞİL — klasik script. `import`/`export` kullanılmaz.
- Harici varlık yok: font, resim, ses dosyası, CDN yok. Ses WebAudio ile sentezlenir.
- Tüm ayar sabitleri `CONFIG` bloğunda tek yerde toplanır.
- Saf mantık DOM, `Date.now()` ve çizimden bağımsız olmalı — test edilebilirliğin şartı.
- Her duvar geçilebilir olmalı (spec §3.4). Doğrulama başarısızsa güvenli varsayılan duvar.
- Mobil dokunmatik, bölümler, seviye editörü kapsam dışı.
- Fizik kısıtı: zıplamanın havada kalma süresi < duvarlar arası minimum süre.

---

## File Structure

| Dosya | Sorumluluk |
|---|---|
| `index.html` | Canvas, HUD overlay iskeleti, script/style bağlantıları |
| `style.css` | Sayfa düzeni, canvas ölçekleme, HUD ve overlay stilleri |
| `game.js` | Oyunun tamamı; §"game.js bantları" sırasına göre yazılır |
| `test.html` | `game.js`'i yükleyip `TETRA` altındaki saf mantığı test eden sayfa |

**game.js bantları (dosya içi sıra):** `CONFIG` → `Shapes` → `Rng` → `Collision` → `Difficulty` → `WallGen` → `Player` → `Particles` → `Renderer` → `Audio` → `Game` (loop + durum makinesi) → `TETRA` export + koşullu bootstrap.

---

### Task 1: İskelet, canvas ve test koşucusu

**Files:**
- Create: `index.html`, `style.css`, `game.js`, `test.html`

**Interfaces:**
- Produces: `window.TETRA` (saf mantık dışa açma noktası); `TETRA.test.run(suites)` test koşucusu; `CONFIG` sabitleri.

- [ ] **Step 1:** `index.html` yaz — `#game` canvas, HUD overlay elemanları (skor, combo, best, next-3 mini canvas), menü/ölüm overlay katmanı, `style.css` ve `game.js` bağlantıları.
- [ ] **Step 2:** `style.css` yaz — koyu arka plan, canvas'ı en-boy oranını koruyarak ortalayan düzen, HUD monospace tipografi, overlay merkezleme, `image-rendering` ayarı.
- [ ] **Step 3:** `game.js` içine `CONFIG` bloğunu yaz: iç çözünürlük, `CELL`, yerçekimi, zıplama gücü, hız aralığı, duvar kalınlığı, BPM, reaksiyon payları, tolerance eğrisi, combo tavanı.
- [ ] **Step 4:** Canvas kurulumu: `devicePixelRatio` ölçekleme, yeniden boyutlandırmada ölçek yeniden hesaplama, sabit iç çözünürlük.
- [ ] **Step 5:** Dosya sonunda `window.TETRA = {...}` ve koşullu bootstrap: `#game` yoksa oyunu başlatma.
- [ ] **Step 6:** `test.html` yaz — `game.js`'i script olarak yükler (canvas yok, oyun başlamaz), basit assert/suite koşucusu, sonuçları yeşil/kırmızı listeler.
- [ ] **Step 7:** `test.html`'i açıp koşucunun 0 test ile "PASS" verdiğini doğrula.
- [ ] **Step 8:** Commit.

---

### Task 2: Tetromino tabloları ve 7-bag kuyruğu

**Files:** Modify `game.js`, `test.html`

**Interfaces:**
- Produces: `Shapes.NAMES` (7 harf), `Shapes.cells(name, rot) -> [[x,y]×4]`, `Shapes.COLORS[name]`; `Rng.create(seed) -> {next()}`, `Rng.bagQueue(rng, names) -> {at(i)}` (indeksten okunabilir, tembel üretilen sonsuz kuyruk).

- [ ] **Step 1:** Test yaz: her şeklin 4 rotasyonu var, her rotasyonda tam 4 hücre, hücreler negatif olmayan koordinatlarda normalize.
- [ ] **Step 2:** Testi koştur — FAIL (`Shapes` tanımsız).
- [ ] **Step 3:** `Shapes` bandını yaz: 7 tetromino'nun taban hücreleri, rotasyon üretimi, normalizasyon, klasik Tetris renkleri.
- [ ] **Step 4:** Testi koştur — PASS.
- [ ] **Step 5:** Test yaz: `bagQueue` ardışık her 7'lik dilimde 7 parçanın her birini tam bir kez veriyor; `at(i)` aynı indeks için hep aynı sonucu döndürüyor (deterministiklik — üreticinin buna bağımlı olması şart).
- [ ] **Step 6:** Testi koştur — FAIL.
- [ ] **Step 7:** `Rng` bandını yaz: seed'li LCG/xorshift + torbaları tembel üreten indekslenebilir kuyruk.
- [ ] **Step 8:** Testi koştur — PASS. Commit.

---

### Task 3: Çarpışma

**Files:** Modify `game.js`, `test.html`

**Interfaces:**
- Produces: `Collision.hits(playerCells, wall) -> bool`, burada `wall = {colStart, colCount, solid: Set<"c,r">}`; `Collision.playerCells(player) -> [[c,r]×4]` (piksel konumunu ızgara hücrelerine çevirir).

- [ ] **Step 1:** Test yaz: bilinen çakışan vaka `true`, deliğin tam ortasındaki vaka `false`, delik kenarına bir hücre taşan vaka `true`.
- [ ] **Step 2:** Testi koştur — FAIL.
- [ ] **Step 3:** `Collision` bandını yaz — saf fonksiyonlar, DOM/zaman bağımsız.
- [ ] **Step 4:** Testi koştur — PASS. Commit.

---

### Task 4: Zorluk eğrisi

**Files:** Modify `game.js`, `test.html`

**Interfaces:**
- Produces: `Difficulty.at(t) -> {speed, tolerance, beatsPerWall, shapePool}` (t = saniye).

- [ ] **Step 1:** Test yaz: `t=0`'da hız taban değerde, tolerance 2, havuz sadece `["O","I"]`; ısınma sonrası havuz 7 parça; hız monoton artıyor ve tavanı aşmıyor; tolerance monoton azalıyor ve 0'ın altına inmiyor; `beatsPerWall` tanımlı aralıkta kalıyor.
- [ ] **Step 2:** Testi koştur — FAIL.
- [ ] **Step 3:** `Difficulty` bandını yaz; tüm katsayılar `CONFIG`'ten okunur.
- [ ] **Step 4:** Testi koştur — PASS. Commit.

---

### Task 5: Duvar üretici ve geçilebilirlik garantisi

**Files:** Modify `game.js`, `test.html`

**Interfaces:**
- Consumes: `Shapes`, `Rng`, `Difficulty`, `CONFIG`.
- Produces: `WallGen.create(rng, queue) -> {next(prevX, t) -> wall}`; `wall = {x, colStart, colCount, solid, shape, holeRow, index, safe}`; `WallGen.reachable(wall, speed) -> bool` (test edilebilir doğrulama).

- [ ] **Step 1:** Test yaz: üretilen duvarın deliği, kuyruğun `index`'inci şeklinin bir rotasyonunu `tolerance` payıyla içeriyor.
- [ ] **Step 2:** Test yaz (**planın en önemli testi**): ısınma ve tavan zorluk ayarlarında çok sayıda ardışık duvar üretilir; hepsi `reachable` doğrulamasını geçer ve delik alt kenarı zıplama yayı + güvenlik payı aralığında kalır.
- [ ] **Step 3:** Test yaz: doğrulama sürekli başarısız olacak şekilde zorlandığında (imkânsız hız/aralık) üretici `safe: true` varsayılan duvarı döndürüyor, asla `null` veya sonsuz döngü değil.
- [ ] **Step 4:** Testleri koştur — FAIL.
- [ ] **Step 5:** `WallGen` bandını yaz: delik oyma (şekil hücrelerini `tolerance` kadar dilate), erişilebilirlik + zaman koşulu doğrulaması, BPM'e yuvarlama (koşulu ihlal ederse bir üst kata çık), `MAX_DENEME` sonrası güvenli varsayılan.
- [ ] **Step 6:** Testleri koştur — PASS. Commit.

---

### Task 6: Oyuncu fiziği ve oyun döngüsü

**Files:** Modify `game.js`

**Interfaces:**
- Produces: `Player.create()`, `Player.step(p, dt, speed)`, `Player.jump(p)`, `Player.rotate(p, dir)`; `Game` durum makinesi (`MENU`/`PLAYING`/`DEAD`).

- [ ] **Step 1:** `Player` bandını yaz: yerçekimi, zemin teması, tek zıplama, anlık rotasyon + görsel tween.
- [ ] **Step 2:** `Game` bandını yaz: sabit adımlı fizik akümülatörü, `dt` kırpma, `visibilitychange`'de duraklatma, durum makinesi, girdi bağlama (kenar tetiklemeli `Space`/`←`/`→`/`R`/`M`), duvar listesi güncelleme ve ekran dışına çıkanları atma.
- [ ] **Step 3:** Geçici düz çizim ile tarayıcıda çalıştır: zıplama, dönme, duvara çarpınca `DEAD`, `Space` ile yeniden başlama doğrulanır.
- [ ] **Step 4:** Fizik kısıtını doğrula: havada kalma süresi < minimum duvar aralığı süresi; ihlal varsa `CONFIG`'i ayarla. Commit.

---

### Task 7: Render, HUD ve parçacıklar

**Files:** Modify `game.js`, `style.css`

- [ ] **Step 1:** `Particles` bandını yaz: ölümde 4 küpe ayrılma, yer izi.
- [ ] **Step 2:** `Renderer` bandını yaz: paralaks ızgara arka plan, neon parıltılı bloklar, duvarlar, oyuncu + hareket izi, zemin çizgisi, ekran sarsıntısı ve ölüm flash'ı. Oyun durumunu okur, değiştirmez.
- [ ] **Step 3:** HUD çizimi: skor, combo çarpanı, best; sıradaki 3 parçanın mini önizlemesi.
- [ ] **Step 4:** Menü ve ölüm overlay'leri; ısınma fazında sönümlenen ipuçları ("SPACE = ZIPLA", sonra "← → = DÖNDÜR").
- [ ] **Step 5:** Tarayıcıda görsel doğrulama. Commit.

---

### Task 8: Ses, skor kalıcılığı ve sınır koşulları

**Files:** Modify `game.js`

**Interfaces:**
- Produces: `Audio.init()`, `Audio.toggle()`, `Audio.beatTime()` (duvar aralığı hizası için).

- [ ] **Step 1:** `Audio` bandını yaz: WebAudio ile kare dalga arpej + kick/hat döngüsü, `CONFIG.BPM`'e bağlı zamanlama, `M` ile aç/kapa.
- [ ] **Step 2:** İlk kullanıcı girdisinde `AudioContext.resume()`; ses başlatılamazsa oyun sessizce sessiz devam eder.
- [ ] **Step 3:** Skor ve combo mantığı; en yüksek skor `localStorage`'da `try/catch` ile — erişilemezse kayıt atlanır, oyun etkilenmez.
- [ ] **Step 4:** Sınır koşullarını geç: sekme değişimi, pencere yeniden boyutlandırma, tuş basılı tutma (zıplama/rotasyon tekrarlamaz).
- [ ] **Step 5:** `test.html`'i koştur — tüm testler PASS. Tarayıcıda tam oyun turu oyna. Commit.

---

## Self-Review

**Spec coverage:** §2 kontroller → Task 6; §3.1–3.2 → Task 6; §3.3–3.4 duvar/garanti → Task 5; §3.5 çarpışma/ölüm → Task 3 + 7; §3.6 zorluk → Task 4; §3.7 kuyruk → Task 2; §3.8 skor → Task 8; §4 ses → Task 8; §5 görsel → Task 7; §6 dosya yapısı → Task 1; §7 durum makinesi → Task 6; §8 sınır koşulları → Task 1 (resize) + 6 (görünürlük, dt) + 8 (audio, localStorage) + 5 (üretici çaresizliği); §9 testler → Task 2–5.

**Type consistency:** `wall` şekli Task 3'te tüketilir, Task 5'te üretilir — alan adları (`colStart`, `colCount`, `solid`) iki taskta da aynı. `Difficulty.at(t)` çıktısı Task 5 ve 6'da aynı alan adlarıyla okunur. `queue.at(i)` deterministikliği Task 2'de test edilir, Task 5'te ona güvenilir.
