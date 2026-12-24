/* 俄罗斯方块 —— 10×20 棋盘，7 种方块，消行加速，触屏大按钮 */
(function () {
  'use strict';

  var COLS = 10, ROWS = 20;
  var TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
  var COLORS = {
    I: '#22d3ee', O: '#fbbf24', T: '#a855f7',
    S: '#22c55e', Z: '#ef4444', J: '#3b82f6', L: '#f97316'
  };
  // 基础形状（旋转由矩阵推导）
  var BASE = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]]
  };

  function rotCW(m) {
    var n = m.length, out = [], y, x;
    for (y = 0; y < n; y++) {
      out.push([]);
      for (x = 0; x < n; x++) out[y].push(m[n - 1 - x][y]);
    }
    return out;
  }

  var ROT = (function () {
    var r = {};
    for (var i = 0; i < TYPES.length; i++) {
      var t = TYPES[i], arr = [BASE[t]], m = BASE[t];
      for (var k = 1; k < 4; k++) { m = rotCW(m); arr.push(m); }
      r[t] = arr;
    }
    return r;
  })();

  var CSS = [
    '.ghT-wrap{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;padding:2px 12px calc(10px + env(safe-area-inset-bottom,0px));}',
    '.ghT-hud{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 2px 6px;}',
    '.ghT-stats{display:flex;gap:14px;}',
    '.ghT-stat{display:flex;flex-direction:column;line-height:1.15;}',
    '.ghT-stat i{font-style:normal;font-size:11px;color:#8b98a5;letter-spacing:.5px;}',
    '.ghT-stat b{font-size:20px;font-weight:700;color:#e6edf3;font-variant-numeric:tabular-nums;}',
    '.ghT-next{display:flex;align-items:center;gap:8px;}',
    '.ghT-next i{font-style:normal;font-size:11px;color:#8b98a5;}',
    '.ghT-next canvas{border-radius:12px;}',
    '.ghT-board{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:4px 0;}',
    '.ghT-board canvas{border:1px solid #263244;border-radius:14px;background:#0b0f15;}',
    '.ghT-pad{flex:0 0 auto;display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding-top:8px;}',
    '.ghT-btn{height:62px;border:1px solid #263244;border-radius:16px;background:linear-gradient(180deg,#222c3c,#1b2330);',
    'color:#e6edf3;font-size:23px;line-height:1;display:flex;flex-direction:column;align-items:center;justify-content:center;',
    'gap:2px;padding:0;touch-action:none;cursor:pointer;-webkit-user-select:none;user-select:none;}',
    '.ghT-btn span{font-size:11px;color:#8b98a5;font-weight:600;letter-spacing:.5px;}',
    '.ghT-btn:active{background:#2b3a50;border-color:#3b82f6;transform:translateY(1px);}',
    '.ghT-mode{flex:0 0 auto;display:flex;align-items:center;gap:2px;padding:3px;border:1px solid #263244;border-radius:999px;background:#141b24;cursor:pointer;touch-action:manipulation;}',
    '.ghT-mode span{font-size:11px;font-weight:700;color:#8b98a5;padding:5px 8px;border-radius:999px;line-height:1;}',
    '.ghT-mode span.on{background:#3b82f6;color:#fff;}',
    '.ghT-duo{display:none;flex:0 0 auto;align-items:center;justify-content:center;gap:10px;padding:0 2px 6px;}',
    '.ghT-wrap.dual .ghT-duo{display:flex;}',
    '.ghT-duo span{font-size:12px;font-weight:700;color:#8b98a5;padding:3px 12px;border-radius:999px;border:1px solid #263244;background:#141b24;font-variant-numeric:tabular-nums;}',
    '.ghT-duo span.p1.on{color:#4ade80;border-color:#4ade80;background:rgba(74,222,128,.12);}',
    '.ghT-duo span.p2.on{color:#fb923c;border-color:#fb923c;background:rgba(251,146,60,.12);}',
    '.ghT-ready{position:absolute;inset:0;z-index:6;display:none;align-items:center;justify-content:center;background:rgba(6,9,14,.86);}',
    '.ghT-wrap.ready .ghT-ready{display:flex;}',
    '.ghT-ready-box{background:#151b24;border:1px solid #273245;border-radius:20px;padding:22px 26px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px;min-width:200px;}',
    '.ghT-ready-box b{font-size:22px;font-weight:700;}',
    '.ghT-ready-box b.p1{color:#4ade80;}',
    '.ghT-ready-box b.p2{color:#fb923c;}',
    '.ghT-ready-box em{font-style:normal;font-size:12px;color:#8b98a5;}',
    '.ghT-ready-box .ghT-go{margin-top:4px;border:none;border-radius:12px;background:#3b82f6;color:#fff;font-size:15px;font-weight:700;padding:10px 28px;cursor:pointer;}'
  ].join('');

  function roundRectPath(ctx, x, y, w, h, r) {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBlock(ctx, px, py, s, color) {
    var pad = Math.max(1, s * 0.055);
    var w = s - pad * 2;
    var r = Math.max(2, w * 0.2);
    ctx.fillStyle = color;
    roundRectPath(ctx, px + pad, py + pad, w, w, r);
    ctx.fill();
    var hi = Math.max(2, w * 0.2);
    ctx.fillStyle = 'rgba(255,255,255,.32)';
    roundRectPath(ctx, px + pad + 1, py + pad + 1, w - 2, hi, r * 0.6);
    ctx.fill();
    var sh = Math.max(2, w * 0.16);
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    roundRectPath(ctx, px + pad + 1, py + pad + w - sh - 1, w - 2, sh, r * 0.6);
    ctx.fill();
  }

  function fitCanvas(cv, w, h) {
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  registerGame({
    id: 'tetris',
    name: '俄罗斯方块',
    icon: '🧱',
    desc: '单人 / 双人轮流',
    order: 1,
    mount: function (root, api) {
      /* ---------------- DOM ---------------- */
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var wrap = document.createElement('div');
      wrap.className = 'ghT-wrap';
      wrap.innerHTML = [
        '<div class="ghT-hud">',
        '  <div class="ghT-stats">',
        '    <div class="ghT-stat"><i>分数</i><b data-k="score">0</b></div>',
        '    <div class="ghT-stat"><i>消行</i><b data-k="lines">0</b></div>',
        '    <div class="ghT-stat"><i>等级</i><b data-k="level">1</b></div>',
        '  </div>',
        '  <button type="button" class="ghT-mode" data-mode="pve" aria-label="切换单人双人">',
        '    <span data-m="pve">单人</span><span data-m="pvp">双人</span>',
        '  </button>',
        '  <div class="ghT-next"><i>下一个</i><canvas></canvas></div>',
        '</div>',
        '<div class="ghT-duo">',
        '  <span class="p1" data-k="p1score">P1 0</span>',
        '  <span class="p2" data-k="p2score">P2 0</span>',
        '</div>',
        '<div class="ghT-board"><canvas></canvas></div>',
        '<div class="ghT-pad">',
        '  <button type="button" class="ghT-btn" data-act="left" aria-label="左移">◀</button>',
        '  <button type="button" class="ghT-btn" data-act="rotate" aria-label="旋转">↻</button>',
        '  <button type="button" class="ghT-btn" data-act="right" aria-label="右移">▶</button>',
        '  <button type="button" class="ghT-btn" data-act="soft" aria-label="软降">▼<span>软降</span></button>',
        '  <button type="button" class="ghT-btn" data-act="hard" aria-label="硬降">⇓<span>硬降</span></button>',
        '  <button type="button" class="ghT-btn" data-act="pause" aria-label="暂停">⏸<span>暂停</span></button>',
        '</div>',
        '<div class="ghT-ready">',
        '  <div class="ghT-ready-box">',
        '    <b data-k="rtitle" class="p1">P1 回合</b>',
        '    <em data-k="rsub">准备开始</em>',
        '    <button type="button" class="ghT-go">开始</button>',
        '  </div>',
        '</div>'
      ].join('');
      root.appendChild(wrap);

      var boardWrap = wrap.querySelector('.ghT-board');
      var boardCv = boardWrap.querySelector('canvas');
      var nextCv = wrap.querySelector('.ghT-next canvas');
      var modeBtn = wrap.querySelector('.ghT-mode');
      var duoP1 = wrap.querySelector('[data-k="p1score"]');
      var duoP2 = wrap.querySelector('[data-k="p2score"]');
      var readyTitle = wrap.querySelector('[data-k="rtitle"]');
      var readySub = wrap.querySelector('[data-k="rsub"]');
      var goBtn = wrap.querySelector('.ghT-go');
      var hud = {
        score: wrap.querySelector('[data-k="score"]'),
        lines: wrap.querySelector('[data-k="lines"]'),
        level: wrap.querySelector('[data-k="level"]')
      };

      /* ---------------- 状态 ---------------- */
      var mode = 'pve';
      var curPlayer = 0;            // 双人：0=P1 1=P2
      var pvpScores = [0, 0];
      var pvpPlaying = false;       // 双人对局进行中（含换人准备阶段）
      var readyTimer = null;
      var board = [];
      var cur = null;
      var nextTypeName = null;
      var bag = [];
      var score = 0, lines = 0, level = 1, interval = 820;
      var running = false, paused = false, over = false;
      var boardW = 0, boardH = 0, cell = 0, ctx = null;
      var raf = 0, lastT = 0, acc = 0, htTimer = 0;
      var holds = [];
      var ro = null;

      function emptyBoard() {
        var b = [], y, x;
        for (y = 0; y < ROWS; y++) {
          b.push([]);
          for (x = 0; x < COLS; x++) b[y].push(0);
        }
        return b;
      }

      function shuffleBag() {
        bag = TYPES.slice();
        for (var i = bag.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var t = bag[i]; bag[i] = bag[j]; bag[j] = t;
        }
      }

      function pullType() {
        if (!bag || !bag.length) shuffleBag();
        return bag.pop();
      }

      function speedFor(lv) { return Math.max(90, 820 - (lv - 1) * 72); }

      function collides(m, px, py) {
        for (var y = 0; y < m.length; y++) {
          for (var x = 0; x < m[y].length; x++) {
            if (!m[y][x]) continue;
            var bx = px + x, by = py + y;
            if (bx < 0 || bx >= COLS || by >= ROWS) return true;
            if (by >= 0 && board[by][bx]) return true;
          }
        }
        return false;
      }

      /* ---------------- 逻辑 ---------------- */
      function updateHud() {
        hud.score.textContent = String(score);
        hud.lines.textContent = String(lines);
        hud.level.textContent = String(level);
        api.setScore(score);
        updateDualHud();
      }

      function updateModeBtn() {
        wrap.classList.toggle('dual', mode === 'pvp');
        modeBtn.setAttribute('data-mode', mode);
        var sp = modeBtn.querySelectorAll('span');
        for (var i = 0; i < sp.length; i++) {
          sp[i].classList.toggle('on', sp[i].getAttribute('data-m') === mode);
        }
      }

      function updateDualHud() {
        duoP1.textContent = 'P1 ' + pvpScores[0];
        duoP2.textContent = 'P2 ' + pvpScores[1];
        duoP1.classList.toggle('on', mode === 'pvp' && pvpPlaying && curPlayer === 0);
        duoP2.classList.toggle('on', mode === 'pvp' && pvpPlaying && curPlayer === 1);
      }

      function stopReady() {
        if (readyTimer) { clearTimeout(readyTimer); readyTimer = null; }
        wrap.classList.remove('ready');
      }

      function showReady(idx) {
        var isP1 = idx === 0;
        readyTitle.textContent = isP1 ? 'P1 回合' : 'P2 回合';
        readyTitle.className = isP1 ? 'p1' : 'p2';
        readySub.textContent = isP1 ? '准备开始' : '换人准备';
        goBtn.textContent = '开始';
        wrap.classList.add('ready');
        api.setStatus((isP1 ? 'P1' : 'P2') + ' 回合 · 准备中');
        updateDualHud();
        readyTimer = setTimeout(function () {
          readyTimer = null;
          startPlay();
        }, isP1 ? 1200 : 1600);
      }

      function beginRound(idx) {
        stopReady();
        curPlayer = idx;
        pvpPlaying = true;
        running = false; paused = false; over = false;
        board = emptyBoard();
        bag = [];
        score = 0; lines = 0; level = 1; interval = speedFor(1);
        cur = null; nextTypeName = null;
        acc = 0;
        api.setScore(0);
        updateHud();
        draw();
        drawPreview();
        showReady(idx);
      }

      function startPlay() {
        if (mode !== 'pvp') return;
        stopReady();
        running = true; paused = false; over = false;
        acc = 0;
        nextTypeName = pullType();
        spawn();
        if (over) return;
        var label = (curPlayer === 0 ? 'P1' : 'P2');
        api.setStatus(label + ' 回合 · 分数 ' + score);
        updateHud();
        draw();
      }

      function startDual() {
        try { api.closeOverlays(); } catch (e) {}
        pvpScores = [0, 0];
        pvpPlaying = true;
        beginRound(0);
        api.toast('双人轮流 · P1 先玩');
      }

      function finishDual() {
        pvpPlaying = false;
        var s1 = pvpScores[0], s2 = pvpScores[1];
        var title = s1 > s2 ? 'P1 胜' : (s2 > s1 ? 'P2 胜' : '平局');
        api.setStatus('双人结束 · P1 ' + s1 + ' : P2 ' + s2 + ' · ' + title);
        api.setScore(s1 + ' : ' + s2);
        api.vibrate(120);
        updateDualHud();
        api.showResult(title, 'P1 ' + s1 + ' : P2 ' + s2 + ' → ' + title, [
          { label: '再来一局', primary: true, onClick: function () { startDual(); } },
          { label: '返回', onClick: function () { api.back(); } }
        ]);
      }

      function setMode(m) {
        m = m === 'pvp' ? 'pvp' : 'pve';
        if (m === mode) return;
        mode = m;
        try { api.storage.set('mode', mode); } catch (e) {}
        stopReady();
        try { api.closeOverlays(); } catch (e) {}
        pvpPlaying = false;
        updateModeBtn();
        if (mode === 'pvp') {
          startDual();
        } else {
          api.toast('单人模式');
          reset();
        }
      }

      function spawn() {
        var type = nextTypeName || pullType();
        nextTypeName = pullType();
        var m = ROT[type][0];
        cur = {
          type: type, rot: 0, m: m,
          x: Math.floor((COLS - m.length) / 2),
          y: 0
        };
        acc = 0;
        drawPreview();
        if (collides(cur.m, cur.x, cur.y)) {
          cur = null;
          running = false;
          over = true;
          gameOver();
        }
      }

      function reset() {
        if (mode === 'pvp') { startDual(); return; }
        try { api.closeOverlays(); } catch (e) {}
        board = emptyBoard();
        bag = [];
        score = 0; lines = 0; level = 1; interval = speedFor(1);
        running = true; paused = false; over = false;
        cur = null;
        nextTypeName = pullType();
        spawn();
        updateHud();
        api.setStatus('← → 移动 · ↻ 旋转 · 硬降到底');
        draw();
      }

      function move(dx) {
        if (!running || paused || !cur) return;
        if (!collides(cur.m, cur.x + dx, cur.y)) {
          cur.x += dx;
          draw();
        }
      }

      function softDrop() {
        if (!running || paused || !cur) return;
        if (!collides(cur.m, cur.x, cur.y + 1)) {
          cur.y += 1;
          acc = 0;
          draw();
        } else {
          lockPiece();
        }
      }

      function hardDrop() {
        if (!running || paused || !cur) return;
        var d = 0;
        while (!collides(cur.m, cur.x, cur.y + 1)) { cur.y += 1; d += 1; }
        if (d > 0) api.vibrate(10);
        lockPiece();
      }

      function rotateCur() {
        if (!running || paused || !cur) return;
        var nr = (cur.rot + 1) % 4;
        var m = ROT[cur.type][nr];
        var kicks = [0, -1, 1, -2, 2];
        for (var i = 0; i < kicks.length; i++) {
          if (!collides(m, cur.x + kicks[i], cur.y)) {
            cur.rot = nr; cur.m = m; cur.x += kicks[i];
            draw();
            return;
          }
        }
        // 贴地时允许上抬一格旋转
        if (!collides(m, cur.x, cur.y - 1)) {
          cur.rot = nr; cur.m = m; cur.y -= 1;
          draw();
        }
      }

      function clearLines() {
        var n = 0, y, x, full;
        for (y = ROWS - 1; y >= 0; y--) {
          full = true;
          for (x = 0; x < COLS; x++) {
            if (!board[y][x]) { full = false; break; }
          }
          if (full) {
            board.splice(y, 1);
            var row = [], k;
            for (k = 0; k < COLS; k++) row.push(0);
            board.unshift(row);
            n += 1;
            y += 1;   // 下移后同一位置再检查一遍
          }
        }
        return n;
      }

      function lockPiece() {
        if (!cur) return;
        var m = cur.m, x, y, bx, by, topOut = false;
        for (y = 0; y < m.length; y++) {
          for (x = 0; x < m[y].length; x++) {
            if (!m[y][x]) continue;
            by = cur.y + y;
            bx = cur.x + x;
            if (by < 0) { topOut = true; continue; }
            if (by < ROWS && bx >= 0 && bx < COLS) board[by][bx] = cur.type;
          }
        }
        var cleared = clearLines();
        cur = null;
        if (cleared > 0) {
          score += [0, 100, 300, 500, 800][cleared] || 0;
          lines += cleared;
          var lv = Math.floor(lines / 10) + 1;
          if (lv > level) {
            level = lv;
            interval = speedFor(level);
            api.toast('等级 ' + level + ' · 加速');
            api.vibrate(20);
          }
          updateHud();
        }
        if (topOut) {
          running = false;
          over = true;
          gameOver();
          return;
        }
        spawn();
        draw();
      }

      function dropOnce() {
        if (!cur) return;
        if (!collides(cur.m, cur.x, cur.y + 1)) cur.y += 1;
        else lockPiece();
      }

      /* ---------------- 绘制 ---------------- */
      function drawPreview() {
        if (!nextCv) return;
        var pctx = fitCanvas(nextCv, 58, 58);
        pctx.clearRect(0, 0, 58, 58);
        pctx.fillStyle = 'rgba(255,255,255,.045)';
        roundRectPath(pctx, 0, 0, 58, 58, 12);
        pctx.fill();
        if (!nextTypeName) return;
        var m = ROT[nextTypeName][0];
        var minX = 99, maxX = -1, minY = 99, maxY = -1, x, y;
        for (y = 0; y < m.length; y++) {
          for (x = 0; x < m[y].length; x++) {
            if (!m[y][x]) continue;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
        var w = maxX - minX + 1, h = maxY - minY + 1;
        var s = Math.floor(Math.min(50 / w, 50 / h, 16));
        var ox = (58 - w * s) / 2, oy = (58 - h * s) / 2;
        for (y = minY; y <= maxY; y++) {
          for (x = minX; x <= maxX; x++) {
            if (!m[y][x]) continue;
            drawBlock(pctx, ox + (x - minX) * s, oy + (y - minY) * s, s, COLORS[nextTypeName]);
          }
        }
      }

      function draw() {
        if (!ctx || !boardW) return;
        var s = cell, x, y, i, p;
        ctx.clearRect(0, 0, boardW, boardH);
        ctx.fillStyle = '#0b0f15';
        ctx.fillRect(0, 0, boardW, boardH);

        ctx.strokeStyle = 'rgba(255,255,255,.05)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (i = 1; i < COLS; i++) {
          p = Math.round(i * s) + 0.5;
          ctx.moveTo(p, 0);
          ctx.lineTo(p, boardH);
        }
        for (i = 1; i < ROWS; i++) {
          p = Math.round(i * s) + 0.5;
          ctx.moveTo(0, p);
          ctx.lineTo(boardW, p);
        }
        ctx.stroke();

        for (y = 0; y < ROWS; y++) {
          for (x = 0; x < COLS; x++) {
            if (board[y][x]) drawBlock(ctx, x * s, y * s, s, COLORS[board[y][x]]);
          }
        }
        if (!cur) return;

        // 落点虚影
        var gy = cur.y;
        while (!collides(cur.m, cur.x, gy + 1)) gy += 1;
        if (gy !== cur.y) {
          ctx.save();
          ctx.globalAlpha = 0.2;
          for (y = 0; y < cur.m.length; y++) {
            for (x = 0; x < cur.m[y].length; x++) {
              if (!cur.m[y][x]) continue;
              var ty = gy + y;
              if (ty < 0) continue;
              ctx.fillStyle = COLORS[cur.type];
              roundRectPath(ctx, (cur.x + x) * s + s * 0.2, ty * s + s * 0.2, s * 0.6, s * 0.6, s * 0.16);
              ctx.fill();
            }
          }
          ctx.restore();
        }
        // 当前方块
        for (y = 0; y < cur.m.length; y++) {
          for (x = 0; x < cur.m[y].length; x++) {
            if (!cur.m[y][x]) continue;
            var by = cur.y + y;
            if (by < 0) continue;
            drawBlock(ctx, (cur.x + x) * s, by * s, s, COLORS[cur.type]);
          }
        }
      }

      /* ---------------- 尺寸 ---------------- */
      function layout() {
        var aw = boardWrap.clientWidth - 8;
        var ah = boardWrap.clientHeight - 8;
        if (!(aw > 40) || !(ah > 40)) { aw = 300; ah = 600; }
        var c = Math.floor(Math.min(aw / COLS, ah / ROWS));
        c = Math.max(10, c);
        cell = c;
        boardW = c * COLS;
        boardH = c * ROWS;
        ctx = fitCanvas(boardCv, boardW, boardH);
        draw();
      }

      /* ---------------- 暂停 / 结算 ---------------- */
      function pause() {
        if (!running || paused || over) return;
        paused = true;
        api.setStatus('已暂停');
        var text = mode === 'pvp'
          ? (curPlayer === 0 ? 'P1' : 'P2') + ' 回合 · 分数 ' + score
          : '分数 ' + score + ' · 等级 ' + level + ' · 消行 ' + lines;
        api.showResult('已暂停', text, [
          { label: '继续', primary: true, onClick: resume },
          { label: '重开', onClick: function () { reset(); } },
          { label: '返回', onClick: function () { api.back(); } }
        ]);
      }

      function resume() {
        paused = false;
        acc = 0;
        try { api.closeOverlays(); } catch (e) {}
        api.setStatus(mode === 'pvp'
          ? (curPlayer === 0 ? 'P1' : 'P2') + ' 回合 · 分数 ' + score
          : '← → 移动 · ↻ 旋转 · 硬降到底');
        draw();
      }

      function togglePause() {
        if (over) return;
        if (paused) resume();
        else pause();
      }

      function gameOver() {
        running = false;
        over = true;
        paused = false;
        if (mode === 'pvp') {
          pvpScores[curPlayer] = score;
          updateDualHud();
          updateHud();
          api.setStatus((curPlayer === 0 ? 'P1' : 'P2') + ' 结束 · ' + score + ' 分');
          api.vibrate(120);
          draw();
          if (curPlayer === 0) {
            beginRound(1);
          } else {
            finishDual();
          }
          return;
        }
        var isNew = false;
        try { isNew = api.submitScore(score); } catch (e) {}
        var best = 0;
        try { best = api.bestScore(); } catch (e) {}
        api.setStatus('游戏结束 · 得分 ' + score);
        api.vibrate(120);
        api.showResult(isNew ? '新纪录！' : '游戏结束',
          '分数 ' + score + ' · 消行 ' + lines + ' · 等级 ' + level + ' ｜ 最高分 ' + best,
          [
            { label: '再来一局', primary: true, onClick: function () { reset(); } },
            { label: '返回', onClick: function () { api.back(); } }
          ]);
      }

      /* ---------------- 输入 ---------------- */
      function act(name) {
        if (name === 'left') move(-1);
        else if (name === 'right') move(1);
        else if (name === 'rotate') rotateCur();
        else if (name === 'soft') softDrop();
        else if (name === 'hard') hardDrop();
        else if (name === 'pause') togglePause();
      }

      // 按住连续触发
      function bindHold(btn, name, hold) {
        var t1 = null, t2 = null, on = false;
        function down(e) {
          if (e && e.preventDefault) e.preventDefault();
          if (on) return;
          on = true;
          act(name);
          if (!hold) { on = false; return; }
          t1 = setTimeout(function () {
            t2 = setInterval(function () { act(name); }, 65);
          }, 170);
        }
        function up(e) {
          if (e && e.preventDefault) e.preventDefault();
          on = false;
          if (t1) { clearTimeout(t1); t1 = null; }
          if (t2) { clearInterval(t2); t2 = null; }
        }
        btn.addEventListener('pointerdown', down);
        btn.addEventListener('pointerup', up);
        btn.addEventListener('pointercancel', up);
        btn.addEventListener('pointerleave', up);
        btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        return { up: up };
      }

      var btnEls = Array.prototype.slice.call(wrap.querySelectorAll('.ghT-btn'));
      for (var bi = 0; bi < btnEls.length; bi++) {
        var nm = btnEls[bi].getAttribute('data-act');
        var hold = (nm === 'left' || nm === 'right' || nm === 'soft');
        holds.push(bindHold(btnEls[bi], nm, hold));
      }

      // 单人 / 双人 切换
      modeBtn.addEventListener('click', function (e) {
        if (e && e.preventDefault) e.preventDefault();
        setMode(mode === 'pvp' ? 'pve' : 'pvp');
      });
      modeBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });

      // 换人准备弹层的「开始」按钮
      goBtn.addEventListener('click', function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if (wrap.classList.contains('ready')) startPlay();
      });
      goBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });

      // 棋盘手势：横向拖动移动，向下拖动软降，轻点旋转
      var sw = { down: false, x: 0, y: 0, moved: 0, t: 0 };
      function onCanvasDown(e) {
        if (!running || paused) return;
        e.preventDefault();
        sw.down = true;
        sw.x = e.clientX;
        sw.y = e.clientY;
        sw.moved = 0;
        sw.t = Date.now();
        try { boardCv.setPointerCapture(e.pointerId); } catch (err) {}
      }
      function onCanvasMove(e) {
        if (!sw.down || !cur) return;
        e.preventDefault();
        var dx = e.clientX - sw.x, dy = e.clientY - sw.y;
        var stepPx = Math.max(16, cell * 0.8);
        if (Math.abs(dx) >= stepPx) {
          move(dx > 0 ? 1 : -1);
          sw.x += dx > 0 ? stepPx : -stepPx;
          sw.moved += stepPx;
        }
        if (dy >= stepPx) {
          softDrop();
          sw.y += stepPx;
          sw.moved += stepPx;
        }
      }
      function onCanvasUp(e) {
        if (!sw.down) return;
        sw.down = false;
        if (e && e.preventDefault) e.preventDefault();
        var quick = Date.now() - sw.t < 400;
        if (sw.moved < 10 && quick && cur) rotateCur();
        try { boardCv.releasePointerCapture(e.pointerId); } catch (err) {}
      }
      boardCv.addEventListener('pointerdown', onCanvasDown);
      boardCv.addEventListener('pointermove', onCanvasMove);
      boardCv.addEventListener('pointerup', onCanvasUp);
      boardCv.addEventListener('pointercancel', onCanvasUp);

      function onKey(e) {
        var k = e.key;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); move(-1); }
        else if (k === 'ArrowRight' || k === 'd' || k === 'D') { e.preventDefault(); move(1); }
        else if (k === 'ArrowUp' || k === 'w' || k === 'W') { e.preventDefault(); rotateCur(); }
        else if (k === 'ArrowDown' || k === 's' || k === 'S') { e.preventDefault(); softDrop(); }
        else if (k === ' ' || k === 'Enter') { e.preventDefault(); hardDrop(); }
        else if (k === 'p' || k === 'P' || k === 'Escape') { e.preventDefault(); togglePause(); }
      }
      document.addEventListener('keydown', onKey);

      function onVisibility() {
        if (document.hidden && running && !paused && !over) pause();
      }
      document.addEventListener('visibilitychange', onVisibility);

      /* ---------------- 主循环 ---------------- */
      function loop(t) {
        raf = requestAnimationFrame(loop);
        if (!lastT) { lastT = t; return; }
        var dt = t - lastT;
        lastT = t;
        if (!(dt > 0)) dt = 0;
        if (dt > 200) dt = 200;
        if (!running || paused) return;
        acc += dt;
        var guard = 0;
        while (acc >= interval && guard < 6) {
          acc -= interval;
          guard += 1;
          dropOnce();
          if (!running) return;
        }
        draw();
      }


      /* ---------------- 启动 / 销毁 ---------------- */
      if (window.ResizeObserver) {
        ro = new ResizeObserver(function () { layout(); });
        ro.observe(boardWrap);
      }
      window.addEventListener('resize', layout);
      window.addEventListener('orientationchange', layout);

      try { mode = api.storage.get('mode', 'pve') === 'pvp' ? 'pvp' : 'pve'; } catch (e) { mode = 'pve'; }
      updateModeBtn();
      reset();
      layout();
      htTimer = setTimeout(layout, 80);
      raf = requestAnimationFrame(loop);

      return {
        destroy: function () {
          running = false;
          paused = true;
          stopReady();
          if (raf) { cancelAnimationFrame(raf); raf = 0; }
          if (htTimer) { clearTimeout(htTimer); htTimer = 0; }
          if (ro && ro.disconnect) { try { ro.disconnect(); } catch (e) {} ro = null; }
          window.removeEventListener('resize', layout);
          window.removeEventListener('orientationchange', layout);
          document.removeEventListener('keydown', onKey);
          document.removeEventListener('visibilitychange', onVisibility);
          for (var i = 0; i < holds.length; i++) { try { holds[i].up(); } catch (e) {} }
          holds = [];
          try { api.closeOverlays(); } catch (e) {}
          if (style.parentNode) style.parentNode.removeChild(style);
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        }
      };
    }
  });
})();
