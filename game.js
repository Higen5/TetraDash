/* TETRA DASH — Geometry Dash x Tetris
 *
 * Klasik script (ES modülü değil), böylece file:// üzerinden de çalışır.
 * Saf mantık window.TETRA altında dışa açılır; test.html onu kullanır.
 * Dosya kendini yalnızca sayfada #game canvas'ı varsa başlatır.
 *
 * Bant sırası: CONFIG > Shapes > Rng > Collision > Difficulty > WallGen
 *            > Player > Particles > Renderer > Audio > Game
 */
(function () {
  'use strict';

  /* ============================================================
   * CONFIG — tüm ayarlanabilir sabitler tek yerde
   * ============================================================ */
  const CONFIG = {
    // Sahne
    W: 960,
    H: 540,
    CELL: 30,
    ROWS: 18,               // H / CELL
    GROUND_ROW: 17,         // en alt satır zemindir
    PLAYER_X: 170,          // oyuncunun sabit ekran X'i

    // Fizik
    GRAVITY: 2600,          // px/s^2
    JUMP_V: 950,            // px/s — zıplama başlangıç hızı
    // Tuş erken bırakılınca yükseliş bu orana kırpılır: kısa hop.
    // 0.6 => ~2 hücre, basılı tutunca ~5.8 hücre.
    JUMP_CUT: 0.6,
    // Türetilmiş: zıplama yüksekliği = JUMP_V^2 / (2*GRAVITY) ≈ 173px ≈ 5.8 hücre
    // Türetilmiş: havada kalma süresi = 2*JUMP_V/GRAVITY ≈ 0.73s
    REACH_SAFETY: 0.85,     // zıplama tepesine yakın delikler pratikte geçilemez

    // Hız ve zorluk
    SPEED_MIN: 260,         // px/s
    SPEED_MAX: 560,
    WARMUP: 15,             // sn — ısınma fazı
    RAMP: 60,               // sn — hızın tavana çıkma süresi
    FIRST_WALL_DELAY: 5,    // sn — ilk duvara kadar serbest koşu

    // Ritim
    BPM: 120,               // beat = 0.5s
    BEATS_EARLY: 4,         // duvarlar arası vuruş sayısı, zorlukla düşer
    BEATS_MID: 3,
    BEATS_LATE: 2,
    MID_AT: 10,             // sn
    LATE_AT: 30,

    // Geçilebilirlik payları (spec §3.4)
    REACTION: 0.32,         // sn — deliği görüp karar verme
    ROT_TIME: 0.10,         // sn — bir 90° rotasyon
    ROT_WORST: 2,           // en kötü durumda gereken rotasyon sayısı
    JUMP_MARGIN: 0.18,      // sn — zıplama zamanlaması payı
    MAX_TRIES: 24,          // bu kadar denemede geçerli duvar çıkmazsa güvenli duvar
    WALL_MIN_COLS: 2,       // duvar kalınlığı tabanı (hücre)

    // Delik payı (dikey, hücre)
    TOL_WARMUP: 2,
    TOL_NORMAL: 1,

    // Oyun hissi
    FORGIVE: 3,             // px — çarpışma kutusu küçültme payı
    COMBO_MAX: 8,
    WALL_BONUS: 10,
    DIST_PER_POINT: 12,     // bu kadar px = 1 puan
    ROT_TWEEN: 0.09,        // sn — görsel dönüş süresi
    DEATH_TIME: 0.55,       // sn — ölüm animasyonu
    MAX_DT: 0.05,           // sn — sekme arka plandayken dt patlamasın
    WALL_LOOKAHEAD: 5,      // her zaman hazır tutulan duvar sayısı
    STORAGE_KEY: 'tetradash.best',
    AUDIO_KEY: 'tetradash.audio',
  };

  // Sağ üstteki kalıcı düğmeler (iç koordinat)
  // Canvas küçültülerek gösterilebildiği için hedefler cömert tutulur.
  const BTN = {
    audio: { x: CONFIG.W - 52, y: 12, w: 40, h: 40 },
    pause: { x: CONFIG.W - 104, y: 12, w: 40, h: 40 },
  };
  function inBtn(b, x, y) {
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  const BEAT = 60 / CONFIG.BPM;
  const GROUND_Y = CONFIG.GROUND_ROW * CONFIG.CELL;
  const JUMP_H = (CONFIG.JUMP_V * CONFIG.JUMP_V) / (2 * CONFIG.GRAVITY);
  // Deliğin zeminden en fazla kaç hücre yukarıda olabileceği
  const MAX_RISE_ROWS = Math.floor((JUMP_H * CONFIG.REACH_SAFETY) / CONFIG.CELL);
  const TOP_ROW = 0;
  const BOTTOM_ROW = CONFIG.GROUND_ROW - 1; // oyuncunun zeminde durduğu alt hücre satırı

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  /* ============================================================
   * Shapes — 7 tetromino ve rotasyonları
   * ============================================================ */
  const Shapes = (function () {
    const NAMES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

    const COLORS = {
      I: '#22e0e8', O: '#f5d90a', T: '#b467f0',
      S: '#39e05a', Z: '#f0455c', J: '#3f7bf5', L: '#f59331',
    };

    const BASE = {
      I: [[0, 0], [1, 0], [2, 0], [3, 0]],
      O: [[0, 0], [1, 0], [0, 1], [1, 1]],
      T: [[0, 0], [1, 0], [2, 0], [1, 1]],
      S: [[1, 0], [2, 0], [0, 1], [1, 1]],
      Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
      J: [[0, 0], [0, 1], [1, 1], [2, 1]],
      L: [[2, 0], [0, 1], [1, 1], [2, 1]],
    };

    function normalize(cells) {
      const minX = Math.min.apply(null, cells.map(c => c[0]));
      const minY = Math.min.apply(null, cells.map(c => c[1]));
      return cells
        .map(c => [c[0] - minX, c[1] - minY])
        .sort((a, b) => (a[1] - b[1]) || (a[0] - b[0]));
    }

    // 90° saat yönü: (x, y) -> (-y, x), ardından normalize
    function rotateCW(cells) {
      return normalize(cells.map(c => [-c[1], c[0]]));
    }

    const TABLE = {};
    NAMES.forEach(function (name) {
      const rots = [normalize(BASE[name])];
      for (let i = 1; i < 4; i++) rots.push(rotateCW(rots[i - 1]));
      TABLE[name] = rots;
    });

    function cells(name, rot) {
      return TABLE[name][((rot % 4) + 4) % 4];
    }

    function width(cs) { return Math.max.apply(null, cs.map(c => c[0])) + 1; }
    function height(cs) { return Math.max.apply(null, cs.map(c => c[1])) + 1; }

    return { NAMES, COLORS, cells, width, height };
  })();

  /* ============================================================
   * Rng — seed'li rastgelelik ve 7-bag torbası
   * ============================================================ */
  const Rng = (function () {
    function create(seed) {
      let s = (seed >>> 0) || 0x9e3779b9;
      return {
        next: function () {
          s ^= s << 13; s >>>= 0;
          s ^= s >>> 17;
          s ^= s << 5; s >>>= 0;
          return s / 4294967296;
        },
        int: function (n) { return Math.floor(this.next() * n); },
        pick: function (arr) { return arr[this.int(arr.length)]; },
      };
    }

    // 7-bag: her torbada isimlerin tamamı bir kez, karıştırılmış sırayla.
    // Aynı parçanın uzun süre gelmemesini ve arka arkaya tekrarını önler.
    function bag(rng, names) {
      let queue = [];
      function refill() {
        const b = names.slice();
        for (let i = b.length - 1; i > 0; i--) {
          const j = rng.int(i + 1);
          const t = b[i]; b[i] = b[j]; b[j] = t;
        }
        queue = b;
      }
      return {
        next: function () {
          if (queue.length === 0) refill();
          return queue.shift();
        },
      };
    }

    return { create, bag };
  })();

  /* ============================================================
   * Collision — saf çakışma testi (DOM ve zamandan bağımsız)
   * ============================================================
   * Oyuncunun dikey konumu ızgaraya hizalı değildir (sürekli fizik), o yüzden
   * test hücre başına piksel dikdörtgeni üzerinden yapılır; hücre ızgarası
   * yalnızca duvarın hangi hücrelerinin dolu olduğunu belirler.
   */
  const Collision = {
    // Oyuncunun 4 hücresinin dünya piksel sol-üst köşeleri
    playerCells: function (player) {
      const cs = Shapes.cells(player.name, player.rot);
      const out = [];
      for (let i = 0; i < cs.length; i++) {
        out.push([
          CONFIG.PLAYER_X + cs[i][0] * CONFIG.CELL,
          player.y + cs[i][1] * CONFIG.CELL,
        ]);
      }
      return out;
    },

    hits: function (pcells, wall) {
      const C = CONFIG.CELL;
      const F = CONFIG.FORGIVE;
      for (let i = 0; i < pcells.length; i++) {
        const x0 = pcells[i][0] + F, x1 = pcells[i][0] + C - F;
        const y0 = pcells[i][1] + F, y1 = pcells[i][1] + C - F;
        if (x1 <= wall.x || x0 >= wall.x + wall.cols * C) continue;
        const c0 = Math.max(0, Math.floor((x0 - wall.x) / C));
        const c1 = Math.min(wall.cols - 1, Math.floor((x1 - 0.001 - wall.x) / C));
        const r0 = Math.max(0, Math.floor(y0 / C));
        const r1 = Math.min(BOTTOM_ROW, Math.floor((y1 - 0.001) / C));
        for (let c = c0; c <= c1; c++) {
          for (let r = r0; r <= r1; r++) {
            if (wall.solid.has(c + ',' + r)) return true;
          }
        }
      }
      return false;
    },
  };

  /* ============================================================
   * Difficulty — zamana bağlı zorluk eğrisi
   * ============================================================ */
  const Difficulty = {
    at: function (t) {
      const p = clamp((t - CONFIG.WARMUP) / CONFIG.RAMP, 0, 1);
      return {
        speed: CONFIG.SPEED_MIN + (CONFIG.SPEED_MAX - CONFIG.SPEED_MIN) * p,
        tolerance: t < CONFIG.WARMUP ? CONFIG.TOL_WARMUP : CONFIG.TOL_NORMAL,
        beatsPerWall: t < CONFIG.MID_AT ? CONFIG.BEATS_EARLY
          : t < CONFIG.LATE_AT ? CONFIG.BEATS_MID
            : CONFIG.BEATS_LATE,
        shapePool: t < CONFIG.WARMUP ? ['O', 'I'] : Shapes.NAMES,
      };
    },
  };

  /* ============================================================
   * WallGen — duvar üretimi ve geçilebilirlik garantisi
   * ============================================================
   * Duvarın kalınlığı, oyuncunun o duvardaki şeklinin genişliği kadardır ve
   * delik şeklin gerçek silueti olarak oyulur. Böylece rotasyon gerçekten
   * belirleyici olur: yatay I için 1 satırlık geniş yarık, dikey I için
   * 4 satırlık dar yarık.
   */
  const WallGen = (function () {
    // Bir duvarın geçilmesi için gereken süre
    function timeNeeded(needsJump) {
      return CONFIG.REACTION
        + CONFIG.ROT_TIME * CONFIG.ROT_WORST
        + (needsJump ? CONFIG.JUMP_MARGIN : 0);
    }

    // Geçilebilirlik doğrulaması (spec §3.4) — test edilebilir olsun diye ayrı
    function reachable(wall, speed) {
      if (wall.topRow < TOP_ROW) return false;
      if (wall.bottomRow > BOTTOM_ROW) return false;
      if (wall.bottomRow < BOTTOM_ROW - MAX_RISE_ROWS) return false;
      const available = wall.gap / speed;
      return available >= timeNeeded(wall.bottomRow < BOTTOM_ROW);
    }

    // Şekil siluetini dikeyde tolerance kadar genişleterek deliği oy
    function build(name, rot, bottomRow, tolerance, x, gap) {
      const cs = Shapes.cells(name, rot);
      const sw = Shapes.width(cs);
      const h = Shapes.height(cs);
      const rowOffset = bottomRow - (h - 1);
      // Tek hücre genişliğindeki duvarlar (dikey I gibi) görsel olarak neredeyse
      // görünmez ve fark edilmeden geçilir; son kolonun profili tekrarlanarak
      // duvara minimum kalınlık verilir.
      const w = Math.max(sw, CONFIG.WALL_MIN_COLS);

      const colMin = new Array(w).fill(Infinity);
      const colMax = new Array(w).fill(-Infinity);
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i][0], r = cs[i][1] + rowOffset;
        if (r < colMin[c]) colMin[c] = r;
        if (r > colMax[c]) colMax[c] = r;
      }
      for (let c = sw; c < w; c++) {
        colMin[c] = colMin[sw - 1];
        colMax[c] = colMax[sw - 1];
      }

      const solid = new Set();
      for (let c = 0; c < w; c++) {
        const lo = clamp(colMin[c] - tolerance, TOP_ROW, BOTTOM_ROW);
        const hi = clamp(colMax[c] + tolerance, TOP_ROW, BOTTOM_ROW);
        for (let r = TOP_ROW; r <= BOTTOM_ROW; r++) {
          if (r < lo || r > hi) solid.add(c + ',' + r);
        }
      }

      return {
        x: x, gap: gap, cols: w, rows: h,
        name: name, rot: rot,
        bottomRow: bottomRow,
        topRow: rowOffset,
        tolerance: tolerance,
        solid: solid,
        safe: false,
        passed: false,
      };
    }

    function create(rng) {
      return {
        // prevRightX: bir önceki duvarın sağ kenarı (dünya px)
        next: function (name, t, prevRightX) {
          const d = Difficulty.at(t);
          const gap = d.speed * BEAT * d.beatsPerWall;
          const x = prevRightX + gap;

          for (let attempt = 0; attempt < CONFIG.MAX_TRIES; attempt++) {
            const rot = rng.int(4);
            const cs = Shapes.cells(name, rot);
            const h = Shapes.height(cs);
            const lowest = Math.max(BOTTOM_ROW - MAX_RISE_ROWS, h - 1);
            const bottomRow = lowest + rng.int(BOTTOM_ROW - lowest + 1);
            const wall = build(name, rot, bottomRow, d.tolerance, x, gap);
            if (reachable(wall, d.speed)) return wall;
          }

          // Güvenli varsayılan: zemin hizasında delik, geniş pay.
          // Üretim hiçbir koşulda oyunu kilitlemez.
          const safe = build(name, 0, BOTTOM_ROW, CONFIG.TOL_WARMUP, x, gap);
          safe.safe = true;
          return safe;
        },
      };
    }

    return { create, reachable, build, timeNeeded };
  })();

  /* ============================================================
   * Player — fizik ve rotasyon
   * ============================================================ */
  const Player = {
    create: function (name) {
      const p = {
        name: name || 'O', rot: 0, y: 0, vy: 0, onGround: true,
        tweenFrom: 0, tweenT: 0, trail: [],
      };
      Player.setShape(p, p.name, true);
      return p;
    },

    height: function (p) {
      return Shapes.height(Shapes.cells(p.name, p.rot)) * CONFIG.CELL;
    },

    // Şekil veya rotasyon değişiminde alt kenar korunur, böylece parça
    // altından kayıp gitmez.
    setShape: function (p, name, snapToGround) {
      const bottom = snapToGround ? GROUND_Y : p.y + Player.height(p);
      p.name = name;
      p.y = bottom - Player.height(p);
      if (snapToGround) { p.vy = 0; p.onGround = true; }
    },

    rotate: function (p, dir) {
      const bottom = p.y + Player.height(p);
      p.tweenFrom = -dir;
      p.tweenT = CONFIG.ROT_TWEEN;
      p.rot = ((p.rot + dir) % 4 + 4) % 4;
      p.y = bottom - Player.height(p);
      if (p.onGround) p.y = GROUND_Y - Player.height(p);
    },

    jump: function (p) {
      if (!p.onGround) return false;
      p.vy = -CONFIG.JUMP_V;
      p.onGround = false;
      return true;
    },

    // Tuş bırakıldığında yükseliş kesilir — basma süresi zıplama yüksekliğini
    // belirler. Zaten alçalıyorsa veya zaten yavaşsa dokunulmaz.
    releaseJump: function (p) {
      const cut = -CONFIG.JUMP_V * CONFIG.JUMP_CUT;
      if (!p.onGround && p.vy < cut) p.vy = cut;
    },

    step: function (p, dt, jumpHeld) {
      p.vy += CONFIG.GRAVITY * dt;
      p.y += p.vy * dt;
      const h = Player.height(p);
      if (p.y + h >= GROUND_Y) {
        p.y = GROUND_Y - h;
        p.vy = 0;
        p.onGround = true;
        // Geometry Dash davranışı: tuş basılı tutulduğu sürece parça yere
        // değer değmez tekrar zıplar.
        if (jumpHeld) Player.jump(p);
      }
      if (p.tweenT > 0) p.tweenT = Math.max(0, p.tweenT - dt);
    },
  };

  /* ============================================================
   * Particles
   * ============================================================ */
  function makeParticles() {
    const list = [];
    return {
      list: list,
      burst: function (x, y, color, n, spread) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const s = spread * (0.3 + Math.random() * 0.7);
          list.push({
            x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60,
            life: 0.5 + Math.random() * 0.5, age: 0,
            size: 3 + Math.random() * 5, color: color,
          });
        }
      },
      cube: function (x, y, color, vx, vy) {
        list.push({
          x: x, y: y, vx: vx, vy: vy, life: 1.1, age: 0,
          size: CONFIG.CELL, color: color, spin: (Math.random() - 0.5) * 12, rot: 0,
        });
      },
      step: function (dt) {
        for (let i = list.length - 1; i >= 0; i--) {
          const p = list[i];
          p.age += dt;
          if (p.age >= p.life) { list.splice(i, 1); continue; }
          p.vy += 1400 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.spin !== undefined) p.rot += p.spin * dt;
        }
      },
      clear: function () { list.length = 0; },
    };
  }

  /* ============================================================
   * Renderer — oyun durumunu okur, değiştirmez
   * ============================================================ */
  function makeRenderer(ctx) {
    const C = CONFIG.CELL;

    function block(x, y, size, color, glow, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
      ctx.fillStyle = color;
      ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = (alpha === undefined ? 1 : alpha) * 0.55;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(x + 1, y + 1, size - 2, 3);
      ctx.restore();
    }

    function background(scroll) {
      const g = ctx.createLinearGradient(0, 0, 0, CONFIG.H);
      g.addColorStop(0, '#0a0620');
      g.addColorStop(0.6, '#120a2e');
      g.addColorStop(1, '#1b0f38');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);

      // Paralaks ızgara — iki katman, farklı hızlarda
      const layers = [
        { step: 120, speed: 0.25, alpha: 0.06 },
        { step: 60, speed: 0.5, alpha: 0.09 },
      ];
      ctx.lineWidth = 1;
      for (let i = 0; i < layers.length; i++) {
        const L = layers[i];
        ctx.strokeStyle = 'rgba(140,110,255,' + L.alpha + ')';
        ctx.beginPath();
        const off = (scroll * L.speed) % L.step;
        for (let x = -off; x < CONFIG.W; x += L.step) {
          ctx.moveTo(x, 0); ctx.lineTo(x, GROUND_Y);
        }
        for (let y = 0; y < GROUND_Y; y += L.step) {
          ctx.moveTo(0, y); ctx.lineTo(CONFIG.W, y);
        }
        ctx.stroke();
      }
    }

    function ground(scroll) {
      ctx.fillStyle = '#160b30';
      ctx.fillRect(0, GROUND_Y, CONFIG.W, CONFIG.H - GROUND_Y);
      ctx.save();
      ctx.shadowColor = '#7a4dff';
      ctx.shadowBlur = 18;
      ctx.strokeStyle = '#9b6bff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y + 1);
      ctx.lineTo(CONFIG.W, GROUND_Y + 1);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(180,140,255,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const off = scroll % C;
      for (let x = -off; x < CONFIG.W; x += C) {
        ctx.moveTo(x, GROUND_Y); ctx.lineTo(x - 14, CONFIG.H);
      }
      ctx.stroke();
    }

    function wall(w) {
      const color = w.safe ? '#4d5bff' : '#6b3df5';
      const edge = Shapes.COLORS[w.name];
      for (let c = 0; c < w.cols; c++) {
        for (let r = TOP_ROW; r <= BOTTOM_ROW; r++) {
          if (!w.solid.has(c + ',' + r)) continue;
          const x = w.x + c * C, y = r * C;
          if (x + C < 0 || x > CONFIG.W) continue;
          // Deliğe komşu hücreler parçanın rengiyle vurgulanır — oyuncu
          // hangi şekle uyduğunu bir bakışta görsün.
          const nearHole = !w.solid.has(c + ',' + (r + 1)) || !w.solid.has(c + ',' + (r - 1));
          block(x, y, C, nearHole ? edge : color, nearHole ? 14 : 0, nearHole ? 1 : 0.92);
        }
      }
    }

    function player(p, alpha) {
      const cs = Shapes.cells(p.name, p.rot);
      const color = Shapes.COLORS[p.name];
      // İz
      for (let i = 0; i < p.trail.length; i++) {
        const t = p.trail[i];
        const a = (i / p.trail.length) * 0.22;
        for (let j = 0; j < cs.length; j++) {
          block(t.x + cs[j][0] * C, t.y + cs[j][1] * C, C, color, 0, a);
        }
      }
      // Dönüş tween'i: görsel olarak son 90°'yi tamamlar
      const k = p.tweenT > 0 ? (p.tweenT / CONFIG.ROT_TWEEN) : 0;
      const w = Shapes.width(cs) * C, h = Shapes.height(cs) * C;
      ctx.save();
      ctx.translate(CONFIG.PLAYER_X + w / 2, p.y + h / 2);
      ctx.rotate(k * p.tweenFrom * Math.PI / 2);
      ctx.translate(-w / 2, -h / 2);
      for (let j = 0; j < cs.length; j++) {
        block(cs[j][0] * C, cs[j][1] * C, C, color, 20, alpha === undefined ? 1 : alpha);
      }
      ctx.restore();
    }

    function particles(ps) {
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        const a = 1 - p.age / p.life;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = p.color;
        if (p.rot !== undefined) {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        } else {
          ctx.fillRect(p.x, p.y, p.size, p.size);
        }
        ctx.restore();
      }
    }

    function miniShape(name, x, y, cell, alpha) {
      const cs = Shapes.cells(name, 0);
      const w = Shapes.width(cs) * cell, h = Shapes.height(cs) * cell;
      const ox = x - w / 2, oy = y - h / 2;
      for (let i = 0; i < cs.length; i++) {
        block(ox + cs[i][0] * cell, oy + cs[i][1] * cell, cell, Shapes.COLORS[name], 8, alpha);
      }
    }

    function text(str, x, y, size, color, align, glow) {
      ctx.save();
      ctx.font = '700 ' + size + 'px Consolas, Menlo, monospace';
      ctx.textAlign = align || 'left';
      ctx.textBaseline = 'top';
      if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
      ctx.fillStyle = color;
      ctx.fillText(str, x, y);
      ctx.restore();
    }

    function hud(state) {
      text('SKOR', 18, 14, 13, 'rgba(190,170,255,0.7)');
      text(String(Math.floor(state.score)), 18, 30, 30, '#ffffff', 'left', 12);
      text('EN İYİ ' + state.best, 18, 66, 13, 'rgba(190,170,255,0.55)');

      if (state.combo > 1) {
        const pulse = 1 + 0.12 * Math.sin(state.time * 14);
        ctx.save();
        ctx.translate(18, 92);
        ctx.scale(pulse, pulse);
        text('x' + state.combo, 0, 0, 22, '#ffd23f', 'left', 14);
        ctx.restore();
      }

      // Sıradaki 3 parça — önizleme planlamayı mümkün kılar.
      // Düğmeler sağ üst köşeyi tuttuğu için bir sıra aşağıda durur.
      text('SIRADAKİ', CONFIG.W - 18, 56, 13, 'rgba(190,170,255,0.7)', 'right');
      const upcoming = state.upcoming.slice(0, 3);
      for (let i = 0; i < upcoming.length; i++) {
        miniShape(upcoming[i], CONFIG.W - 42 - i * 62, 96, 11, i === 0 ? 1 : 0.45 - i * 0.1);
      }
    }

    // Kalıcı düğmeler: her durumda, her karede görünür
    function buttons(audioOn, paused) {
      function shell(b, active) {
        ctx.save();
        ctx.fillStyle = active ? 'rgba(40,24,90,0.9)' : 'rgba(16,10,40,0.8)';
        ctx.strokeStyle = active ? 'rgba(190,160,255,0.85)' : 'rgba(150,120,255,0.4)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(b.x, b.y, b.w, b.h, 7);
        else ctx.rect(b.x, b.y, b.w, b.h);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }

      // Ses düğmesi — hoparlör, kapalıyken üstü çizili
      const a = BTN.audio;
      shell(a, audioOn);
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle = audioOn ? '#22e0e8' : 'rgba(190,170,255,0.5)';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      const cx = a.x + a.w / 2 - 3, cy = a.y + a.h / 2;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 3); ctx.lineTo(cx - 3, cy - 3); ctx.lineTo(cx + 2, cy - 8);
      ctx.lineTo(cx + 2, cy + 8); ctx.lineTo(cx - 3, cy + 3); ctx.lineTo(cx - 7, cy + 3);
      ctx.closePath(); ctx.fill();
      if (audioOn) {
        ctx.beginPath();
        ctx.arc(cx + 4, cy, 5, -0.9, 0.9);
        ctx.moveTo(cx + 11, cy - 5);
        ctx.arc(cx + 4, cy, 9, -0.75, 0.75);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(cx + 6, cy - 6); ctx.lineTo(cx + 14, cy + 6);
        ctx.moveTo(cx + 14, cy - 6); ctx.lineTo(cx + 6, cy + 6);
        ctx.stroke();
      }
      ctx.restore();

      // Duraklat düğmesi — duraklatılmışken oynat üçgeni
      const p = BTN.pause;
      shell(p, paused);
      ctx.save();
      ctx.fillStyle = paused ? '#ffd23f' : 'rgba(190,170,255,0.75)';
      const px = p.x + p.w / 2, py = p.y + p.h / 2;
      if (paused) {
        ctx.beginPath();
        ctx.moveTo(px - 5, py - 7); ctx.lineTo(px + 8, py); ctx.lineTo(px - 5, py + 7);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.fillRect(px - 6, py - 7, 4, 14);
        ctx.fillRect(px + 2, py - 7, 4, 14);
      }
      ctx.restore();
    }

    function hint(str, alpha) {
      text(str, CONFIG.W / 2, 150, 22, 'rgba(255,255,255,' + alpha + ')', 'center', 10);
    }

    function overlay(title, lines, accent) {
      ctx.fillStyle = 'rgba(5,3,18,0.72)';
      ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);
      text(title, CONFIG.W / 2, 150, 64, accent, 'center', 26);
      for (let i = 0; i < lines.length; i++) {
        text(lines[i], CONFIG.W / 2, 250 + i * 34, 20,
          i === 0 ? '#ffffff' : 'rgba(200,185,255,0.75)', 'center', i === 0 ? 8 : 0);
      }
    }

    return { background, ground, wall, player, particles, hud, hint, overlay, text, buttons };
  }

  /* ============================================================
   * Audio — WebAudio ile sentezlenmiş chiptune, harici dosya yok
   * ============================================================ */
  const Audio = (function () {
    // Müzik varsayılan olarak KAPALIDIR; tercih saklanır.
    let on = false;
    try { on = localStorage.getItem(CONFIG.AUDIO_KEY) === '1'; } catch (e) { on = false; }
    let ctx = null, master = null, timer = null;
    let beatIndex = 0, nextTime = 0;
    const SCALE = [0, 3, 5, 7, 10, 12, 15, 12, 10, 7, 5, 3]; // minör pentatonik arpej
    const ROOT = 110; // A2

    function note(freq, time, dur, type, gain) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, time);
      g.gain.setValueAtTime(0, time);
      g.gain.linearRampToValueAtTime(gain, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(g); g.connect(master);
      osc.start(time); osc.stop(time + dur + 0.02);
    }

    function kick(time) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, time);
      osc.frequency.exponentialRampToValueAtTime(45, time + 0.12);
      g.gain.setValueAtTime(0.55, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
      osc.connect(g); g.connect(master);
      osc.start(time); osc.stop(time + 0.2);
    }

    function hat(time) {
      const len = Math.floor(ctx.sampleRate * 0.03);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 7000;
      g.gain.value = 0.16;
      src.buffer = buf;
      src.connect(hp); hp.connect(g); g.connect(master);
      src.start(time);
    }

    function schedule() {
      if (!ctx) return;
      while (nextTime < ctx.currentTime + 0.25) {
        const t = nextTime;
        if (beatIndex % 2 === 0) kick(t);
        hat(t + BEAT / 2);
        const semis = SCALE[beatIndex % SCALE.length];
        note(ROOT * Math.pow(2, semis / 12), t, BEAT * 0.9, 'square', 0.075);
        note(ROOT * 2 * Math.pow(2, SCALE[(beatIndex * 3) % SCALE.length] / 12),
          t + BEAT / 2, BEAT * 0.4, 'triangle', 0.05);
        beatIndex++;
        nextTime += BEAT;
      }
    }

    return {
      // Tarayıcılar kullanıcı etkileşimi olmadan ses başlatmaz; ilk girdide çağrılır.
      init: function () {
        if (!on) return;                       // kapalıyken context hiç kurulmaz
        if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = on ? 0.5 : 0;
          master.connect(ctx.destination);
          nextTime = ctx.currentTime + 0.1;
          timer = setInterval(schedule, 60);
        } catch (e) {
          // Ses kurulamazsa oyun sessizce sessiz devam eder.
          ctx = null;
        }
      },
      toggle: function () {
        on = !on;
        try { localStorage.setItem(CONFIG.AUDIO_KEY, on ? '1' : '0'); } catch (e) { /* yok say */ }
        if (on) this.init();
        if (master) master.gain.value = on ? 0.5 : 0;
        return on;
      },
      isOn: function () { return on; },
      // Duvar üretimi bu vuruş süresine hizalanır (spec §4)
      beat: BEAT,
    };
  })();

  /* ============================================================
   * Game — durum makinesi ve ana döngü
   * ============================================================ */
  function boot(canvas) {
    const ctx = canvas.getContext('2d');
    const R = makeRenderer(ctx);
    const particles = makeParticles();

    const MENU = 'MENU', PLAYING = 'PLAYING', DEAD = 'DEAD';

    function loadBest() {
      try { return parseInt(localStorage.getItem(CONFIG.STORAGE_KEY), 10) || 0; }
      catch (e) { return 0; }   // file:// altında localStorage engellenebilir
    }
    function saveBest(v) {
      try { localStorage.setItem(CONFIG.STORAGE_KEY, String(v)); }
      catch (e) { /* kayıt atlanır, oyun etkilenmez */ }
    }

    const state = {
      mode: MENU, time: 0, scroll: 0, score: 0, best: loadBest(),
      combo: 0, walls: [], upcoming: [], shake: 0, flash: 0, deathT: 0,
      rng: null, warmBag: null, fullBag: null, gen: null, player: null,
      lastRightX: 0, paused: false, userPaused: false, jumpHeld: false,
    };

    function nextName() {
      const d = Difficulty.at(state.time);
      return (d.shapePool.length === 2 ? state.warmBag : state.fullBag).next();
    }

    function pushWall() {
      const name = nextName();
      const w = state.gen.next(name, state.time, state.lastRightX);
      state.lastRightX = w.x + w.cols * CONFIG.CELL;
      state.walls.push(w);
    }

    function refillWalls() {
      while (state.walls.length < CONFIG.WALL_LOOKAHEAD) pushWall();
      state.upcoming = state.walls.map(w => w.name);
    }

    function reset() {
      const seed = (Math.random() * 0xffffffff) >>> 0;
      state.rng = Rng.create(seed);
      state.warmBag = Rng.bag(state.rng, ['O', 'I']);
      state.fullBag = Rng.bag(state.rng, Shapes.NAMES);
      state.gen = WallGen.create(state.rng);
      state.time = 0; state.scroll = 0; state.score = 0; state.combo = 0;
      state.shake = 0; state.flash = 0; state.deathT = 0;
      state.walls = [];
      state.userPaused = false;
      particles.clear();
      // İlk duvara kadar serbest koşu: oyuncu zıplamayı denesin
      state.lastRightX = CONFIG.PLAYER_X + CONFIG.SPEED_MIN * CONFIG.FIRST_WALL_DELAY;
      refillWalls();
      state.player = Player.create(state.walls[0].name);
      state.mode = PLAYING;
    }

    function die() {
      if (state.mode !== PLAYING) return;
      state.mode = DEAD;
      state.deathT = 0;
      state.shake = 16;
      state.flash = 1;
      state.combo = 0;
      const p = state.player;
      const cs = Shapes.cells(p.name, p.rot);
      const color = Shapes.COLORS[p.name];
      for (let i = 0; i < cs.length; i++) {
        particles.cube(
          CONFIG.PLAYER_X + cs[i][0] * CONFIG.CELL + CONFIG.CELL / 2,
          p.y + cs[i][1] * CONFIG.CELL + CONFIG.CELL / 2,
          color, (Math.random() - 0.3) * 420, -260 - Math.random() * 260
        );
      }
      particles.burst(CONFIG.PLAYER_X + 30, p.y + 30, color, 26, 340);
      const s = Math.floor(state.score);
      if (s > state.best) { state.best = s; saveBest(s); }
    }

    function update(dt) {
      if (state.userPaused) return;
      if (state.mode === DEAD) {
        state.deathT += dt;
        particles.step(dt);
        state.shake *= 0.88;
        state.flash = Math.max(0, state.flash - dt * 2.2);
        return;
      }
      if (state.mode !== PLAYING) return;

      state.time += dt;
      const d = Difficulty.at(state.time);
      const dx = d.speed * dt;
      state.scroll += dx;
      state.score += dx / CONFIG.DIST_PER_POINT;

      const p = state.player;
      Player.step(p, dt, state.jumpHeld);

      // Hareket izi
      p.trail.unshift({ x: CONFIG.PLAYER_X, y: p.y });
      if (p.trail.length > 6) p.trail.pop();

      for (let i = 0; i < state.walls.length; i++) state.walls[i].x -= dx;
      state.lastRightX -= dx;

      // Çarpışma — yalnızca oyuncunun yakınındaki duvarlar
      const pc = Collision.playerCells(p);
      for (let i = 0; i < state.walls.length; i++) {
        const w = state.walls[i];
        if (w.x > CONFIG.PLAYER_X + 200 || w.x + w.cols * CONFIG.CELL < 0) continue;
        if (Collision.hits(pc, w)) { die(); return; }
      }

      // Geçilen duvarlar: skor, combo ve sıradaki şekle dönüşüm
      while (state.walls.length && state.walls[0].x + state.walls[0].cols * CONFIG.CELL < CONFIG.PLAYER_X) {
        const done = state.walls.shift();
        if (!done.passed) {
          done.passed = true;
          state.combo = Math.min(CONFIG.COMBO_MAX, state.combo + 1);
          state.score += CONFIG.WALL_BONUS * state.combo;
          particles.burst(CONFIG.PLAYER_X + 20, p.y + 30, Shapes.COLORS[done.name], 10, 180);
        }
        refillWalls();
        // Oyuncu bir sonraki duvarın şekline dönüşür. Rotasyon rastgele başlar,
        // böylece her duvar gerçekten döndürme kararı gerektirir.
        Player.setShape(p, state.walls[0].name, false);
        p.rot = state.rng.int(4);
        // Yeni şeklin yüksekliği farklı: zemindeyse yeniden otur, havadaysa
        // ekranın dışına taşmasın.
        p.y = p.onGround
          ? GROUND_Y - Player.height(p)
          : clamp(p.y, 0, GROUND_Y - Player.height(p));
      }

      refillWalls();
      particles.step(dt);
      state.shake *= 0.9;
      state.flash = Math.max(0, state.flash - dt * 2.2);
    }

    function draw() {
      ctx.save();
      if (state.shake > 0.4) {
        ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
      }

      R.background(state.scroll);
      for (let i = 0; i < state.walls.length; i++) R.wall(state.walls[i]);
      R.ground(state.scroll);

      if (state.mode === PLAYING) R.player(state.player);
      R.particles(particles.list);
      ctx.restore();

      if (state.flash > 0) {
        ctx.fillStyle = 'rgba(255,60,90,' + (state.flash * 0.35) + ')';
        ctx.fillRect(0, 0, CONFIG.W, CONFIG.H);
      }

      if (state.mode === PLAYING || state.mode === DEAD) {
        R.hud(state);
        // Isınma fazı ipuçları — sönümlenerek geçer
        if (state.mode === PLAYING) {
          if (state.time < 3.2) R.hint('SPACE = ZIPLA · BASILI TUT = YÜKSEK', clamp(3.2 - state.time, 0, 1) * 0.85);
          else if (state.time < 7.5) R.hint('← → = DÖNDÜR', clamp(7.5 - state.time, 0, 1) * 0.85);
        }
      }

      if (state.mode === MENU) {
        R.overlay('TETRA DASH', [
          'SPACE ile başla',
          'SPACE = zıpla — basılı tut, daha yükseğe çık',
          '← → = döndür,  şeklini deliğe uydur',
          'R = baştan   P = duraklat   M = ses',
          'En iyi: ' + state.best,
        ], '#22e0e8');
      } else if (state.mode === DEAD && state.deathT > CONFIG.DEATH_TIME) {
        R.overlay(String(Math.floor(state.score)), [
          'SPACE ile tekrar dene',
          'En iyi: ' + state.best,
        ], '#f0455c');
      }

      if (state.userPaused && state.mode !== MENU) {
        R.overlay('DURAKLATILDI', [
          'Devam etmek için tıkla veya SPACE',
          'P = duraklat / devam',
        ], '#ffd23f');
      }

      // Düğmeler her zaman en üstte, her durumda görünür
      R.buttons(Audio.isOn(), state.userPaused);
    }

    /* --- Girdi --- */
    const held = {};

    function togglePause() {
      if (state.mode === MENU) return;
      state.userPaused = !state.userPaused;
      if (state.userPaused) state.jumpHeld = false;
    }

    function press(code) {
      Audio.init();
      if (code === 'KeyM') { Audio.toggle(); return; }
      if (code === 'KeyP') { togglePause(); return; }
      if (code === 'KeyR') { reset(); return; }
      if (state.userPaused) { state.userPaused = false; return; }
      if (state.mode === MENU) { if (code === 'Space') reset(); return; }
      if (state.mode === DEAD) {
        if (code === 'Space' && state.deathT > CONFIG.DEATH_TIME) reset();
        return;
      }
      if (code === 'Space') { state.jumpHeld = true; Player.jump(state.player); }
      else if (code === 'ArrowLeft') Player.rotate(state.player, -1);
      else if (code === 'ArrowRight') Player.rotate(state.player, 1);
    }

    function release(code) {
      if (code !== 'Space') return;
      state.jumpHeld = false;
      // Erken bırakma zıplamayı keser: kısa hop
      if (state.mode === PLAYING && state.player) Player.releaseJump(state.player);
    }

    const KEYS = ['Space', 'ArrowLeft', 'ArrowRight', 'KeyR', 'KeyM', 'KeyP'];
    window.addEventListener('keydown', function (e) {
      if (KEYS.indexOf(e.code) === -1) return;
      e.preventDefault();
      if (held[e.code]) return;     // otomatik tuş tekrarını yut
      held[e.code] = true;
      press(e.code);
    });
    window.addEventListener('keyup', function (e) {
      if (KEYS.indexOf(e.code) === -1) return;
      held[e.code] = false;
      release(e.code);
    });

    // Fare/dokunma: canvas ölçekli olduğu için iç koordinata çevrilir
    function toLocal(e) {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / r.width * CONFIG.W,
        y: (e.clientY - r.top) / r.height * CONFIG.H,
      };
    }
    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      const pt = toLocal(e);
      // Düğmeler zıplamayı yutar
      if (inBtn(BTN.audio, pt.x, pt.y)) { Audio.toggle(); return; }
      if (inBtn(BTN.pause, pt.x, pt.y)) { togglePause(); return; }
      press('Space');
    });
    window.addEventListener('pointerup', function () { release('Space'); });
    window.addEventListener('blur', function () { release('Space'); });

    // Sekme arka plana alınınca duraklat — dt patlamasını önler
    document.addEventListener('visibilitychange', function () {
      state.paused = document.hidden;
      last = 0;
    });

    /* --- devicePixelRatio ölçekleme --- */
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(canvas.width / CONFIG.W, 0, 0, canvas.height / CONFIG.H, 0, 0);
    }
    window.addEventListener('resize', resize);

    /* --- Sabit adımlı döngü --- */
    const STEP = 1 / 120;
    let acc = 0, last = 0;

    function frame(now) {
      requestAnimationFrame(frame);
      if (!last) { last = now; return; }
      let dt = (now - last) / 1000;
      last = now;
      if (state.paused) return;
      if (dt > CONFIG.MAX_DT) dt = CONFIG.MAX_DT;   // dt kırpma
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard++ < 240) { update(STEP); acc -= STEP; }
      draw();
    }

    resize();
    requestAnimationFrame(frame);
  }

  /* ============================================================
   * Dışa açma + koşullu bootstrap
   * ============================================================ */
  window.TETRA = {
    CONFIG, BEAT, GROUND_Y, JUMP_H, MAX_RISE_ROWS, TOP_ROW, BOTTOM_ROW,
    Shapes, Rng, Collision, Difficulty, WallGen, Player,
    BTN, inBtn, makeRenderer,
  };

  // test.html'de canvas yoktur; oyun döngüsü orada çalışmaz.
  const canvas = document.getElementById('game');
  if (canvas) boot(canvas);
})();
