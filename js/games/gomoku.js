/* 五子棋 · 15×15 人机对战
 * AI：alpha-beta 搜索（迭代加深，默认 4 层）+ 线棋型评估（活四/冲四/活三/眠三/双三）
 *     候选点限制在已有棋子周围 2 格，按攻防价值排序取前 12~16 个，单步 ≤ 300ms
 */
(function (global) {
  'use strict';

  var N = 15, SIZE = N * N;
  var BLACK = 1, WHITE = 2;
  var WIN_SCORE = 100000000;
  // 6 格滑窗棋型分：下标 = 窗内己方子数（不含对方子、含空位）
  var SHAPE = [0, 12, 150, 1800, 22000, 60000];
  var DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

  /* ================= 纯逻辑核心（无 DOM，可单测） ================= */
  function createCore() {
    var board = new Uint8Array(SIZE);
    var near = new Uint8Array(SIZE);          // 周围 2 格内棋子数
    var lines = [], cellLines = [], lineScore = [];
    var tot = [0, 0];                          // tot[0]=黑总分 tot[1]=白总分
    var deadline = 0, aborted = false, nodes = 0;

    /* ---- 建立全部长度 ≥5 的线（行/列/两斜），用于增量评估 ---- */
    (function buildLines() {
      for (var d = 0; d < 4; d++) {
        var dx = DIRS[d][0], dy = DIRS[d][1];
        for (var y = 0; y < N; y++) {
          for (var x = 0; x < N; x++) {
            var px = x - dx, py = y - dy;
            if (px >= 0 && px < N && py >= 0 && py < N) continue; // 不是线的起点
            var cells = [], cx = x, cy = y;
            while (cx >= 0 && cx < N && cy >= 0 && cy < N) {
              cells.push(cy * N + cx);
              cx += dx; cy += dy;
            }
            if (cells.length < 5) continue;
            var lid = lines.length;
            lines.push(cells);
            for (var k = 0; k < cells.length; k++) {
              var c = cells[k];
              (cellLines[c] || (cellLines[c] = [])).push(lid);
            }
          }
        }
      }
      for (var i = 0; i < lines.length; i++) lineScore.push([0, 0]);
    })();

    /* ---- 单条线的棋型分 ---- */
    function scoreLine(cells, p) {
      var n = cells.length, s = 0, i, k, cm, ok, v, opp = p === 1 ? 2 : 1;
      if (n >= 5) {
        for (i = 0; i + 5 <= n; i++) {
          cm = 0; ok = true;
          for (k = 0; k < 5; k++) {
            v = board[cells[i + k]];
            if (v === opp) { ok = false; break; }
            if (v === p) cm++;
          }
          if (ok && cm === 5) return WIN_SCORE; // 已经五连
        }
      }
      for (i = 0; i + 6 <= n; i++) {
        cm = 0; ok = true;
        for (k = 0; k < 6; k++) {
          v = board[cells[i + k]];
          if (v === opp) { ok = false; break; }
          if (v === p) cm++;
        }
        if (ok) s += SHAPE[cm];
      }
      return s;
    }

    function recompute(idx) {
      var ls = cellLines[idx];
      if (!ls) return;
      for (var i = 0; i < ls.length; i++) {
        var lid = ls[i], cells = lines[lid];
        var a = scoreLine(cells, 1), b = scoreLine(cells, 2);
        tot[0] += a - lineScore[lid][0];
        tot[1] += b - lineScore[lid][1];
        lineScore[lid][0] = a;
        lineScore[lid][1] = b;
      }
    }

    function touchNear(idx, delta) {
      var x = idx % N, y = (idx / N) | 0;
      for (var dy = -2; dy <= 2; dy++) {
        var ny = y + dy;
        if (ny < 0 || ny >= N) continue;
        for (var dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue;
          var nx = x + dx;
          if (nx < 0 || nx >= N) continue;
          near[ny * N + nx] += delta;
        }
      }
    }

    function place(idx, p) {
      if (idx < 0 || idx >= SIZE || board[idx] !== 0) return false;
      board[idx] = p;
      recompute(idx);
      touchNear(idx, 1);
      return true;
    }

    function remove(idx) {
      if (idx < 0 || idx >= SIZE || board[idx] === 0) return;
      board[idx] = 0;
      recompute(idx);
      touchNear(idx, -1);
    }

    function isWinAt(idx) {
      var p = board[idx];
      if (!p) return false;
      var x = idx % N, y = (idx / N) | 0;
      for (var d = 0; d < 4; d++) {
        var dx = DIRS[d][0], dy = DIRS[d][1];
        var cnt = 0, s, cx, cy;
        for (s = -1; s <= 1; s += 2) {
          cx = x + dx * s; cy = y + dy * s;
          while (cx >= 0 && cx < N && cy >= 0 && cy < N && board[cy * N + cx] === p) {
            cnt++; cx += dx * s; cy += dy * s;
          }
        }
        if (cnt + 1 >= 5) return true;
      }
      return false;
    }

    function isFull() {
      for (var i = 0; i < SIZE; i++) if (board[i] === 0) return false;
      return true;
    }

    /* ---- 从某方视角做静态评估（白方减黑方，带一点防守权重） ---- */
    function evalFor(side) {
      var whiteAdv = tot[1] - tot[0] * 1.06;
      return side === WHITE ? whiteAdv : -whiteAdv;
    }

    function cellAt(x, y) {
      if (x < 0 || x >= N || y < 0 || y >= N) return 3;
      return board[y * N + x];
    }

    /* ---- 单点快速棋型价值（用于候选排序） ---- */
    function quickPoint(x, y, p) {
      var total = 0;
      for (var d = 0; d < 4; d++) {
        var dx = DIRS[d][0], dy = DIRS[d][1];
        var f = 0, b = 0, fo = 0, bo = 0, fg = 0, bg = 0, s, v;
        for (s = 1; s <= 4; s++) {
          if (cellAt(x + dx * s, y + dy * s) !== p) break;
          f++;
        }
        v = cellAt(x + dx * (f + 1), y + dy * (f + 1));
        if (v === 0) {
          fo = 1;
          if (f < 4 && cellAt(x + dx * (f + 2), y + dy * (f + 2)) === p) {
            for (s = f + 2; s <= f + 7 && cellAt(x + dx * s, y + dy * s) === p; s++) fg++;
          }
        }
        for (s = 1; s <= 4; s++) {
          if (cellAt(x - dx * s, y - dy * s) !== p) break;
          b++;
        }
        v = cellAt(x - dx * (b + 1), y - dy * (b + 1));
        if (v === 0) {
          bo = 1;
          if (b < 4 && cellAt(x - dx * (b + 2), y - dy * (b + 2)) === p) {
            for (s = b + 2; s <= b + 7 && cellAt(x - dx * s, y - dy * s) === p; s++) bg++;
          }
        }
        var run = 1 + f + b, open = fo + bo, gap = fg + bg;
        if (run >= 5) total += 120000;
        else if (run === 4) total += open >= 2 ? 60000 : 12000;
        else if (run === 3) total += open >= 2 ? 6000 : 1200;
        else if (run === 2) total += open >= 2 ? 700 : 120;
        else total += open >= 2 ? 30 : 6;
        if (run + gap >= 5) total += 9000;
        else if (run + gap === 4) total += 900;
      }
      return total;
    }

    /* ---- 候选点：已有棋子周围 2 格内，按攻防价值排序 ---- */
    function genCandidates(side, limit) {
      var opp = 3 - side;
      var list = [];
      for (var i = 0; i < SIZE; i++) {
        if (board[i] !== 0 || near[i] === 0) continue;
        var x = i % N, y = (i / N) | 0;
        var sc = quickPoint(x, y, side) + quickPoint(x, y, opp) * 0.85;
        list.push([i, sc]);
      }
      if (list.length === 0) return [112]; // 空盘先占天元
      list.sort(function (a, b) { return b[1] - a[1]; });
      if (limit && list.length > limit) list.length = limit;
      var out = new Array(list.length);
      for (var k = 0; k < list.length; k++) out[k] = list[k][0];
      return out;
    }

    /* ---- 一步成五：优先自己赢，其次堵对方 ---- */
    function findWin(p) {
      for (var i = 0; i < SIZE; i++) {
        if (board[i] !== 0 || near[i] === 0) continue;
        board[i] = p;
        recompute(i);
        touchNear(i, 1);
        var w = isWinAt(i);
        board[i] = 0;
        recompute(i);
        touchNear(i, -1);
        if (w) return i;
      }
      return -1;
    }

    /* ---- negamax + alpha-beta ---- */
    function negamax(side, depth, alpha, beta, ply) {
      if (aborted) return 0;
      nodes++;
      if ((nodes & 63) === 0 && Date.now() > deadline) { aborted = true; return 0; }
      if (depth <= 0) return evalFor(side);
      var width = depth >= 3 ? 12 : (depth === 2 ? 10 : 8);
      var cands = genCandidates(side, width);
      var best = -WIN_SCORE * 2, opp = 3 - side;
      for (var i = 0; i < cands.length; i++) {
        var mv = cands[i];
        place(mv, side);
        var sc;
        if (isWinAt(mv)) sc = WIN_SCORE - (10 + ply);
        else sc = -negamax(opp, depth - 1, -beta, -alpha, ply + 1);
        remove(mv);
        if (aborted) return 0;
        if (sc > best) {
          best = sc;
          if (sc > alpha) alpha = sc;
        }
        if (alpha >= beta) break;
      }
      return best;
    }

    /* ---- 主搜索：迭代加深（2/4/6 层），总耗时受 budget 控制 ---- */
    function think(side, budget) {
      budget = budget || 270;
      var opp = 3 - side;
      var winMove = findWin(side);
      if (winMove >= 0) return winMove;          // 自己能成五
      var blockMove = findWin(opp);
      if (blockMove >= 0) return blockMove;      // 对方能成五，必须堵

      var t0 = Date.now();
      deadline = t0 + budget;
      aborted = false;
      nodes = 0;
      var order = genCandidates(side, 14);
      if (order.length === 0) return 112;
      var bestMove = order[0];
      var bestScore = -WIN_SCORE * 2;
      var levels = [2, 4, 6];

      for (var li = 0; li < levels.length; li++) {
        var depth = levels[li];
        if (li > 0 && Date.now() - t0 > budget * 0.45) break;
        var alpha = -WIN_SCORE * 2, localBest = -WIN_SCORE * 2, localMove = -1;
        for (var i = 0; i < order.length; i++) {
          var mv = order[i];
          place(mv, side);
          var sc;
          if (isWinAt(mv)) sc = WIN_SCORE - 10;
          else sc = -negamax(opp, depth - 1, -WIN_SCORE * 2, -alpha, 1);
          remove(mv);
          if (aborted) break;
          if (sc > localBest) { localBest = sc; localMove = mv; }
          if (sc > alpha) alpha = sc;
        }
        if (!aborted && localMove >= 0) {
          bestMove = localMove;
          bestScore = localBest;
          var pos = order.indexOf(bestMove);
          if (pos > 0) { order.splice(pos, 1); order.unshift(bestMove); }
        }
        if (aborted) break;
        if (bestScore >= WIN_SCORE - 10000) break; // 已算出必胜
        if (li === levels.length - 2 && Date.now() - t0 > budget * 0.55) break;
      }
      return bestMove;
    }

    return {
      board: board,
      place: place,
      remove: remove,
      isWinAt: isWinAt,
      isFull: isFull,
      think: think,
      stats: function () { return { nodes: nodes }; }
    };
  }

  /* ================= 页面样式 ================= */
  var CSS = [
    '.ghG-wrap{display:flex;flex-direction:column;height:100%;min-height:0;}',
    '.ghG-hud{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 16px 6px;font-size:12px;color:#8b98a5;}',
    '.ghG-side{display:flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;}',
    '.ghG-side.on{color:#e6edf3;font-weight:600;background:#1b2330;}',
    '.ghG-mode{flex:0 0 auto;padding:5px 11px;border-radius:999px;border:1px solid #2b3543;background:#161b22;color:#9fb0c0;font-size:12px;line-height:1.15;font-family:inherit;cursor:pointer;}',
    '.ghG-mode.on{background:#1d4ed8;border-color:#3b82f6;color:#fff;font-weight:600;}',
    '.ghG-dot{width:12px;height:12px;border-radius:50%;display:inline-block;flex:0 0 auto;}',
    '.ghG-dot.b{background:radial-gradient(circle at 32% 30%,#7a7a7a,#0a0a0a);}',
    '.ghG-dot.w{background:radial-gradient(circle at 32% 30%,#ffffff,#c2ccd6);border:1px solid #8a98a6;}',
    '.ghG-meta{font-variant-numeric:tabular-nums;}',
    '.ghG-board{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:4px 10px 0;}',
    '.ghG-board canvas{border-radius:14px;box-shadow:0 10px 28px rgba(0,0,0,.45);touch-action:none;display:block;}',
    '.ghG-bar{flex:0 0 auto;display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));}',
    '.ghG-bar .btn{flex:1;font-size:14px;padding:11px 4px;white-space:nowrap;}',
    '.ghG-bar .btn.on{background:#1d4ed8;color:#fff;}'
  ].join('');

  /* ================= 注册游戏 ================= */
  registerGame({
    id: 'gomoku',
    name: '五子棋',
    icon: '⚫',
    desc: '15×15 · 人机 / 双人',
    order: 3,
    mount: function (root, api) {
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var wrap = document.createElement('div');
      wrap.className = 'ghG-wrap';
      wrap.innerHTML = [
        '<div class="ghG-hud">',
        '  <span class="ghG-side" data-k="you"><i class="ghG-dot b"></i>你</span>',
        '  <span class="ghG-meta" data-k="info">第 0 手</span>',
        '  <button type="button" class="ghG-mode" data-act="mode">双人</button>',
        '  <span class="ghG-side" data-k="ai"><i class="ghG-dot w"></i>AI</span>',
        '</div>',
        '<div class="ghG-board"><canvas></canvas></div>',
        '<div class="ghG-bar">',
        '  <button type="button" class="btn ghost" data-act="undo">悔棋</button>',
        '  <button type="button" class="btn ghost" data-act="new">重新开始</button>',
        '  <button type="button" class="btn ghost" data-act="swap">我执黑 · 先手</button>',
        '</div>'
      ].join('');
      root.appendChild(wrap);

      var boardWrap = wrap.querySelector('.ghG-board');
      var cvs = boardWrap.querySelector('canvas');
      var hudYou = wrap.querySelector('[data-k="you"]');
      var hudAi = wrap.querySelector('[data-k="ai"]');
      var hudInfo = wrap.querySelector('[data-k="info"]');
      var btnUndo = wrap.querySelector('[data-act="undo"]');
      var btnNew = wrap.querySelector('[data-act="new"]');
      var btnSwap = wrap.querySelector('[data-act="swap"]');
      var btnMode = wrap.querySelector('[data-act="mode"]');

      /* ---------------- 状态 ---------------- */
      var core = createCore();
      var human = api.storage.get('humanColor', BLACK) === WHITE ? WHITE : BLACK;
      var ai = 3 - human;
      var mode = api.storage.get('mode', 'pve') === 'pvp' ? 'pvp' : 'pve';   // 'pve' 人机 / 'pvp' 双人同机
      var moves = [];                 // [{idx, side}]
      var lastIdx = -1;
      var over = false, thinking = false, destroyed = false, timer = null;
      var record = api.storage.get('record', { win: 0, lose: 0, draw: 0 }) || { win: 0, lose: 0, draw: 0 };
      var geo = { size: 0, pad: 0, cell: 0 };
      var dpr = Math.min(global.devicePixelRatio || 1, 3);

      /* ---- 当前该谁落子：黑先，按手数奇偶判断（两种模式通用） ---- */
      function turnSide() { return moves.length % 2 === 0 ? BLACK : WHITE; }
      function sideName(s) { return s === BLACK ? '黑方' : '白方'; }
      function turnText() {
        if (mode === 'pvp') return '轮到' + sideName(turnSide());
        return turnSide() === human ? '轮到你' : 'AI 思考中…';
      }

      function refreshScore() {
        if (mode === 'pvp') { api.setScore('双人同机'); return; }
        api.setScore('胜 ' + (record.win || 0) + ' · 负 ' + (record.lose || 0));
      }

      function refreshSwapLabel() {
        btnSwap.style.display = mode === 'pvp' ? 'none' : '';
        btnSwap.textContent = human === BLACK ? '我执黑 · 先手' : '我执白 · 后手';
        btnSwap.classList.toggle('on', human === WHITE);
      }

      function refreshHud() {
        var turn = turnSide();
        if (mode === 'pvp') {
          hudYou.innerHTML = '<i class="ghG-dot b"></i>黑方';
          hudAi.innerHTML = '<i class="ghG-dot w"></i>白方';
          hudYou.classList.toggle('on', turn === BLACK && !over);
          hudAi.classList.toggle('on', turn === WHITE && !over);
        } else {
          var youBlack = human === BLACK;
          hudYou.innerHTML = '<i class="ghG-dot ' + (youBlack ? 'b' : 'w') + '"></i>你 · ' +
            (youBlack ? '黑' : '白');
          hudAi.innerHTML = '<i class="ghG-dot ' + (youBlack ? 'w' : 'b') + '"></i>AI · ' +
            (youBlack ? '白' : '黑');
          hudYou.classList.toggle('on', turn === human && !over);
          hudAi.classList.toggle('on', turn === ai && !over);
        }
        hudInfo.textContent = '第 ' + moves.length + ' 手';
        btnMode.textContent = mode === 'pve' ? '双人' : '人机';
        btnMode.classList.toggle('on', mode === 'pvp');
      }

      /* ---------------- 尺寸 ---------------- */
      function layout() {
        if (destroyed) return;
        var w = boardWrap.clientWidth, h = boardWrap.clientHeight;
        if (w <= 0 || h <= 0) return;
        var s = Math.floor(Math.min(w - 4, h - 4));
        if (s < 120) s = 120;
        if (s === geo.size) { return; }
        geo.size = s;
        geo.pad = Math.max(10, Math.round(s * 0.032));
        geo.cell = (s - geo.pad * 2) / (N - 1);
        cvs.style.width = s + 'px';
        cvs.style.height = s + 'px';
        cvs.width = Math.max(1, Math.round(s * dpr));
        cvs.height = Math.max(1, Math.round(s * dpr));
        draw();
      }

      /* ---------------- 绘制 ---------------- */
      function drawStone(ctx, cx, cy, r, side, last) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx + r * 0.1, cy + r * 0.14, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(38,22,4,.30)';
        ctx.fill();
        var g = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.38, r * 0.12, cx, cy, r * 1.05);
        if (side === BLACK) {
          g.addColorStop(0, '#7a7a7a');
          g.addColorStop(0.35, '#2c2c2c');
          g.addColorStop(1, '#050505');
        } else {
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.55, '#f1f5f9');
          g.addColorStop(1, '#b6c2ce');
        }
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = Math.max(1, r * 0.06);
        ctx.strokeStyle = side === BLACK ? 'rgba(0,0,0,.65)' : 'rgba(122,136,152,.75)';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx - r * 0.3, cy - r * 0.34, r * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = side === BLACK ? 'rgba(255,255,255,.30)' : 'rgba(255,255,255,.95)';
        ctx.fill();
        if (last) {
          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
          ctx.fillStyle = side === BLACK ? '#f87171' : '#ef4444';
          ctx.fill();
        }
        ctx.restore();
      }

      function draw() {
        var s = geo.size;
        if (!s) return;
        var ctx = cvs.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, s, s);

        /* 木纹底 */
        var g = ctx.createLinearGradient(0, 0, s, s);
        g.addColorStop(0, '#eac583');
        g.addColorStop(0.45, '#dcae62');
        g.addColorStop(1, '#c69045');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
        ctx.save();
        ctx.globalAlpha = 0.07;
        for (var i = 0; i < 26; i++) {
          ctx.strokeStyle = i % 2 ? '#6b4210' : '#fff6dc';
          ctx.lineWidth = 1 + (i % 3) * 0.7;
          ctx.beginPath();
          var yy = (i / 26) * s;
          ctx.moveTo(0, yy);
          ctx.bezierCurveTo(s * 0.35, yy + 6, s * 0.65, yy - 7, s, yy + 2);
          ctx.stroke();
        }
        ctx.restore();

        var pad = geo.pad, cell = geo.cell, edge = pad + cell * (N - 1);

        /* 网格 */
        ctx.strokeStyle = 'rgba(88,55,18,.78)';
        ctx.lineWidth = Math.max(1, cell * 0.055);
        for (var k = 0; k < N; k++) {
          var p = pad + k * cell;
          ctx.beginPath(); ctx.moveTo(pad, p); ctx.lineTo(edge, p); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(p, pad); ctx.lineTo(p, edge); ctx.stroke();
        }
        ctx.lineWidth = Math.max(1.5, cell * 0.09);
        ctx.strokeStyle = 'rgba(66,38,10,.92)';
        ctx.strokeRect(pad, pad, edge - pad, edge - pad);

        /* 星位 */
        var stars = [[3, 3], [11, 3], [3, 11], [11, 11], [7, 7]];
        for (var st = 0; st < stars.length; st++) {
          var spx = pad + stars[st][0] * cell, spy = pad + stars[st][1] * cell;
          ctx.beginPath();
          ctx.arc(spx, spy, Math.max(2, cell * 0.14), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(60,34,8,.9)';
          ctx.fill();
        }

        /* 棋子 */
        var r = cell * 0.44;
        for (var idx = 0; idx < SIZE; idx++) {
          var v = core.board[idx];
          if (!v) continue;
          var x = idx % N, y = (idx / N) | 0;
          drawStone(ctx, pad + x * cell, pad + y * cell, r, v, idx === lastIdx);
        }
        refreshHud();
      }

      /* ---------------- 交互 ---------------- */
      function tapToIdx(e) {
        var rect = cvs.getBoundingClientRect();
        var cx = e.clientX - rect.left, cy = e.clientY - rect.top;
        if (cx < -4 || cy < -4 || cx > rect.width + 4 || cy > rect.height + 4) return -1;
        var col = Math.round((cx - geo.pad) / geo.cell);
        var row = Math.round((cy - geo.pad) / geo.cell);
        if (col < 0 || col >= N || row < 0 || row >= N) return -1;
        var px = geo.pad + col * geo.cell, py = geo.pad + row * geo.cell;
        if (Math.abs(px - cx) > geo.cell * 0.62 || Math.abs(py - cy) > geo.cell * 0.62) return -1;
        return row * N + col;
      }

      function onTap(e) {
        if (over || thinking || destroyed) return;
        var idx = tapToIdx(e);
        if (idx < 0 || core.board[idx] !== 0) return;
        doMove(idx);
      }

      /* 人机模式固定人执 human；双人模式由当前轮次决定执子方 */
      function doMove(idx) {
        var side = mode === 'pvp' ? turnSide() : human;
        if (!core.place(idx, side)) return;
        moves.push({ idx: idx, side: side });
        lastIdx = idx;
        api.vibrate(8);
        draw();
        if (core.isWinAt(idx)) { finish(side); return; }
        if (core.isFull()) { finish(0); return; }
        if (mode === 'pve') { turnAI(); return; }
        api.setStatus(turnText());
      }

      /* ---------------- AI ---------------- */
      function turnAI() {
        if (mode === 'pvp') return;      // 双人模式不跑 AI
        thinking = true;
        refreshHud();
        api.setStatus('AI 思考中…');
        timer = setTimeout(function () {
          timer = null;
          if (destroyed) return;
          var idx = core.think(ai, 270);
          if (destroyed) return;
          if (idx < 0 || idx >= SIZE || core.board[idx] !== 0) {
            // 兜底：随便找个空点
            idx = -1;
            for (var i = 0; i < SIZE; i++) if (core.board[i] === 0) { idx = i; break; }
            if (idx < 0) { thinking = false; finish(0); return; }
          }
          core.place(idx, ai);
          moves.push({ idx: idx, side: ai });
          lastIdx = idx;
          thinking = false;
          draw();
          if (core.isWinAt(idx)) { finish(ai); return; }
          if (core.isFull()) { finish(0); return; }
          api.setStatus('轮到你');
        }, 30);
      }

      /* ---------------- 结算 ---------------- */
      /* winner: BLACK / WHITE / 0（平局） */
      function finish(winner) {
        over = true;
        thinking = false;
        api.vibrate([12, 40, 18]);
        var title, text;
        if (mode === 'pvp') {
          if (winner === 0) { title = '平局'; text = '棋盘满了，握手言和。'; }
          else if (winner === BLACK) { title = '黑方胜'; text = '五子连珠，黑方赢下这局。'; }
          else { title = '白方胜'; text = '五子连珠，白方赢下这局。'; }
          api.setStatus(title);
          refreshScore();
        } else if (winner === human) {
          record.win = (record.win || 0) + 1;
          title = '你赢了！';
          text = '五子连珠，下得漂亮。';
          api.setStatus('你赢了');
          api.storage.set('record', record);
          refreshScore();
        } else if (winner === ai) {
          record.lose = (record.lose || 0) + 1;
          title = 'AI 赢了';
          text = '再想一步，这局可以翻。';
          api.setStatus('AI 赢了');
          api.storage.set('record', record);
          refreshScore();
        } else {
          record.draw = (record.draw || 0) + 1;
          title = '平局';
          text = '棋盘满了，握手言和。';
          api.setStatus('和棋');
          api.storage.set('record', record);
          refreshScore();
        }
        api.showResult(title, text, [
          { label: '再来一局', primary: true, onClick: newGame },
          { label: '返回', onClick: function () { api.back(); } }
        ]);
      }

      /* ---------------- 悔棋 / 重开 / 换先手 ---------------- */
      function undo() {
        if (mode === 'pve' && thinking) { api.toast('AI 正在思考，稍等'); return; }
        if (!moves.length) { api.toast('还没有落子'); return; }
        api.closeOverlays();
        over = false;
        if (mode === 'pvp') {
          var one = moves.pop();            // 双人：只退一步
          core.remove(one.idx);
        } else {
          var guard = 0;
          while (moves.length && guard++ < 3) {
            var m = moves.pop();
            core.remove(m.idx);
            if (m.side === human) break;   // 退到轮到自己
          }
        }
        lastIdx = moves.length ? moves[moves.length - 1].idx : -1;
        draw();
        if (mode === 'pve' && moves.length === 0 && ai === BLACK) { turnAI(); return; }
        api.setStatus(turnText());
      }

      function newGame() {
        if (timer) { clearTimeout(timer); timer = null; }
        api.closeOverlays();
        // 只清空棋盘（核心整盘重置以清 near/线分）
        core = createCore();
        moves = [];
        lastIdx = -1;
        over = false;
        thinking = false;
        draw();
        refreshScore();
        refreshSwapLabel();
        if (mode === 'pvp') { api.setStatus('轮到黑方'); return; }
        api.setStatus('轮到你');
        if (ai === BLACK) {          // 人执白后手，AI 先走
          over = false;
          turnAI();
        }
      }

      function swapSide() {
        if (mode === 'pvp') { api.toast('双人模式固定黑先，无需换边'); return; }
        human = 3 - human;
        ai = 3 - human;
        api.storage.set('humanColor', human);
        newGame();
        api.toast(human === BLACK ? '你先手执黑' : '你后手执白，AI 先走');
      }

      /* ---------------- 模式切换 ---------------- */
      function toggleMode() {
        mode = mode === 'pve' ? 'pvp' : 'pve';
        api.storage.set('mode', mode);
        newGame();
        if (mode === 'pvp') api.toast('双人同机：黑先，双方轮流落子');
        else api.toast('人机对战：AI 执' + (ai === BLACK ? '黑' : '白'));
      }

      /* ---------------- 事件 ---------------- */
      function onResize() { layout(); }

      cvs.addEventListener('click', onTap);
      btnUndo.addEventListener('click', undo);
      btnNew.addEventListener('click', newGame);
      btnSwap.addEventListener('click', swapSide);
      btnMode.addEventListener('click', toggleMode);
      global.addEventListener('resize', onResize);
      global.addEventListener('orientationchange', onResize);

      refreshScore();
      refreshSwapLabel();
      refreshHud();
      api.setStatus(mode === 'pvp' ? '轮到黑方' : '轮到你');
      layout();
      setTimeout(layout, 30);
      if (mode === 'pve' && ai === BLACK) turnAI();

      return {
        destroy: function () {
          destroyed = true;
          if (timer) { clearTimeout(timer); timer = null; }
          cvs.removeEventListener('click', onTap);
          btnUndo.removeEventListener('click', undo);
          btnNew.removeEventListener('click', newGame);
          btnSwap.removeEventListener('click', swapSide);
          btnMode.removeEventListener('click', toggleMode);
          global.removeEventListener('resize', onResize);
          global.removeEventListener('orientationchange', onResize);
          try { api.closeOverlays(); } catch (e) {}
        }
      };
    }
  });

  /* 供 node 单测使用（浏览器里 __GAMEHUB_TEST__ 不存在，不暴露任何东西） */
  if (global && global.__GAMEHUB_TEST__) global.__gomokuCore = createCore;
})(typeof window !== 'undefined' ? window : globalThis);
