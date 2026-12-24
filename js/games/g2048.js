/* 2048 —— 4×4 数字合并
 * 操作：屏幕划动（上下左右）/ 方向键按钮 / 键盘方向键；
 * 支持撤销一步、最高分持久化；纯 DOM 卡片实现，移动用 left/top 0.1s 过渡。
 */
(function () {
  'use strict';

  var N = 4;

  var CSS = [
    '.gh24-wrap{flex:1 1 auto;display:flex;flex-direction:column;min-height:0;padding:0 14px calc(10px + env(safe-area-inset-bottom,0px));gap:10px;}',
    '.gh24-hud{flex:0 0 auto;display:flex;align-items:center;gap:10px;padding-top:2px;}',
    '.gh24-stat{flex:1 1 0;background:#1b2330;border:1px solid #263244;border-radius:14px;padding:7px 12px;display:flex;flex-direction:column;line-height:1.15;min-width:0;}',
    '.gh24-stat i{font-style:normal;font-size:11px;color:#8b98a5;letter-spacing:.5px;}',
    '.gh24-stat b{font-size:21px;font-weight:800;font-variant-numeric:tabular-nums;color:#e6edf3;}',
    '.gh24-stat.best b{color:#22d3ee;}',
    '.gh24-undo{flex:0 0 auto;min-height:52px;padding:0 14px;border-radius:14px;border:1px solid #263244;background:linear-gradient(180deg,#222c3c,#1b2330);color:#e6edf3;font-size:13px;font-weight:700;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer;touch-action:manipulation;}',
    '.gh24-undo b{font-size:16px;font-weight:700;line-height:1.1;}',
    '.gh24-undo span{font-size:10px;color:#8b98a5;font-weight:600;}',
    '.gh24-undo:active{background:#2b3a50;border-color:#3b82f6;}',
    '.gh24-undo[disabled]{opacity:.42;}',
    '.gh24-main{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:10px;}',
    '.gh24-stage{flex:0 0 auto;min-height:0;display:flex;align-items:center;justify-content:center;}',
    '.gh24-board{position:relative;background:#1b2330;border:1px solid #263244;border-radius:18px;touch-action:none;overflow:hidden;}',
    '.gh24-bg{position:absolute;background:#151b24;border-radius:10px;}',
    '.gh24-tile{position:absolute;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:800;line-height:1;color:#5c5347;transition:left .1s ease,top .1s ease,background-color .12s ease;will-change:left,top;font-variant-numeric:tabular-nums;}',
    '.gh24-tile.v2{background:#eee4da;color:#5c5347;}',
    '.gh24-tile.v4{background:#ede0c8;color:#5c5347;}',
    '.gh24-tile.v8{background:#f2b179;color:#fff;}',
    '.gh24-tile.v16{background:#f59563;color:#fff;}',
    '.gh24-tile.v32{background:#f67c5f;color:#fff;}',
    '.gh24-tile.v64{background:#f65e3b;color:#fff;}',
    '.gh24-tile.v128{background:#edcf72;color:#fff;}',
    '.gh24-tile.v256{background:#edcc61;color:#fff;}',
    '.gh24-tile.v512{background:#edc850;color:#fff;}',
    '.gh24-tile.v1024{background:#edc53f;color:#fff;}',
    '.gh24-tile.v2048{background:#edc22e;color:#fff;box-shadow:0 0 18px rgba(237,194,46,.45);}',
    '.gh24-tile.vsup{background:#3c3a32;color:#edc22e;}',
    '@keyframes gh24pop{0%{transform:scale(.4);opacity:.25;}60%{transform:scale(1.06);opacity:1;}100%{transform:scale(1);}}',
    '@keyframes gh24bump{0%{transform:scale(1);}55%{transform:scale(1.14);}100%{transform:scale(1);}}',
    '.gh24-tile.new{animation:gh24pop .14s ease-out both;}',
    '.gh24-tile.bump{animation:gh24bump .12s ease-out;}',
    '.gh24-pad{flex:0 0 auto;display:grid;grid-template-columns:repeat(3,64px);grid-template-rows:repeat(2,52px);gap:8px;justify-content:center;}',
    '.gh24-key{border:1px solid #263244;border-radius:14px;background:linear-gradient(180deg,#222c3c,#1b2330);color:#e6edf3;font-size:17px;display:flex;align-items:center;justify-content:center;cursor:pointer;touch-action:manipulation;padding:0;}',
    '.gh24-key:active{background:#2b3a50;border-color:#3b82f6;transform:translateY(1px);}',
    '.gh24-key.up{grid-column:2;grid-row:1;}',
    '.gh24-key.left{grid-column:1;grid-row:2;}',
    '.gh24-key.down{grid-column:2;grid-row:2;}',
    '.gh24-key.right{grid-column:3;grid-row:2;}',
    '.gh24-hint{flex:0 0 auto;text-align:center;font-size:12px;color:#8b98a5;padding-bottom:2px;}'
  ].join('\n');

  var DIR_LINES = (function () {
    var dirs = {}, d, i, j, line;
    for (d = 0; d < 4; d++) dirs[d] = [];
    for (i = 0; i < N; i++) {
      var lL = [], lR = [], lU = [], lD = [];
      for (j = 0; j < N; j++) {
        lL.push(i * N + j);                 // 左：同一行从左到右
        lR.push(i * N + (N - 1 - j));       // 右：同一行从右到左
        lU.push(j * N + i);                 // 上：同一列从上到下
        lD.push((N - 1 - j) * N + i);       // 下：同一列从下到上
      }
      dirs[3].push(lL);
      dirs[1].push(lR);
      dirs[0].push(lU);
      dirs[2].push(lD);
    }
    return dirs;
  })();

  function valClass(v) {
    if (v > 2048) return 'vsup';
    return 'v' + v;
  }

  registerGame({
    id: 'g2048',
    name: '2048',
    icon: '🔢',
    desc: '滑动合并数字到 2048',
    order: 9,
    mount: function (root, api) {
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var wrap = document.createElement('div');
      wrap.className = 'gh24-wrap';
      wrap.innerHTML = [
        '<div class="gh24-hud">',
        '  <div class="gh24-stat"><i>分数</i><b data-k="score">0</b></div>',
        '  <div class="gh24-stat best"><i>最高</i><b data-k="best">0</b></div>',
        '  <button type="button" class="gh24-undo" data-k="undo"><b>↶</b><span>撤销</span></button>',
        '</div>',
        '<div class="gh24-main">',
        '  <div class="gh24-stage"><div class="gh24-board" data-k="board"></div></div>',
        '  <div class="gh24-pad">',
        '    <button type="button" class="gh24-key up" data-dir="0" aria-label="上移">▲</button>',
        '    <button type="button" class="gh24-key left" data-dir="3" aria-label="左移">◀</button>',
        '    <button type="button" class="gh24-key down" data-dir="2" aria-label="下移">▼</button>',
        '    <button type="button" class="gh24-key right" data-dir="1" aria-label="右移">▶</button>',
        '  </div>',
        '  <div class="gh24-hint">滑动屏幕合并相同数字 · 目标 2048</div>',
        '</div>'
      ].join('');
      root.appendChild(wrap);

      var boardEl = wrap.querySelector('[data-k="board"]');
      var scoreEl = wrap.querySelector('[data-k="score"]');
      var bestEl = wrap.querySelector('[data-k="best"]');
      var undoBtn = wrap.querySelector('[data-k="undo"]');

      var bgCells = [];
      var i;
      for (i = 0; i < N * N; i++) {
        var bg = document.createElement('div');
        bg.className = 'gh24-bg';
        boardEl.appendChild(bg);
        bgCells.push(bg);
      }

      var dims = { size: 320, gap: 8, cell: 70 };
      var board = [];                 // 16 个格子的数值（0 = 空）
      var tilesByIndex = new Array(N * N);
      var tileMap = {};               // id -> { id, v, r, c, el }
      var seq = 0;
      var score = 0;
      var best = api.bestScore() || 0;
      var history = [];               // [{ board, score }]
      var animating = false;
      var over = false;
      var paused = false;             // 达成 2048 的弹层打开时暂停操作
      var winShown = false;
      var moveTimer = null;
      var resizeTimer = null;
      var destroyed = false;

      /* ---------------- 尺寸与排版 ---------------- */
      function fontSizeFor(v) {
        var digits = String(v).length;
        if (digits <= 2) return dims.cell * 0.44;
        if (digits === 3) return dims.cell * 0.34;
        if (digits === 4) return dims.cell * 0.28;
        return dims.cell * 0.23;
      }

      function positionTile(t) {
        var el = t.el;
        el.style.width = Math.round(dims.cell) + 'px';
        el.style.height = Math.round(dims.cell) + 'px';
        el.style.left = Math.round(dims.gap + t.c * (dims.cell + dims.gap)) + 'px';
        el.style.top = Math.round(dims.gap + t.r * (dims.cell + dims.gap)) + 'px';
        el.style.fontSize = Math.round(fontSizeFor(t.v)) + 'px';
      }

      function layout() {
        var main = wrap.querySelector('.gh24-main');
        var stage = wrap.querySelector('.gh24-stage');
        var padEl = wrap.querySelector('.gh24-pad');
        var hintEl = wrap.querySelector('.gh24-hint');
        var availW = main.clientWidth || root.clientWidth || 320;
        var availH = (main.clientHeight || 0) - (padEl.offsetHeight || 112) - (hintEl.offsetHeight || 18) - 20;
        if (availH <= 0) availH = availW;
        var size = Math.floor(Math.min(availW, availH));
        if (size < 160) size = Math.min(160, Math.max(120, Math.floor(availH)));
        stage.style.height = size + 'px';
        var gap = Math.max(6, Math.round(size * 0.024));
        var cell = (size - gap * (N + 1)) / N;
        dims = { size: size, gap: gap, cell: cell };
        boardEl.style.width = size + 'px';
        boardEl.style.height = size + 'px';
        for (var k = 0; k < bgCells.length; k++) {
          var r = (k / N) | 0, c = k % N;
          var b = bgCells[k];
          b.style.width = Math.round(cell) + 'px';
          b.style.height = Math.round(cell) + 'px';
          b.style.left = Math.round(gap + c * (cell + gap)) + 'px';
          b.style.top = Math.round(gap + r * (cell + gap)) + 'px';
        }
        for (var id in tileMap) positionTile(tileMap[id]);
      }

      /* ---------------- 卡片 ---------------- */
      function makeTile(v, r, c, isNew) {
        var id = ++seq;
        var el = document.createElement('div');
        el.className = 'gh24-tile ' + valClass(v) + (isNew ? ' new' : '');
        el.textContent = String(v);
        var t = { id: id, v: v, r: r, c: c, el: el };
        positionTile(t);
        boardEl.appendChild(el);
        tileMap[id] = t;
        return t;
      }

      function removeAllTiles() {
        var id;
        for (id in tileMap) {
          var t = tileMap[id];
          if (t.el.parentNode) t.el.parentNode.removeChild(t.el);
        }
        tileMap = {};
        tilesByIndex = new Array(N * N);
      }

      /* ---------------- 分数 / 状态 ---------------- */
      function renderScore() {
        scoreEl.textContent = String(score);
        if (score > best) {
          best = score;
          api.submitScore(score);
        }
        bestEl.textContent = String(best);
        api.setScore(score);
        undoBtn.disabled = history.length === 0;
      }

      /* ---------------- 新块 ---------------- */
      function spawn() {
        var empty = [], k;
        for (k = 0; k < N * N; k++) if (!tilesByIndex[k]) empty.push(k);
        if (!empty.length) return null;
        var idx = empty[(Math.random() * empty.length) | 0];
        var v = Math.random() < 0.9 ? 2 : 4;
        var t = makeTile(v, (idx / N) | 0, idx % N, true);
        tilesByIndex[idx] = t;
        board[idx] = v;
        return t;
      }

      /* ---------------- 移动 ---------------- */
      function canMove() {
        for (var k = 0; k < N * N; k++) if (!board[k]) return true;
        for (var r = 0; r < N; r++) {
          for (var c = 0; c < N; c++) {
            var v = board[r * N + c];
            if (c + 1 < N && board[r * N + c + 1] === v) return true;
            if (r + 1 < N && board[(r + 1) * N + c] === v) return true;
          }
        }
        return false;
      }

      function doMove(dir) {
        if (destroyed || animating || over || paused) return;
        var lines = DIR_LINES[dir];
        if (!lines) return;
        var plan = [];
        var moved = false;
        var gained = 0;
        var li, k, j;

        for (li = 0; li < lines.length; li++) {
          var line = lines[li];
          var items = [];
          for (k = 0; k < N; k++) {
            var t = tilesByIndex[line[k]];
            if (t) items.push(t);
          }
          var out = [];
          for (j = 0; j < items.length; j++) {
            if (j + 1 < items.length && items[j].v === items[j + 1].v) {
              out.push({ keep: items[j], eat: items[j + 1], v: items[j].v * 2 });
              j++;
            } else {
              out.push({ keep: items[j], v: items[j].v });
            }
          }
          for (var pos = 0; pos < out.length; pos++) {
            var to = line[pos];
            var o = out[pos];
            var tr = (to / N) | 0, tc = to % N;
            if (o.keep.r !== tr || o.keep.c !== tc) moved = true;
            if (o.eat) { moved = true; gained += o.v; }
            plan.push({ t: o.keep, eat: o.eat, to: to, v: o.v });
          }
        }

        if (!moved) return;

        history.push({ board: board.slice(), score: score });
        if (history.length > 50) history.shift();

        /* 阶段一：所有块滑到目标格（eat 也滑过去，随后被合并掉） */
        for (k = 0; k < plan.length; k++) {
          var it = plan[k];
          var nr = (it.to / N) | 0, nc = it.to % N;
          it.t.r = nr;
          it.t.c = nc;
          positionTile(it.t);
          if (it.eat) {
            it.eat.r = nr;
            it.eat.c = nc;
            positionTile(it.eat);
          }
        }
        score += gained;
        renderScore();
        animating = true;

        /* 阶段二：合并完成 + 出新块 */
        moveTimer = setTimeout(function () {
          moveTimer = null;
          if (destroyed) return;
          for (var q = 0; q < plan.length; q++) {
            var p = plan[q];
            if (!p.eat) continue;
            if (p.eat.el.parentNode) p.eat.el.parentNode.removeChild(p.eat.el);
            delete tileMap[p.eat.id];
            p.t.v = p.v;
            p.t.el.className = 'gh24-tile ' + valClass(p.v) + ' bump';
            p.t.el.textContent = String(p.v);
            p.t.el.style.fontSize = Math.round(fontSizeFor(p.v)) + 'px';
            (function (el) {
              el.addEventListener('animationend', function handler() {
                el.removeEventListener('animationend', handler);
                if (el.className.indexOf('bump') >= 0) {
                  el.className = el.className.replace(/\s*bump/, '');
                }
              });
            })(p.t.el);
          }
          /* 同步逻辑棋盘 */
          tilesByIndex = new Array(N * N);
          for (var id in tileMap) {
            var tt = tileMap[id];
            tilesByIndex[tt.r * N + tt.c] = tt;
          }
          for (var b = 0; b < N * N; b++) board[b] = tilesByIndex[b] ? tilesByIndex[b].v : 0;

          spawn();
          animating = false;
          checkState();
        }, 110);
      }

      /* ---------------- 胜负 ---------------- */
      function checkState() {
        if (!winShown) {
          var reached = false;
          for (var k = 0; k < N * N; k++) if (board[k] >= 2048) { reached = true; break; }
          if (reached) {
            winShown = true;
            onWin();
            return;
          }
        }
        if (!canMove()) {
          over = true;
          onGameOver();
        }
      }

      function onWin() {
        paused = true;
        api.vibrate(30);
        api.setStatus('达成 2048！');
        api.showResult('达成 2048 🎉', '当前得分 ' + score + '，还能继续挑战更高分', [
          {
            label: '继续挑战', primary: true, onClick: function () {
              paused = false;
              api.setStatus('滑动屏幕或点方向键移动');
            }
          },
          { label: '再来一局', onClick: reset }
        ]);
      }

      function onGameOver() {
        api.submitScore(score);
        api.vibrate(60);
        api.setStatus('无路可走，本局结束');
        api.showResult('游戏结束', '本局得分 ' + score + ' · 最高分 ' + best, [
          { label: '再来一局', primary: true, onClick: reset },
          { label: '返回首页', onClick: api.back }
        ]);
      }

      /* ---------------- 撤销 / 重开 ---------------- */
      function rebuildFromBoard() {
        removeAllTiles();
        for (var k = 0; k < N * N; k++) {
          if (board[k]) tilesByIndex[k] = makeTile(board[k], (k / N) | 0, k % N, false);
        }
      }

      function undo() {
        if (destroyed || animating || paused) return;
        if (!history.length) { api.toast('没有可撤销的步骤'); return; }
        var snap = history.pop();
        board = snap.board.slice();
        score = snap.score;
        over = false;
        winShown = false;
        api.closeOverlays();
        rebuildFromBoard();
        renderScore();
        api.toast('已撤销一步');
        api.setStatus('滑动屏幕或点方向键移动');
      }

      function reset() {
        if (destroyed) return;
        api.closeOverlays();
        if (moveTimer) { clearTimeout(moveTimer); moveTimer = null; }
        animating = false;
        over = false;
        paused = false;
        winShown = false;
        history = [];
        score = 0;
        best = Math.max(api.bestScore() || 0, best);
        board = new Array(N * N);
        for (var k = 0; k < N * N; k++) board[k] = 0;
        removeAllTiles();
        layout();
        spawn();
        spawn();
        renderScore();
        api.setStatus('滑动屏幕或点方向键移动');
      }

      /* ---------------- 交互：划动 ---------------- */
      var swipe = null;

      function onPointerDown(e) {
        if (destroyed || animating || over || paused) return;
        swipe = { x: e.clientX, y: e.clientY, id: e.pointerId };
      }

      function onPointerUp(e) {
        var s = swipe;
        swipe = null;
        if (!s || destroyed) return;
        if (s.id !== undefined && e.pointerId !== undefined && s.id !== e.pointerId) return;
        if (animating || over || paused) return;
        var dx = e.clientX - s.x;
        var dy = e.clientY - s.y;
        var ax = Math.abs(dx), ay = Math.abs(dy);
        if (Math.max(ax, ay) < 18) return;
        if (ax > ay) doMove(dx > 0 ? 1 : 3);
        else doMove(dy > 0 ? 2 : 0);
      }

      function onPointerCancel() { swipe = null; }

      function onKey(e) {
        var map = {
          ArrowLeft: 3, ArrowRight: 1, ArrowUp: 0, ArrowDown: 2,
          a: 3, d: 1, w: 0, s: 2, A: 3, D: 1, W: 0, S: 2
        };
        var dir = map[e.key];
        if (dir === undefined) return;
        e.preventDefault();
        doMove(dir);
      }

      function onResize() {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          resizeTimer = null;
          if (!destroyed) layout();
        }, 120);
      }

      /* ---------------- 绑定 ---------------- */
      var keys = wrap.querySelectorAll('.gh24-key');
      for (var ki = 0; ki < keys.length; ki++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            doMove(parseInt(btn.getAttribute('data-dir'), 10));
          });
        })(keys[ki]);
      }
      undoBtn.addEventListener('click', undo);
      boardEl.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);
      window.addEventListener('keydown', onKey);
      window.addEventListener('resize', onResize);

      layout();
      reset();

      return {
        destroy: function () {
          destroyed = true;
          if (moveTimer) { clearTimeout(moveTimer); moveTimer = null; }
          if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = null; }
          try { window.removeEventListener('pointerup', onPointerUp); } catch (e1) {}
          try { window.removeEventListener('pointercancel', onPointerCancel); } catch (e2) {}
          try { window.removeEventListener('keydown', onKey); } catch (e3) {}
          try { window.removeEventListener('resize', onResize); } catch (e4) {}
          try { boardEl.removeEventListener('pointerdown', onPointerDown); } catch (e5) {}
          try { if (style.parentNode) style.parentNode.removeChild(style); } catch (e6) {}
          tileMap = {};
          tilesByIndex = new Array(N * N);
          board = [];
          history = [];
        }
      };
    }
  });
})();
