/* 坦克大战 —— 原创像素风「守基地」坦克射击：单人 / 双人同机 / 双人对战，5 张原创关卡
 * 致敬经典坦克守基地玩法；美术、关卡、名字均为原创，全部用 canvas 代码绘制，无任何外部资源。
 */
(function () {
  'use strict';

  /* ================= 基础常量 ================= */
  var G = 13;                       // 13×13 网格
  var N = G * G;
  var E = 0, BRICK = 1, STEEL = 2, WATER = 3, GRASS = 4, BASE = 5, CRACK = 6;

  var DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];       // 0上 1右 2下 3左
  var MAX_FIELD = 4;                // 同屏敌人上限
  var MAX_LIVES = 3;                // 每人 3 条命
  var PLAYER_SPEED = 2.5;           // 格/秒
  var PLAYER_COOL = 0.30;           // 玩家开火冷却
  var PLAYER_MAX_BULLETS = 2;       // 玩家同屏子弹上限
  var BULLET_SPEED = 8.4;           // 格/秒
  var INVULN = 2.2;                 // 复活无敌时间

  // 每关：敌人数 / 敌人速度（格每秒）/ 开火冷却基准
  var ENEMY_TOTAL = [8, 9, 10, 11, 12];
  var ENEMY_SPEED = [1.25, 1.38, 1.5, 1.62, 1.72];
  var ENEMY_COOL = [1.45, 1.3, 1.15, 1.05, 0.95];

  var ENEMY_SPAWNS = [[0, 0], [6, 0], [12, 0]];   // 顶部三个出生点
  var PLAYER_SPAWNS = [[4, 12], [8, 12]];         // 基地左右
  var BASE_CELL = [6, 12];                        // 基地（旗帜）
  var BASE_WALL = [[5, 11], [6, 11], [7, 11], [5, 12], [7, 12]];   // 基地护墙

  /* 5 张原创关卡：. 空地  # 砖墙（2 段耐久） @ 钢墙（不可破） ~ 水（挡车不挡弹） * 草（可穿越遮挡）
   * 基地与护墙由代码统一铺设，出生点自动留空。 */
  var LEVELS = [
    /* 第 1 关 · 前哨 */
    [
      '.............',
      '.####.#.####.',
      '.####.#.####.',
      '......#......',
      '.##.#####.##.',
      '.##.......##.',
      '.##.#####.##.',
      '......#......',
      '.####.#.####.',
      '.####.#.####.',
      '.............',
      '.............',
      '.............'
    ],
    /* 第 2 关 · 水渠 */
    [
      '.............',
      '.##.#####.##.',
      '.##.......##.',
      '....#####....',
      '.##..~~~..##.',
      '.##..~~~..##.',
      '.....~~~.....',
      '.##..~~~..##.',
      '.##..~~~..##.',
      '....#####....',
      '.##.......##.',
      '.............',
      '.............'
    ],
    /* 第 3 关 · 钢垒 */
    [
      '.............',
      '..@..###..@..',
      '..@..###..@..',
      '..@.......@..',
      '..@.##.##.@..',
      '....#...#....',
      '.##.#.@.#.##.',
      '....#...#....',
      '..@.##.##.@..',
      '..@.......@..',
      '..@..###..@..',
      '.............',
      '.............'
    ],
    /* 第 4 关 · 沼泽 */
    [
      '.............',
      '.~~~.#.#.~~~.',
      '.~~~.#.#.~~~.',
      '......#......',
      '.###..#..###.',
      '.###.*.*.###.',
      '......#......',
      '.~~~.#.#.~~~.',
      '.~~~.#.#.~~~.',
      '.............',
      '..##.###.##..',
      '.............',
      '.............'
    ],
    /* 第 5 关 · 要塞 */
    [
      '.............',
      '.@@.#...#.@@.',
      '...@#.#.#@...',
      '.#..@.#.@..#.',
      '.#.###.###.#.',
      '...#.....#...',
      '.@#.#.@.#.#@.',
      '...#.....#...',
      '.#.###.###.#.',
      '.#..@.#.@..#.',
      '...@#.#.#@...',
      '.............',
      '.............'
    ]
  ];

  var PALS = {
    p1: { body: '#34d399', dark: '#065f46', light: '#a7f3d0' },
    p2: { body: '#fb923c', dark: '#7c2d12', light: '#fed7aa' },
    e1: { body: '#f87171', dark: '#7f1d1d', light: '#fca5a5' },
    e2: { body: '#aab7c7', dark: '#334155', light: '#dde5ee' },
    e3: { body: '#a78bfa', dark: '#4c1d95', light: '#ddd6fe' },
    e4: { body: '#fbbf24', dark: '#78350f', light: '#fde68a' }
  };
  var ENEMY_PALS = ['e1', 'e2', 'e3', 'e4'];

  /* ================= 样式 ================= */
  var CSS = [
    '.ghT-wrap{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;',
    'padding:2px 12px calc(10px + env(safe-area-inset-bottom,0px));gap:7px;}',
    '.ghT-hud{flex:0 0 auto;display:flex;align-items:center;gap:2px;}',
    '.ghT-stat{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;line-height:1.15;}',
    '.ghT-stat i{font-style:normal;font-size:10px;color:#8b98a5;letter-spacing:.5px;white-space:nowrap;}',
    '.ghT-stat b{font-size:17px;font-weight:800;color:#e6edf3;font-variant-numeric:tabular-nums;',
    'white-space:nowrap;letter-spacing:0;}',
    '.ghT-stat.tP1 b{color:#34d399;}',
    '.ghT-stat.tP2 b{color:#fb923c;}',
    '.ghT-stat.tLife b{letter-spacing:1px;font-size:15px;}',
    '.ghT-modes{flex:0 0 auto;display:flex;align-items:center;gap:6px;}',
    '.ghT-mbtn{flex:1 1 0;height:44px;border-radius:12px;border:1px solid #263244;background:#141b24;',
    'color:#8b98a5;font-size:13px;font-weight:700;padding:0;cursor:pointer;touch-action:manipulation;',
    '-webkit-user-select:none;user-select:none;}',
    '.ghT-mbtn.on{background:#3b82f6;border-color:#3b82f6;color:#fff;}',
    '.ghT-mbtn:active{transform:translateY(1px);}',
    '.ghT-ic{flex:0 0 auto;width:44px;height:44px;border-radius:12px;border:1px solid #263244;',
    'background:#1b2330;color:#e6edf3;font-size:18px;line-height:1;padding:0;display:flex;',
    'align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;}',
    '.ghT-ic:active{background:#2b3a50;border-color:#3b82f6;}',
    '.ghT-board{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;}',
    '.ghT-board canvas{display:block;border-radius:14px;background:#0b0f15;border:1px solid #1e293b;',
    'touch-action:none;}',
    '.ghT-ctrl{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:10px;}',
    '.ghT-pad{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);gap:5px;',
    'width:calc(50% - 5px);max-width:212px;grid-template-areas:". up ." "left fire right" ". down .";}',
    '.ghT-pad button{height:54px;border-radius:14px;border:1px solid #263244;',
    'background:linear-gradient(180deg,#222c3c,#1b2330);color:#e6edf3;font-size:20px;line-height:1;',
    'padding:0;display:flex;align-items:center;justify-content:center;touch-action:none;cursor:pointer;',
    '-webkit-user-select:none;user-select:none;}',
    '.ghT-pad button:active{background:#2b3a50;border-color:#3b82f6;transform:translateY(1px);}',
    '.ghT-pad .up{grid-area:up;}',
    '.ghT-pad .left{grid-area:left;}',
    '.ghT-pad .right{grid-area:right;}',
    '.ghT-pad .down{grid-area:down;}',
    '.ghT-pad .fire{grid-area:fire;background:linear-gradient(180deg,#b91c1c,#7f1d1d);border-color:#ef4444;',
    'color:#fff;font-size:13px;font-weight:800;letter-spacing:1px;}',
    '.ghT-pad .fire:active{background:#dc2626;}',
    '.ghT-pad.p1 .up,.ghT-pad.p1 .left,.ghT-pad.p1 .right,.ghT-pad.p1 .down{color:#6ee7b7;}',
    '.ghT-pad.p2 .up,.ghT-pad.p2 .left,.ghT-pad.p2 .right,.ghT-pad.p2 .down{color:#fdba74;}',
    /* 单人：左侧方向键 + 右侧大号开火键 */
    '.ghT-wrap.m-solo .ghT-pad.p2{display:none;}',
    '.ghT-wrap.m-solo .ghT-pad.p1{width:60%;max-width:238px;}',
    '.ghT-wrap.m-solo .ghT-pad.p1 button{height:62px;}',
    '.ghT-wrap.m-solo .ghT-pad .fire{font-size:12px;}',
    '.ghT-fire{display:none;width:104px;height:104px;border-radius:50%;border:1px solid #ef4444;',
    'background:radial-gradient(circle at 35% 30%,#ef4444,#991b1b 72%);color:#fff;font-size:15px;',
    'font-weight:800;letter-spacing:2px;padding:0;touch-action:none;cursor:pointer;',
    'box-shadow:0 4px 18px rgba(239,68,68,.28);-webkit-user-select:none;user-select:none;}',
    '.ghT-fire:active{transform:translateY(2px);background:radial-gradient(circle at 35% 30%,#f87171,#b91c1c 72%);}',
    '.ghT-wrap.m-solo .ghT-fire{display:flex;align-items:center;justify-content:center;}'
  ].join('');

  /* ================= 小工具 ================= */
  var _pd = new Float32Array(N);
  var _pv = new Uint8Array(N);
  var _pp = new Int16Array(N);

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  /** Dijkstra：从 (sc,sr) 到 (tc,tr) 的第一步方向；砖墙可打穿（代价高），钢/水不可走 */
  function pathStep(cells, sc, sr, tc, tr) {
    if (sc === tc && sr === tr) return null;
    var i, u, bd;
    for (i = 0; i < N; i++) { _pd[i] = 1e9; _pv[i] = 0; _pp[i] = -1; }
    var start = sr * G + sc, goal = tr * G + tc;
    _pd[start] = 0;
    for (var it = 0; it < N; it++) {
      u = -1; bd = 1e9;
      for (i = 0; i < N; i++) {
        if (!_pv[i] && _pd[i] < bd) { bd = _pd[i]; u = i; }
      }
      if (u < 0) break;
      _pv[u] = 1;
      if (u === goal) break;
      var uc = u % G, ur = (u / G) | 0;
      for (var d = 0; d < 4; d++) {
        var nc = uc + DIRS[d][0], nr = ur + DIRS[d][1];
        if (nc < 0 || nr < 0 || nc >= G || nr >= G) continue;
        var v = cells[nr * G + nc], w;
        if (v === E || v === GRASS) w = 1;
        else if (v === BRICK || v === CRACK) w = 4;   // 需要打穿
        else if (v === BASE) w = 2;                   // 终点可进入寻路
        else continue;                                // 钢墙、水：不可走
        var vi = nr * G + nc;
        if (_pd[u] + w < _pd[vi]) { _pd[vi] = _pd[u] + w; _pp[vi] = u; }
      }
    }
    if (_pd[goal] >= 1e9) return null;
    var cur = goal, prev = _pp[cur];
    while (prev >= 0 && prev !== start) { cur = prev; prev = _pp[cur]; }
    if (prev !== start) return null;
    return [(cur % G) - sc, ((cur / G) | 0) - sr];
  }

  function dirFromDelta(dc, dr) {
    if (dr < 0) return 0;
    if (dc > 0) return 1;
    if (dr > 0) return 2;
    return 3;
  }

  registerGame({
    id: 'tank',
    name: '坦克大战',
    icon: '🛡',
    desc: '原创像素风 · 守基地 5 关',
    order: 5,
    mount: function (root, api) {

      /* ================= DOM ================= */
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var padHtml = function (idx, cls) {
        return [
          '<div class="ghT-pad ' + cls + '">',
          '  <button type="button" class="up" data-p="' + idx + '" data-dir="0" aria-label="P' + (idx + 1) + ' 上">▲</button>',
          '  <button type="button" class="left" data-p="' + idx + '" data-dir="3" aria-label="P' + (idx + 1) + ' 左">◀</button>',
          '  <button type="button" class="fire" data-p="' + idx + '" data-fire="1">开火</button>',
          '  <button type="button" class="right" data-p="' + idx + '" data-dir="1" aria-label="P' + (idx + 1) + ' 右">▶</button>',
          '  <button type="button" class="down" data-p="' + idx + '" data-dir="2" aria-label="P' + (idx + 1) + ' 下">▼</button>',
          '</div>'
        ].join('');
      };

      var wrap = document.createElement('div');
      wrap.className = 'ghT-wrap m-solo';
      wrap.innerHTML = [
        '<div class="ghT-hud">',
        '  <div class="ghT-stat" data-stat="score"><i>分数</i><b data-k="score">0</b></div>',
        '  <div class="ghT-stat tLife" data-stat="life"><i>生命</i><b data-k="life">❤❤❤</b></div>',
        '  <div class="ghT-stat tP1" data-stat="p1"><i>P1</i><b data-k="p1">❤❤❤</b></div>',
        '  <div class="ghT-stat tP2" data-stat="p2"><i>P2</i><b data-k="p2">❤❤❤</b></div>',
        '  <div class="ghT-stat" data-stat="level"><i>关卡</i><b data-k="level">1/5</b></div>',
        '  <div class="ghT-stat" data-stat="enemy"><i>敌军</i><b data-k="enemy">8</b></div>',
        '</div>',
        '<div class="ghT-modes">',
        '  <button type="button" class="ghT-mbtn" data-mode="solo">单人</button>',
        '  <button type="button" class="ghT-mbtn" data-mode="coop">双人</button>',
        '  <button type="button" class="ghT-mbtn" data-mode="versus">对战</button>',
        '  <button type="button" class="ghT-ic" data-act="pause" aria-label="暂停">⏸</button>',
        '  <button type="button" class="ghT-ic" data-act="restart" aria-label="重新开始">↻</button>',
        '</div>',
        '<div class="ghT-board"><canvas></canvas></div>',
        '<div class="ghT-ctrl">',
        padHtml(0, 'p1'),
        '  <button type="button" class="ghT-fire" data-p="0" data-fire="1">开火</button>',
        padHtml(1, 'p2'),
        '</div>'
      ].join('');
      root.appendChild(wrap);

      var boardWrap = wrap.querySelector('.ghT-board');
      var cv = wrap.querySelector('canvas');
      var hud = {
        score: wrap.querySelector('[data-k="score"]'),
        life: wrap.querySelector('[data-k="life"]'),
        p1: wrap.querySelector('[data-k="p1"]'),
        p2: wrap.querySelector('[data-k="p2"]'),
        level: wrap.querySelector('[data-k="level"]'),
        enemy: wrap.querySelector('[data-k="enemy"]')
      };
      var statEls = wrap.querySelectorAll('[data-stat]');
      var modeBtns = wrap.querySelectorAll('.ghT-mbtn');
      var pauseBtn = wrap.querySelector('[data-act="pause"]');
      var restartBtn = wrap.querySelector('[data-act="restart"]');

      /* ================= 状态 ================= */
      var ctx = null, BS = 0, S = 0, dpr = 1;
      var cells = null;
      var players = [], enemies = [], bullets = [], fx = [];
      var pressed = [{}, {}];   // 每个玩家当前按住的方向（多点触控安全）
      var lastDir = [0, 0];
      var mode = 'solo';
      var level = 0, score = 0, best = 0;
      var gstate = 'play';          // play | clear | over
      var paused = false, ending = false;
      var toSpawn = 0, spawnIdx = 0, spawnTimer = 0, shotsFired = 0;
      var time = 0, lastT = 0, raf = 0, hudAcc = 0;
      var frameMs = 0, maxFrameMs = 0;
      var terrainDirty = true, baseAlive = true;
      var terrainCv = null, terrainCtx = null, grassCv = null, grassCtx = null;
      var timers = [];
      var resizeTimer = 0, initTimer = 0, layoutDone = false;
      var ro = null;

      try { mode = api.storage.get('mode', 'solo'); } catch (e) { mode = 'solo'; }
      if (mode !== 'solo' && mode !== 'coop' && mode !== 'versus') mode = 'solo';
      try { best = api.bestScore() || 0; } catch (e) { best = 0; }

      function later(fn, ms) {
        var id = setTimeout(function () {
          var i = timers.indexOf(id);
          if (i >= 0) timers.splice(i, 1);
          fn();
        }, ms);
        timers.push(id);
        return id;
      }
      function clearTimers() {
        for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
        timers.length = 0;
      }

      /* ================= 关卡地形 ================= */
      function enemyTotal() {
        var n = ENEMY_TOTAL[level];
        return (n == null) ? 8 : n;
      }

      function makeCells(lv) {
        var src = LEVELS[lv] || LEVELS[0];
        var out = new Uint8Array(N);
        for (var r = 0; r < G; r++) {
          var row = src[r] || '';
          for (var c = 0; c < G; c++) {
            var ch = row.charAt(c);
            out[r * G + c] =
              ch === '#' ? BRICK :
              ch === '@' ? STEEL :
              ch === '~' ? WATER :
              ch === '*' ? GRASS : E;
          }
        }
        // 基地 + 护墙（每关固定）
        for (var i = 0; i < BASE_WALL.length; i++) out[BASE_WALL[i][1] * G + BASE_WALL[i][0]] = BRICK;
        out[BASE_CELL[1] * G + BASE_CELL[0]] = BASE;
        // 出生点留空
        for (i = 0; i < ENEMY_SPAWNS.length; i++) out[ENEMY_SPAWNS[i][1] * G + ENEMY_SPAWNS[i][0]] = E;
        for (i = 0; i < PLAYER_SPAWNS.length; i++) out[PLAYER_SPAWNS[i][1] * G + PLAYER_SPAWNS[i][0]] = E;
        return out;
      }

      /* ================= 画布与图层 ================= */
      function makeLayer() {
        var c = document.createElement('canvas');
        var w = Math.max(1, Math.round(BS * dpr));
        c.width = w;
        c.height = w;
        var g2 = c.getContext('2d');
        g2.setTransform(dpr, 0, 0, dpr, 0, 0);
        g2.imageSmoothingEnabled = false;
        return { cv: c, ctx: g2 };
      }

      function layout() {
        if (!boardWrap) return false;
        var bw = boardWrap.clientWidth || 0;
        var bh = boardWrap.clientHeight || 0;
        if (!bw || !bh) return false;
        var size = Math.floor(Math.min(bw, bh));
        if (size > 660) size = 660;
        if (size < 120) return false;
        if (size === BS && cv.width) return true;

        var oldS = S;
        BS = size;
        S = BS / G;
        dpr = Math.min(window.devicePixelRatio || 1, 3);
        cv.style.width = BS + 'px';
        cv.style.height = BS + 'px';
        cv.width = Math.max(1, Math.round(BS * dpr));
        cv.height = Math.max(1, Math.round(BS * dpr));
        ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;

        var t = makeLayer(), g = makeLayer();
        terrainCv = t.cv; terrainCtx = t.ctx;
        grassCv = g.cv; grassCtx = g.ctx;

        // 尺寸变化时按比例迁移坐标
        if (oldS > 0) {
          var k = S / oldS;
          var i;
          for (i = 0; i < players.length; i++) { players[i].x *= k; players[i].y *= k; }
          for (i = 0; i < enemies.length; i++) { enemies[i].x *= k; enemies[i].y *= k; }
          for (i = 0; i < bullets.length; i++) { bullets[i].x *= k; bullets[i].y *= k; }
          for (i = 0; i < fx.length; i++) { fx[i].x *= k; fx[i].y *= k; }
        }
        terrainDirty = true;
        buildTerrain();
        buildGrass();
        return true;
      }

      function drawBrick(g2, x, y, cracked) {
        g2.fillStyle = '#3b1d0c';
        g2.fillRect(x, y, S, S);
        g2.save();
        g2.beginPath();
        g2.rect(x, y, S, S);
        g2.clip();
        var rows = 4, cols = 2;
        var bw = S / cols, bh = S / rows;
        for (var rr = 0; rr < rows; rr++) {
          var off = (rr % 2) ? bw / 2 : 0;
          for (var cc = -1; cc <= cols; cc++) {
            var bx = x + cc * bw + off + 0.6;
            var by = y + rr * bh + 0.6;
            var ww = bw - 1.2, hh = bh - 1.2;
            if (ww < 1) ww = Math.max(1, bw - 0.6);
            if (hh < 1) hh = Math.max(1, bh - 0.6);
            g2.fillStyle = cracked ? '#6b3a1a' : (rr % 2 ? '#b45309' : '#9a4a08');
            g2.fillRect(bx, by, ww, hh);
            g2.fillStyle = cracked ? 'rgba(255,255,255,.05)' : 'rgba(255,236,200,.20)';
            g2.fillRect(bx, by, ww, Math.max(1, hh * 0.3));
          }
        }
        if (cracked) {
          g2.strokeStyle = '#2a1206';
          g2.lineWidth = Math.max(1, S * 0.055);
          g2.beginPath();
          g2.moveTo(x + S * 0.18, y + S * 0.1);
          g2.lineTo(x + S * 0.44, y + S * 0.46);
          g2.lineTo(x + S * 0.28, y + S * 0.9);
          g2.moveTo(x + S * 0.62, y + S * 0.15);
          g2.lineTo(x + S * 0.5, y + S * 0.52);
          g2.lineTo(x + S * 0.78, y + S * 0.86);
          g2.stroke();
        }
        g2.restore();
      }

      function drawSteel(g2, x, y) {
        var p = Math.max(1, S * 0.06);
        g2.fillStyle = '#16202e';
        g2.fillRect(x, y, S, S);
        g2.fillStyle = '#475569';
        g2.fillRect(x + p, y + p, S - p * 2, S - p * 2);
        g2.fillStyle = '#94a3b8';
        g2.fillRect(x + p, y + p, S - p * 2, (S - p * 2) * 0.36);
        g2.fillStyle = '#1e293b';
        g2.fillRect(x + p, y + S * 0.68, S - p * 2, S * 0.26);
        g2.fillStyle = '#cbd5e1';
        g2.fillRect(x + S * 0.3, y + S * 0.3, S * 0.4, S * 0.4);
        g2.fillStyle = '#e2e8f0';
        var d = Math.max(1, S * 0.1);
        g2.fillRect(x + S * 0.13, y + S * 0.13, d, d);
        g2.fillRect(x + S - S * 0.13 - d, y + S * 0.13, d, d);
        g2.fillRect(x + S * 0.13, y + S - S * 0.13 - d, d, d);
        g2.fillRect(x + S - S * 0.13 - d, y + S - S * 0.13 - d, d, d);
      }

      function buildTerrain() {
        if (!terrainCtx || !cells) return;
        var g2 = terrainCtx;
        g2.setTransform(dpr, 0, 0, dpr, 0, 0);
        g2.clearRect(0, 0, BS, BS);
        g2.fillStyle = '#0b0f15';
        g2.fillRect(0, 0, BS, BS);
        for (var r = 0; r < G; r++) {
          for (var c = 0; c < G; c++) {
            var v = cells[r * G + c];
            if (v === BRICK) drawBrick(g2, c * S, r * S, false);
            else if (v === CRACK) drawBrick(g2, c * S, r * S, true);
            else if (v === STEEL) drawSteel(g2, c * S, r * S);
            else if (v === E || v === WATER) {
              // 地面细格，增强像素感
              g2.fillStyle = (r + c) % 2 ? '#0b0f15' : '#0c121a';
              g2.fillRect(c * S, r * S, S, S);
            }
          }
        }
        terrainDirty = false;
      }

      function buildGrass() {
        if (!grassCtx || !cells) return;
        var g2 = grassCtx;
        g2.setTransform(dpr, 0, 0, dpr, 0, 0);
        g2.clearRect(0, 0, BS, BS);
        for (var r = 0; r < G; r++) {
          for (var c = 0; c < G; c++) {
            if (cells[r * G + c] !== GRASS) continue;
            var x = c * S, y = r * S;
            g2.fillStyle = 'rgba(15,66,36,.93)';
            g2.fillRect(x, y, S, S);
            g2.fillStyle = '#166534';
            g2.fillRect(x, y, S, Math.max(1, S * 0.16));
            g2.fillStyle = '#22c55e';
            for (var k = 0; k < 5; k++) {
              var h = (c * 7 + r * 13 + k * 5) % 7;
              var px = x + S * (0.1 + ((k * 17 + h) % 8) / 10);
              var py = y + S * (0.25 + ((k * 31 + h * 3) % 6) / 10);
              g2.fillRect(px, py, Math.max(1, S * 0.11), Math.max(1, S * 0.22));
            }
          }
        }
      }

      /* ================= 碰撞 ================= */
      function solidForTank(v) {
        return v === BRICK || v === STEEL || v === WATER || v === BASE || v === CRACK;
      }

      function hitsSolid(x, y) {
        var c0 = Math.floor(x / S), c1 = Math.floor((x + S - 0.01) / S);
        var r0 = Math.floor(y / S), r1 = Math.floor((y + S - 0.01) / S);
        if (c0 < 0 || r0 < 0 || c1 >= G || r1 >= G) return true;
        for (var r = r0; r <= r1; r++) {
          for (var c = c0; c <= c1; c++) {
            if (solidForTank(cells[r * G + c])) return true;
          }
        }
        return false;
      }

      function overlap(ax, ay, bx, by) {
        var m = S * 0.1;
        return ax + S - m > bx && bx + S - m > ax && ay + S - m > by && by + S - m > ay;
      }

      function blockedAt(self, x, y) {
        if (hitsSolid(x, y)) return true;
        var i, o;
        for (i = 0; i < players.length; i++) {
          o = players[i];
          if (o === self || !o.alive) continue;
          if (overlap(x, y, o.x, o.y)) return true;
        }
        for (i = 0; i < enemies.length; i++) {
          o = enemies[i];
          if (o === self || o.dead || o.spawnT > 0) continue;
          if (overlap(x, y, o.x, o.y)) return true;
        }
        return false;
      }

      /** 沿朝向移动，返回是否真的走动了 */
      function advance(t, dist) {
        var d = DIRS[t.dir];
        if (!d[0] && !d[1]) return false;
        var nx = t.x + d[0] * dist, ny = t.y + d[1] * dist;
        if (!blockedAt(t, nx, ny)) { t.x = nx; t.y = ny; return true; }
        var lo = 0, hi = 1, m;
        for (var i = 0; i < 7; i++) {
          m = (lo + hi) / 2;
          if (!blockedAt(t, t.x + d[0] * dist * m, t.y + d[1] * dist * m)) lo = m;
          else hi = m;
        }
        if (lo > 0.001) {
          t.x += d[0] * dist * lo;
          t.y += d[1] * dist * lo;
          return true;
        }
        return false;
      }

      /** 换向：轴切换时把垂直坐标对齐格子，避免骑在格缝里 */
      function faceTo(t, nd) {
        if (t.dir === nd) return;
        var wasH = (t.dir === 1 || t.dir === 3), nowH = (nd === 1 || nd === 3);
        t.dir = nd;
        if (wasH !== nowH) {
          if (nowH) {
            var ny = Math.round(t.y / S) * S;
            if (!blockedAt(t, t.x, ny)) t.y = ny;
          } else {
            var nx = Math.round(t.x / S) * S;
            if (!blockedAt(t, nx, t.y)) t.x = nx;
          }
        }
        t.x = clamp(t.x, 0, BS - S);
        t.y = clamp(t.y, 0, BS - S);
      }

      function tankAt(x, y) {
        var i, o;
        for (i = 0; i < players.length; i++) {
          o = players[i];
          if (o.alive && overlap(x, y, o.x, o.y)) return true;
        }
        for (i = 0; i < enemies.length; i++) {
          o = enemies[i];
          if (!o.dead && overlap(x, y, o.x, o.y)) return true;
        }
        return false;
      }

      /* ================= 特效 ================= */
      function addFx(x, y, type, color, big) {
        fx.push({ x: x, y: y, t: 0, life: type === 'boom' ? 0.55 : 0.2, type: type, color: color, big: big || 1 });
      }

      function updateFx(dt) {
        var keep = [];
        for (var i = 0; i < fx.length; i++) {
          fx[i].t += dt;
          if (fx[i].t < fx[i].life) keep.push(fx[i]);
        }
        fx = keep;
      }

      /* ================= 玩家 ================= */
      function makePlayer(idx) {
        return {
          kind: 'p', idx: idx, x: 0, y: 0, dir: 0, moving: false, alive: false,
          lives: MAX_LIVES, cool: 0, invuln: 0, respawn: 0, fireCool: PLAYER_COOL,
          speed: PLAYER_SPEED, pal: idx === 0 ? 'p1' : 'p2'
        };
      }

      function trySpawnPlayer(p) {
        var sp = PLAYER_SPAWNS[p.idx % PLAYER_SPAWNS.length];
        var x = sp[0] * S, y = sp[1] * S;
        if (tankAt(x, y)) return false;
        p.x = x; p.y = y; p.dir = 0; p.moving = false;
        p.alive = true; p.invuln = INVULN; p.cool = 0.15;
        return true;
      }

      function updatePlayers(dt) {
        for (var i = 0; i < players.length; i++) {
          var p = players[i];
          if (p.cool > 0) p.cool -= dt;
          if (p.invuln > 0) p.invuln -= dt;
          if (!p.alive) {
            if (p.lives > 0) {
              p.respawn -= dt;
              if (p.respawn <= 0) {
                if (!trySpawnPlayer(p)) p.respawn = 0.35;
              }
            }
            continue;
          }
          if (p.moving) advance(p, p.speed * S * dt);
        }
      }

      function killPlayer(p, reason) {
        if (!p.alive || p.invuln > 0) return;
        p.alive = false;
        p.moving = false;
        p.lives = Math.max(0, p.lives - 1);
        addFx(p.x + S / 2, p.y + S / 2, 'boom', '#fb923c', 1.3);
        try { api.vibrate(45); } catch (e) {}
        syncHud();

        if (mode === 'versus') {
          if (p.lives <= 0) {
            var other = players[1 - p.idx];
            var aliveOther = other && other.lives > 0;
            api.setStatus('P' + (p.idx + 1) + ' 被击毁');
            endGame(aliveOther ? ('P' + (other.idx + 1) + ' 胜') : '平局',
              '比分 P1 ' + players[0].lives + ' : ' + players[1].lives + ' P2');
            return;
          }
          p.respawn = 1.0;
          api.setStatus('P' + (p.idx + 1) + ' 被击中 · 还剩 ' + p.lives + ' 条命');
          return;
        }

        if (p.lives <= 0) api.setStatus('P' + (p.idx + 1) + ' 阵亡');
        else {
          p.respawn = 1.1;
          api.setStatus('被击中！P' + (p.idx + 1) + ' 还剩 ' + p.lives + ' 条命');
        }
        checkLose();
      }

      function checkLose() {
        for (var i = 0; i < players.length; i++) {
          if (players[i].lives > 0) return;
        }
        endGame('全军覆没', '得分 ' + score + ' · 坚持到第 ' + (level + 1) + ' 关');
      }

      /* ================= 子弹 ================= */
      function countBullets(owner) {
        var n = 0;
        for (var i = 0; i < bullets.length; i++) if (bullets[i].owner === owner) n++;
        return n;
      }

      function fireTank(t, owner) {
        if (!S || t.cool > 0) return false;
        var max = t.kind === 'p' ? PLAYER_MAX_BULLETS : 1;
        if (countBullets(owner) >= max) return false;
        t.cool = t.fireCool || PLAYER_COOL;
        shotsFired++;
        var d = DIRS[t.dir];
        bullets.push({
          x: t.x + S / 2 + d[0] * S * 0.5,
          y: t.y + S / 2 + d[1] * S * 0.5,
          dir: t.dir, owner: owner, speed: BULLET_SPEED, dead: false
        });
        return true;
      }

      function stepBullets(dt) {
        var i;
        for (i = 0; i < bullets.length; i++) {
          var b = bullets[i];
          if (b.dead) continue;
          var dist = b.speed * S * dt;
          var maxStep = Math.max(2, S * 0.2);
          var steps = Math.max(1, Math.ceil(dist / maxStep));
          var sd = dist / steps;
          var d = DIRS[b.dir];
          for (var st = 0; st < steps; st++) {
            b.x += d[0] * sd;
            b.y += d[1] * sd;
            if (b.x < 0 || b.y < 0 || b.x > BS || b.y > BS) { b.dead = true; break; }
            var c = Math.floor(b.x / S), r = Math.floor(b.y / S);
            if (c < 0 || r < 0 || c >= G || r >= G) { b.dead = true; break; }
            var v = cells[r * G + c];
            if (v === BRICK) {
              cells[r * G + c] = CRACK;
              terrainDirty = true;
              addFx(b.x, b.y, 'spark', '#f59e0b');
              b.dead = true; break;
            }
            if (v === CRACK) {
              cells[r * G + c] = E;
              terrainDirty = true;
              addFx(b.x, b.y, 'spark', '#f59e0b');
              b.dead = true; break;
            }
            if (v === STEEL) { addFx(b.x, b.y, 'spark', '#cbd5e1'); b.dead = true; break; }
            if (v === BASE) { b.dead = true; hitBase(); break; }
            if (bulletHitsTank(b)) break;
          }
        }
        // 子弹互撞
        for (i = 0; i < bullets.length; i++) {
          var a = bullets[i];
          if (a.dead) continue;
          for (var j = i + 1; j < bullets.length; j++) {
            var c2 = bullets[j];
            if (c2.dead) continue;
            var enemyA = (a.owner === 'e'), enemyB = (c2.owner === 'e');
            if (enemyA === enemyB) continue;   // 同阵营子弹不互撞
            var dx = a.x - c2.x, dy = a.y - c2.y;
            if (dx * dx + dy * dy < (S * 0.3) * (S * 0.3)) {
              addFx((a.x + c2.x) / 2, (a.y + c2.y) / 2, 'spark', '#fde68a');
              a.dead = true; c2.dead = true;
              break;
            }
          }
        }
        var keep = [];
        for (i = 0; i < bullets.length; i++) if (!bullets[i].dead) keep.push(bullets[i]);
        bullets = keep;
      }

      function bulletHitsTank(b) {
        var i;
        if (b.owner === 'e') {
          for (i = 0; i < players.length; i++) {
            var p = players[i];
            if (!p.alive || p.invuln > 0) continue;
            if (b.x > p.x && b.x < p.x + S && b.y > p.y && b.y < p.y + S) {
              b.dead = true;
              killPlayer(p);
              return true;
            }
          }
          return false;
        }
        if (mode === 'versus') {
          for (i = 0; i < players.length; i++) {
            var q = players[i];
            if (b.owner === 'p' + i || !q.alive || q.invuln > 0) continue;
            if (b.x > q.x && b.x < q.x + S && b.y > q.y && b.y < q.y + S) {
              b.dead = true;
              killPlayer(q);
              return true;
            }
          }
          return false;
        }
        for (i = 0; i < enemies.length; i++) {
          var e = enemies[i];
          if (e.dead || e.spawnT > 0) continue;
          if (b.x > e.x && b.x < e.x + S && b.y > e.y && b.y < e.y + S) {
            b.dead = true;
            killEnemy(e);
            return true;
          }
        }
        return false;
      }

      function hitBase() {
        if (mode === 'versus' || !baseAlive || ending) return;
        baseAlive = false;
        ending = true;
        terrainDirty = true;
        addFx(BASE_CELL[0] * S + S / 2, BASE_CELL[1] * S + S / 2, 'boom', '#f59e0b', 2.2);
        addFx(BASE_CELL[0] * S + S / 2, BASE_CELL[1] * S + S / 2, 'boom', '#ef4444', 1.4);
        try { api.vibrate(90); } catch (e) {}
        api.setStatus('基地被毁！');
        later(function () {
          endGame('基地被毁', '得分 ' + score + ' · 坚持到第 ' + (level + 1) + ' 关');
        }, 800);
      }

      /* ================= 敌人 ================= */
      function spawnEnemy(c, r) {
        var total = enemyTotal();
        var palIdx = (enemies.length + spawnIdx + total) % ENEMY_PALS.length;
        enemies.push({
          kind: 'e', x: c * S, y: r * S, dir: 2, dead: false, spawnT: 1.0,
          speed: (ENEMY_SPEED[level] || 1.2) * (0.92 + Math.random() * 0.18),
          cool: 0.7 + Math.random() * 0.6, think: 0, stuck: 0,
          pal: ENEMY_PALS[palIdx], targetBase: Math.random() < 0.72,
          fireCool: (ENEMY_COOL[level] || 1.2) * (0.85 + Math.random() * 0.3),
          speedBase: ENEMY_SPEED[level] || 1.2
        });
      }

      function spawnCellFree(c, r) {
        if (c < 0 || r < 0 || c >= G || r >= G) return false;
        var v = cells[r * G + c];
        if (solidForTank(v)) return false;
        return !tankAt(c * S, r * S);
      }

      function updateSpawn(dt) {
        if (mode === 'versus' || toSpawn <= 0) return;
        if (enemies.length >= MAX_FIELD) return;
        spawnTimer -= dt;
        if (spawnTimer > 0) return;
        for (var tries = 0; tries < 3; tries++) {
          var sp = ENEMY_SPAWNS[spawnIdx % ENEMY_SPAWNS.length];
          spawnIdx++;
          if (spawnCellFree(sp[0], sp[1])) {
            spawnEnemy(sp[0], sp[1]);
            toSpawn--;
            spawnTimer = 1.5;
            syncHud();
            return;
          }
        }
        spawnTimer = 0.5;
      }

      function nearestPlayer(e) {
        var bestD = 1e9, bestP = null;
        for (var i = 0; i < players.length; i++) {
          var p = players[i];
          if (!p.alive) continue;
          var dx = p.x - e.x, dy = p.y - e.y;
          var d = dx * dx + dy * dy;
          if (d < bestD) { bestD = d; bestP = p; }
        }
        return bestP;
      }

      function decideEnemy(e) {
        var ec = Math.floor((e.x + S / 2) / S), er = Math.floor((e.y + S / 2) / S);
        var tc = BASE_CELL[0], tr = BASE_CELL[1];
        if (!e.targetBase) {
          var p = nearestPlayer(e);
          if (p) { tc = Math.floor((p.x + S / 2) / S); tr = Math.floor((p.y + S / 2) / S); }
        } else if (!baseAlive) {
          var p2 = nearestPlayer(e);
          if (p2) { tc = Math.floor((p2.x + S / 2) / S); tr = Math.floor((p2.y + S / 2) / S); }
        }
        var step = pathStep(cells, ec, er, tc, tr);
        if (step) {
          faceTo(e, dirFromDelta(step[0], step[1]));
        } else {
          // 兜底：在可通行/可打穿的方向里随机挑一个
          var opts = [];
          for (var d = 0; d < 4; d++) {
            var nc = ec + DIRS[d][0], nr = er + DIRS[d][1];
            if (nc < 0 || nr < 0 || nc >= G || nr >= G) continue;
            var v = cells[nr * G + nc];
            if (v === E || v === GRASS || v === BRICK || v === CRACK) opts.push(d);
          }
          if (opts.length) faceTo(e, opts[(Math.random() * opts.length) | 0]);
        }
        e.think = 0.45 + Math.random() * 0.7;
      }

      function frontCell(e) {
        var fx2 = e.x + S / 2 + DIRS[e.dir][0] * S * 0.9;
        var fy2 = e.y + S / 2 + DIRS[e.dir][1] * S * 0.9;
        var c = Math.floor(fx2 / S), r = Math.floor(fy2 / S);
        if (c < 0 || r < 0 || c >= G || r >= G) return -1;
        return cells[r * G + c];
      }

      /** 同一行/列上是否有玩家或基地、且中间无遮挡 */
      function aimDir(e) {
        var cx = e.x + S / 2, cy = e.y + S / 2;
        for (var d = 0; d < 4; d++) {
          var aligned;
          if (d === 0 || d === 2) aligned = Math.abs(cx - (Math.floor(cx / S) + 0.5) * S) < S * 0.33;
          else aligned = Math.abs(cy - (Math.floor(cy / S) + 0.5) * S) < S * 0.33;
          if (!aligned) continue;
          if (lineHasTarget(e, d)) return d;
        }
        return -1;
      }

      function lineHasTarget(e, d) {
        var c = Math.floor((e.x + S / 2) / S), r = Math.floor((e.y + S / 2) / S);
        var step = 0;
        while (step < 15) {
          c += DIRS[d][0];
          r += DIRS[d][1];
          if (c < 0 || r < 0 || c >= G || r >= G) return false;
          var v = cells[r * G + c];
          if (v === BRICK || v === CRACK || v === STEEL) return false;
          if (v === BASE) return true;
          var ccx = c * S, ccy = r * S;
          for (var i = 0; i < players.length; i++) {
            var p = players[i];
            if (!p.alive) continue;
            if (p.x + S > ccx && p.x < ccx + S && p.y + S > ccy && p.y < ccy + S) return true;
          }
          step++;
        }
        return false;
      }

      function enemyFire(e, dt) {
        if (e.cool > 0) return;
        var d = aimDir(e);
        if (d >= 0) {
          faceTo(e, d);
          if (fireTank(e, 'e')) { e.cool = e.fireCool; return; }
        }
        var fv = frontCell(e);
        if (fv === BRICK || fv === CRACK || fv === BASE) {
          if (fireTank(e, 'e')) { e.cool = e.fireCool * 0.85; return; }
        }
        if (Math.random() < dt * 0.75) {
          if (fireTank(e, 'e')) e.cool = e.fireCool;
        }
      }

      function killEnemy(e) {
        if (e.dead) return;
        e.dead = true;
        score += 100;
        addFx(e.x + S / 2, e.y + S / 2, 'boom', '#fbbf24', 1.15);
        if (Math.random() < 0.35) addFx(e.x + S / 2, e.y + S / 2, 'boom', '#f87171', 0.8);
        syncHud();
      }

      function updateEnemies(dt) {
        var keep = [];
        for (var i = 0; i < enemies.length; i++) {
          var e = enemies[i];
          if (e.dead) continue;
          if (e.spawnT > 0) { e.spawnT -= dt; keep.push(e); continue; }
          if (e.cool > 0) e.cool -= dt;
          e.think -= dt;
          if (e.think <= 0) decideEnemy(e);
          var moved = advance(e, e.speed * S * dt);
          if (!moved) {
            e.stuck += dt;
            if (e.stuck > 0.16) { decideEnemy(e); e.stuck = 0; }
          } else e.stuck = 0;
          enemyFire(e, dt);
          if (e.dead) continue;
          keep.push(e);
        }
        enemies = keep;
      }

      /* ================= 流程 ================= */
      function buildLevel() {
        clearTimers();
        ending = false;
        cells = makeCells(level);
        terrainDirty = true;
        baseAlive = true;
        bullets = [];
        enemies = [];
        fx = [];
        toSpawn = mode === 'versus' ? 0 : enemyTotal();
        spawnIdx = 0;
        spawnTimer = 1.2;
        var i, p;
        for (i = 0; i < players.length; i++) {
          p = players[i];
          p.alive = false;
          p.moving = false;
          p.cool = 0;
          p.invuln = 0;
          p.respawn = 0;
          p.dir = 0;
        }
        for (i = 0; i < players.length; i++) {
          p = players[i];
          if (p.lives > 0) {
            if (!trySpawnPlayer(p)) p.respawn = 0.4;
          }
        }
        terrainDirty = true;
        buildTerrain();
        buildGrass();
        syncHud();
        applyStatus();
      }

      function applyStatus() {
        if (mode === 'versus') {
          api.setStatus('对战模式 · 双方各 ' + MAX_LIVES + ' 条命，先耗尽者输');
        } else {
          api.setStatus('第 ' + (level + 1) + ' 关 · 守住基地，消灭 ' + enemyTotal() + ' 辆敌军');
        }
      }

      function resetGame() {
        api.closeOverlays();
        clearTimers();
        gstate = 'play';
        paused = false;
        ending = false;
        pauseBtn.textContent = '⏸';
        score = 0;
        level = 0;
        shotsFired = 0;
        maxFrameMs = 0;
        pvpInit();
        buildLevel();
        updateModeUi();
        applyStatus();
      }

      function pvpInit() {
        var n = mode === 'solo' ? 1 : 2;
        players = [];
        for (var i = 0; i < n; i++) players.push(makePlayer(i));
      }

      function nextLevel() {
        level++;
        gstate = 'play';
        buildLevel();
      }

      function checkLevelClear() {
        if (gstate !== 'play' || ending || mode === 'versus') return;
        if (toSpawn > 0 || enemies.length > 0) return;
        gstate = 'clear';
        var bonus = 200 * (level + 1);
        score += bonus;
        syncHud();
        try { api.vibrate(30); } catch (e) {}
        var last = (level + 1) >= LEVELS.length;
        if (!last) {
          api.setStatus('第 ' + (level + 1) + ' 关完成');
          api.showResult('第 ' + (level + 1) + ' 关完成',
            '得分 ' + score + ' · 过关奖励 +' + bonus, [
              { label: '下一关', primary: true, onClick: nextLevel },
              { label: '返回', onClick: function () { api.back(); } }
            ]);
        } else {
          var isNew = api.submitScore(score);
          if (isNew) best = score;
          api.setScore(best ? '最高 ' + best : '');
          api.setStatus('全部通关！得分 ' + score);
          api.showResult('全部通关！',
            '5 关全部守住 · 得分 ' + score + (isNew ? ' · 新纪录！' : ''), [
              { label: '再来一局', primary: true, onClick: function () { resetGame(); } },
              { label: '返回', onClick: function () { api.back(); } }
            ]);
        }
      }

      function endGame(title, text) {
        if (gstate === 'over') return;
        gstate = 'over';
        paused = false;
        pauseBtn.textContent = '⏸';
        var isNew = false;
        try { isNew = api.submitScore(score); } catch (e) {}
        if (isNew) best = score;
        api.setScore(best ? '最高 ' + best : '');
        api.setStatus(title + ' · 得分 ' + score);
        api.showResult(title, text + (isNew ? ' · 新纪录！' : ''), [
          { label: '再来一局', primary: true, onClick: function () { resetGame(); } },
          { label: '返回', onClick: function () { api.back(); } }
        ]);
      }

      function hearts(n) {
        var s = '';
        for (var i = 0; i < MAX_LIVES; i++) s += i < n ? '❤' : '♡';
        return s;
      }

      function syncHud() {
        if (!hud.score) return;
        hud.score.textContent = String(score);
        hud.level.textContent = (level + 1) + '/' + LEVELS.length;
        var live = 0;
        for (var i = 0; i < enemies.length; i++) if (!enemies[i].dead) live++;
        hud.enemy.textContent = String(toSpawn + live);
        if (mode === 'solo') {
          hud.life.textContent = hearts(players[0] ? players[0].lives : 0);
        } else {
          hud.p1.textContent = hearts(players[0] ? players[0].lives : 0);
          hud.p2.textContent = hearts(players[1] ? players[1].lives : 0);
        }
      }

      function updateModeUi() {
        wrap.className = 'ghT-wrap m-' + mode;
        for (var i = 0; i < modeBtns.length; i++) {
          var b = modeBtns[i];
          if (b.getAttribute('data-mode') === mode) b.classList.add('on');
          else b.classList.remove('on');
        }
        var show = mode === 'solo'
          ? { score: 1, life: 1, p1: 0, p2: 0, level: 1, enemy: 1 }
          : mode === 'coop'
            ? { score: 1, life: 0, p1: 1, p2: 1, level: 1, enemy: 1 }
            : { score: 1, life: 0, p1: 1, p2: 1, level: 0, enemy: 0 };
        for (i = 0; i < statEls.length; i++) {
          var el = statEls[i];
          var k = el.getAttribute('data-stat');
          el.style.display = show[k] ? '' : 'none';
        }
      }

      /* ================= 绘制 ================= */
      function drawTankSprite(g2, cx, cy, dir, pal, alpha) {
        var u = S / 10;
        g2.save();
        if (alpha != null) g2.globalAlpha = alpha;
        g2.translate(cx, cy);
        g2.rotate(dir * Math.PI / 2);
        // 深色描边（让坦克在暗背景上更立体）
        g2.fillStyle = 'rgba(4,8,14,.85)';
        g2.fillRect(-5.2 * u, -5.4 * u, 10.4 * u, 10.8 * u);
        // 履带
        g2.fillStyle = pal.dark;
        g2.fillRect(-5 * u, -4.8 * u, 2.4 * u, 9.6 * u);
        g2.fillRect(2.6 * u, -4.8 * u, 2.4 * u, 9.6 * u);
        // 履带纹路
        g2.fillStyle = pal.body;
        for (var i = -4; i <= 4; i += 2) {
          g2.fillRect(-5 * u, i * u, 2.4 * u, 0.7 * u);
          g2.fillRect(2.6 * u, i * u, 2.4 * u, 0.7 * u);
        }
        // 车体
        g2.fillStyle = pal.body;
        g2.fillRect(-2.6 * u, -4.5 * u, 5.2 * u, 9.1 * u);
        g2.fillStyle = pal.light;
        g2.fillRect(-2.6 * u, -4.5 * u, 5.2 * u, 1.1 * u);
        g2.fillStyle = 'rgba(0,0,0,.28)';
        g2.fillRect(-2.6 * u, 3.6 * u, 5.2 * u, 1 * u);
        // 炮塔
        g2.fillStyle = pal.light;
        g2.fillRect(-2 * u, -2 * u, 4 * u, 4 * u);
        g2.fillStyle = pal.body;
        g2.fillRect(-1.2 * u, -1.2 * u, 2.4 * u, 2.4 * u);
        g2.fillStyle = pal.dark;
        g2.fillRect(-0.6 * u, -0.6 * u, 1.2 * u, 1.2 * u);
        // 炮管（伸到车体前方，指向朝向）
        g2.fillStyle = pal.dark;
        g2.fillRect(-0.5 * u, -5.7 * u, 1 * u, 4.2 * u);
        g2.fillStyle = pal.light;
        g2.fillRect(-0.85 * u, -5.9 * u, 1.7 * u, 1.1 * u);
        g2.restore();
      }

      function drawWater() {
        for (var r = 0; r < G; r++) {
          for (var c = 0; c < G; c++) {
            if (cells[r * G + c] !== WATER) continue;
            var x = c * S, y = r * S;
            ctx.fillStyle = '#0a2540';
            ctx.fillRect(x, y, S, S);
            ctx.fillStyle = 'rgba(30,64,175,.55)';
            ctx.fillRect(x, y + S * 0.1, S, S * 0.8);
            for (var k = 0; k < 3; k++) {
              var yy = y + S * (0.2 + k * 0.28) + Math.sin(time * 2.2 + c * 0.8 + r * 0.5 + k) * S * 0.07;
              ctx.fillStyle = k % 2 ? 'rgba(103,232,249,.55)' : 'rgba(59,130,246,.65)';
              ctx.fillRect(x + S * 0.1, yy, S * 0.8, Math.max(1, S * 0.08));
            }
          }
        }
      }

      function drawBase() {
        var x = BASE_CELL[0] * S, y = BASE_CELL[1] * S;
        if (!baseAlive) {
          ctx.fillStyle = '#111827';
          ctx.fillRect(x + S * 0.06, y + S * 0.1, S * 0.88, S * 0.86);
          ctx.fillStyle = '#374151';
          ctx.fillRect(x + S * 0.12, y + S * 0.55, S * 0.34, S * 0.32);
          ctx.fillRect(x + S * 0.5, y + S * 0.62, S * 0.3, S * 0.25);
          ctx.fillStyle = '#7f1d1d';
          ctx.fillRect(x + S * 0.2, y + S * 0.24, S * 0.6, S * 0.18);
          ctx.fillStyle = 'rgba(239,68,68,.35)';
          ctx.fillRect(x + S * 0.3, y + S * 0.12, S * 0.12, S * 0.7);
          return;
        }
        // 石台
        ctx.fillStyle = '#111827';
        ctx.fillRect(x + S * 0.06, y + S * 0.44, S * 0.88, S * 0.5);
        ctx.fillStyle = '#374151';
        ctx.fillRect(x + S * 0.06, y + S * 0.44, S * 0.88, Math.max(1, S * 0.1));
        // 旗杆
        ctx.fillStyle = '#9ca3af';
        ctx.fillRect(x + S * 0.47, y + S * 0.12, Math.max(1, S * 0.07), S * 0.66);
        // 旗帜
        var wav = Math.sin(time * 4) * S * 0.06;
        ctx.fillStyle = mode === 'versus' ? '#60a5fa' : '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(x + S * 0.54, y + S * 0.15);
        ctx.lineTo(x + S * 0.88 + wav, y + S * 0.27);
        ctx.lineTo(x + S * 0.54, y + S * 0.4);
        ctx.closePath();
        ctx.fill();
      }

      function drawSpawnStar(e) {
        var cx = e.x + S / 2, cy = e.y + S / 2;
        var blink = (Math.sin(time * 14) + 1) / 2;
        ctx.save();
        ctx.globalAlpha = 0.35 + blink * 0.65;
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = Math.max(1.5, S * 0.08);
        var R = S * (0.18 + blink * 0.2);
        ctx.beginPath();
        ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
        ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
        ctx.moveTo(cx - R * 0.7, cy - R * 0.7); ctx.lineTo(cx + R * 0.7, cy + R * 0.7);
        ctx.moveTo(cx + R * 0.7, cy - R * 0.7); ctx.lineTo(cx - R * 0.7, cy + R * 0.7);
        ctx.stroke();
        ctx.restore();
      }

      function drawTanks() {
        var i, t;
        for (i = 0; i < players.length; i++) {
          t = players[i];
          if (!t.alive) continue;
          var alpha = null;
          if (t.invuln > 0 && Math.sin(time * 16) < 0) alpha = 0.45;
          drawTankSprite(ctx, t.x + S / 2, t.y + S / 2, t.dir, PALS[t.pal], alpha);
          if (t.invuln > 0) {
            ctx.strokeStyle = 'rgba(147,197,253,' + (0.35 + 0.35 * Math.sin(time * 12)) + ')';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(t.x + S / 2, t.y + S / 2, S * 0.62, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        for (i = 0; i < enemies.length; i++) {
          t = enemies[i];
          if (t.dead) continue;
          if (t.spawnT > 0) { drawSpawnStar(t); continue; }
          drawTankSprite(ctx, t.x + S / 2, t.y + S / 2, t.dir, PALS[t.pal], null);
        }
      }

      function drawBullets() {
        for (var i = 0; i < bullets.length; i++) {
          var b = bullets[i];
          if (b.dead) continue;
          var r = Math.max(2, S * 0.1);
          var col = b.owner === 'e' ? '#fca5a5' : '#fde68a';
          ctx.fillStyle = b.owner === 'e' ? 'rgba(248,113,113,.22)' : 'rgba(253,230,138,.22)';
          ctx.beginPath();
          ctx.arc(b.x, b.y, r * 2.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(b.x, b.y, r * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      function drawFx() {
        for (var i = 0; i < fx.length; i++) {
          var f = fx[i];
          var k = clamp(f.t / f.life, 0, 1);
          var kk = 1 - k;
          if (f.type === 'boom') {
            ctx.globalAlpha = kk;
            ctx.fillStyle = f.color;
            ctx.beginPath();
            ctx.arc(f.x, f.y, S * (0.16 + k * 0.62) * f.big, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = kk * 0.7;
            ctx.fillStyle = '#fff7ed';
            ctx.beginPath();
            ctx.arc(f.x, f.y, S * (0.08 + k * 0.24) * f.big, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          } else {
            ctx.globalAlpha = kk;
            ctx.fillStyle = f.color;
            var r2 = Math.max(1.5, S * 0.07);
            for (var j = 0; j < 3; j++) {
              var a = (j / 3) * Math.PI * 2 + f.t * 12;
              ctx.fillRect(f.x + Math.cos(a) * k * S * 0.35 - r2 / 2, f.y + Math.sin(a) * k * S * 0.35 - r2 / 2, r2, r2);
            }
            ctx.globalAlpha = 1;
          }
        }
      }

      function drawPaused() {
        ctx.fillStyle = 'rgba(6,9,14,.74)';
        ctx.fillRect(0, 0, BS, BS);
        ctx.fillStyle = '#e6edf3';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 24px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText('已暂停', BS / 2, BS / 2 - 14);
        ctx.fillStyle = '#8b98a5';
        ctx.font = '13px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText('点右上角 ▶ 继续', BS / 2, BS / 2 + 18);
      }

      function draw() {
        if (!ctx || !BS) return;
        if (terrainDirty) buildTerrain();
        ctx.fillStyle = '#0b0f15';
        ctx.fillRect(0, 0, BS, BS);
        ctx.drawImage(terrainCv, 0, 0, BS, BS);
        if (cells) {
          drawWater();
          drawBase();
          drawTanks();
          drawBullets();
          drawFx();
          ctx.drawImage(grassCv, 0, 0, BS, BS);
        }
        if (paused) drawPaused();
      }

      /* ================= 主循环 ================= */
      function update(dt) {
        if (!cells || !players.length) return;
        time += dt;
        updatePlayers(dt);
        updateEnemies(dt);
        stepBullets(dt);
        updateFx(dt);
        updateSpawn(dt);
        checkLevelClear();
      }

      function loop(t) {
        raf = requestAnimationFrame(loop);
        if (!layoutDone) {
          if (!layout()) return;          // 等布局稳定再开
          layoutDone = true;
          lastT = t;
          resetGame();
          draw();
          return;
        }
        var dt = lastT ? (t - lastT) / 1000 : 0.016;
        lastT = t;
        if (!(dt > 0)) dt = 0.016;
        if (dt > 0.05) dt = 0.05;
        var t0 = (window.performance && performance.now) ? performance.now() : 0;
        if (!paused && gstate === 'play') {
          update(dt);
          hudAcc += dt;
          if (hudAcc > 0.25) { hudAcc = 0; syncHud(); }
        }
        draw();
        if (t0) {
          frameMs = (performance.now() - t0);
          if (frameMs > maxFrameMs) maxFrameMs = frameMs;
        }
      }

      /* ================= 输入 ================= */
      function playerFire(idx) {
        if (!S || gstate !== 'play' || paused) return;
        var p = players[idx];
        if (!p || !p.alive) return;
        fireTank(p, 'p' + idx);
      }

      function playerDirStart(idx, d) {
        if (!S || gstate !== 'play' || paused) return;
        var p = players[idx];
        if (!p || !p.alive) return;
        pressed[idx][d] = true;
        lastDir[idx] = d;
        faceTo(p, d);
        p.moving = true;
      }

      function playerDirEnd(idx, d) {
        if (!pressed[idx]) return;
        pressed[idx][d] = false;
        var p = players[idx];
        if (!p) return;
        var still = -1;
        for (var k = 0; k < 4; k++) if (pressed[idx][k]) still = k;
        if (still < 0) {
          p.moving = false;          // 松手就停
        } else if (p.alive) {
          faceTo(p, still);          // 还按着另一个方向 → 继续走那个方向
          p.moving = true;
        }
      }

      function playerStopAll(idx) {
        pressed[idx] = {};
        var p = players[idx];
        if (p) p.moving = false;
      }

      function tapBtn(btn, fn) {
        var pid = null;
        btn.addEventListener('pointerdown', function (ev) {
          if (ev.cancelable) ev.preventDefault();
          pid = ev.pointerId;
          try { btn.setPointerCapture(ev.pointerId); } catch (e) {}
          fn();
        });
        btn.addEventListener('pointerup', function (ev) {
          try { if (pid != null) btn.releasePointerCapture(pid); } catch (e) {}
          if (ev.cancelable) ev.preventDefault();
        });
        btn.addEventListener('click', function (ev) {
          if (ev.cancelable) ev.preventDefault();
          fn();
        });
        btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      }

      var dirBtns = wrap.querySelectorAll('[data-dir]');
      for (var di = 0; di < dirBtns.length; di++) {
        (function (btn) {
          var idx = parseInt(btn.getAttribute('data-p'), 10) || 0;
          var d = parseInt(btn.getAttribute('data-dir'), 10) || 0;
          btn.addEventListener('pointerdown', function (ev) {
            if (ev.cancelable) ev.preventDefault();
            try { btn.setPointerCapture(ev.pointerId); } catch (e) {}
            playerDirStart(idx, d);
          });
          ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach(function (name) {
            btn.addEventListener(name, function (ev) {
              if (ev.cancelable) ev.preventDefault();
              playerDirEnd(idx, d);
            });
          });
          // 键盘/无障碍触发兜底：点一下走一小步后停
          btn.addEventListener('click', function (ev) {
            if (ev.cancelable) ev.preventDefault();
            playerDirStart(idx, d);
            setTimeout(function () { playerDirEnd(idx, d); }, 180);
          });
          btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        })(dirBtns[di]);
      }
      var fireBtns = wrap.querySelectorAll('[data-fire]');
      for (var fi = 0; fi < fireBtns.length; fi++) {
        (function (btn) {
          var idx = parseInt(btn.getAttribute('data-p'), 10) || 0;
          tapBtn(btn, function () { playerFire(idx); });
        })(fireBtns[fi]);
      }

      for (var mi = 0; mi < modeBtns.length; mi++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var m = btn.getAttribute('data-mode');
            if (!m || m === mode) return;
            mode = m;
            try { api.storage.set('mode', mode); } catch (e) {}
            resetGame();
            api.toast(mode === 'solo' ? '单人模式' : mode === 'coop' ? '双人同机 · 左右分区' : '双人对战');
          });
        })(modeBtns[mi]);
      }

      function togglePause() {
        if (gstate !== 'play') return;
        paused = !paused;
        pauseBtn.textContent = paused ? '▶' : '⏸';
        playerStopAll(0); playerStopAll(1);
        if (paused) api.setStatus('已暂停');
        else applyStatus();
      }
      pauseBtn.addEventListener('click', togglePause);
      restartBtn.addEventListener('click', function () {
        resetGame();
        api.toast('重新开始');
      });

      var KEYMAP = {
        ArrowUp: [0, 0], ArrowRight: [0, 1], ArrowDown: [0, 2], ArrowLeft: [0, 3],
        w: [1, 0], W: [1, 0], d: [1, 1], D: [1, 1], s: [1, 2], S: [1, 2], a: [1, 3], A: [1, 3]
      };

      function onKey(e) {
        var k = e.key;
        if (!S) return;
        var m = KEYMAP[k];
        if (m) {
          e.preventDefault();
          if (!e.repeat) playerDirStart(m[0], m[1]);
          return;
        }
        if (k === ' ' || k === 'Spacebar' || k === 'Enter') { e.preventDefault(); if (!e.repeat) playerFire(0); }
        else if (k === 'f' || k === 'F' || k === 'j' || k === 'J') { e.preventDefault(); if (!e.repeat) playerFire(1); }
        else if (k === 'p' || k === 'P' || k === 'Escape') { e.preventDefault(); togglePause(); }
      }

      function onKeyUp(e) {
        var m = KEYMAP[e.key];
        if (!m) return;
        e.preventDefault();
        playerDirEnd(m[0], m[1]);
      }
      document.addEventListener('keydown', onKey);
      document.addEventListener('keyup', onKeyUp);

      function onVisibility() {
        if (document.hidden && gstate === 'play' && !paused) {
          paused = true;
          playerStopAll(0); playerStopAll(1);
          pauseBtn.textContent = '▶';
          api.setStatus('已暂停');
        }
      }
      document.addEventListener('visibilitychange', onVisibility);

      function onResize() {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          resizeTimer = 0;
          layout();
        }, 120);
      }
      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', onResize);
      if (window.ResizeObserver) {
        ro = new ResizeObserver(function () { onResize(); });
        ro.observe(boardWrap);
      }

      /* ================= 调试钩子（自动化测试用，退出时清除） ================= */
      window.__tankDebug = {
        state: function () {
          return {
            mode: mode, level: level, score: score, gstate: gstate,
            bullets: bullets.length,
            shots: shotsFired,
            enemies: enemies.length,
            toSpawn: toSpawn,
            baseAlive: baseAlive,
            bricks: countCells(BRICK), cracks: countCells(CRACK),
            players: players.map(function (p) {
              return { i: p.idx, x: Math.round(p.x), y: Math.round(p.y), dir: p.dir, alive: p.alive, lives: p.lives };
            }),
            cellSize: S,
            frameMs: Math.round(frameMs * 100) / 100,
            maxFrameMs: Math.round(maxFrameMs * 100) / 100
          };
        },
        cell: function (c, r) { return cells ? cells[r * G + c] : -1; },
        enemyPos: function () {
          return enemies.map(function (e) { return [Math.round(e.x), Math.round(e.y), e.spawnT > 0 ? 1 : 0]; });
        }
      };
      function countCells(v) {
        var n = 0;
        if (!cells) return 0;
        for (var i = 0; i < N; i++) if (cells[i] === v) n++;
        return n;
      }

      /* ================= 启动 ================= */
      updateModeUi();
      syncHud();
      if (best) api.setScore('最高 ' + best);
      layout();
      initTimer = setTimeout(function () { layout(); }, 80);
      raf = requestAnimationFrame(loop);

      return {
        destroy: function () {
          if (raf) { cancelAnimationFrame(raf); raf = 0; }
          clearTimers();
          clearTimeout(resizeTimer);
          clearTimeout(initTimer);
          if (ro && ro.disconnect) { try { ro.disconnect(); } catch (e) {} ro = null; }
          window.removeEventListener('resize', onResize);
          window.removeEventListener('orientationchange', onResize);
          document.removeEventListener('keydown', onKey);
          document.removeEventListener('keyup', onKeyUp);
          document.removeEventListener('visibilitychange', onVisibility);
          try { delete window.__tankDebug; } catch (e) { window.__tankDebug = null; }
          try { api.closeOverlays(); } catch (e) {}
          if (style.parentNode) style.parentNode.removeChild(style);
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        }
      };
    }
  });
})();
