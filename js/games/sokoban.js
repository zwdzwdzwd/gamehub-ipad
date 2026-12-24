/* 推箱子 —— 12 关手工关卡，canvas 渲染，滑动/方向键/方向按钮操作，可撤销 */
(function () {
  'use strict';

  /* 关卡字符： # 墙  空格 地板  . 目标点  $ 箱子  * 箱子在目标点  @ 玩家  + 玩家在目标点 */
  var LEVELS = [
    { name: '热身', grid: [
      '#######',
      '#     #',
      '# @$. #',
      '#     #',
      '#######'
    ] },
    { name: '直推', grid: [
      '#######',
      '#     #',
      '#  .  #',
      '#     #',
      '#  $  #',
      '#  @  #',
      '#######'
    ] },
    { name: '四连推', grid: [
      '#########',
      '#   .   #',
      '#   $   #',
      '# .$@$. #',
      '#   $   #',
      '#   .   #',
      '#########'
    ] },
    { name: '窄巷', grid: [
      '########',
      '#  .   #',
      '#  .   #',
      '#  $$  #',
      '#  @   #',
      '#      #',
      '########'
    ] },
    { name: '转角', grid: [
      '#######',
      '#     #',
      '#  .  #',
      '#  #  #',
      '#  $  #',
      '#  @  #',
      '#######'
    ] },
    { name: '双箱错位', grid: [
      '#########',
      '# .     #',
      '#       #',
      '#   $ . #',
      '#   $   #',
      '#   @   #',
      '#########'
    ] },
    { name: '小房间', grid: [
      '#########',
      '# . . . #',
      '#       #',
      '# $ $ $ #',
      '#   @   #',
      '#########'
    ] },
    { name: '错位', grid: [
      '#########',
      '# . . . #',
      '#       #',
      '# $  $  #',
      '#   $   #',
      '#   @   #',
      '#########'
    ] },
    { name: '排队', grid: [
      '########',
      '#  ... #',
      '#      #',
      '# $ $  #',
      '#  $   #',
      '#  @   #',
      '########'
    ] },
    { name: '三箱阶梯', grid: [
      '##########',
      '# . . .  #',
      '#        #',
      '#  $ $   #',
      '#    $   #',
      '#   @    #',
      '##########'
    ] },
    { name: '三箱一排', grid: [
      '#########',
      '#  ...  #',
      '#       #',
      '# $ $ $ #',
      '#   @   #',
      '#########'
    ] },
    { name: '四箱两排', grid: [
      '##########',
      '#  ....  #',
      '#        #',
      '# $ $$ $ #',
      '#   @    #',
      '#        #',
      '##########'
    ] }
  ];

  var FLOOR = 0, WALL = 1, VOID = 2;
  var DIRS = {
    up: { dx: 0, dy: -1 },
    down: { dx: 0, dy: 1 },
    left: { dx: -1, dy: 0 },
    right: { dx: 1, dy: 0 }
  };

  var CSS = [
    '.ghK-wrap{display:flex;flex-direction:column;height:100%;min-height:0;padding:0 12px calc(8px + env(safe-area-inset-bottom,0px));gap:8px;}',
    '.ghK-hud{flex:0 0 auto;display:flex;align-items:center;gap:6px;padding-top:2px;}',
    '.ghK-nav{width:30px;height:30px;border-radius:9px;border:1px solid #263244;background:#1b2330;color:#c3cedb;',
    'font-size:17px;line-height:1;cursor:pointer;padding:0;flex:0 0 auto;}',
    '.ghK-nav:active{background:#26344a;}',
    '.ghK-lv{font-size:14px;color:#c3cedb;font-weight:600;font-variant-numeric:tabular-nums;}',
    '.ghK-lv b{color:#e6edf3;font-size:16px;font-weight:700;}',
    '.ghK-name{font-size:12px;color:#8b98a5;margin-left:2px;}',
    '.ghK-steps{margin-left:auto;font-size:13px;color:#8b98a5;font-weight:600;font-variant-numeric:tabular-nums;}',
    '.ghK-steps b{color:#22d3ee;font-size:17px;font-weight:700;}',
    '.ghK-board{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:2px 0;}',
    '.ghK-board canvas{border-radius:14px;background:#0b0f15;touch-action:none;}',
    '.ghK-foot{flex:0 0 auto;display:flex;gap:10px;align-items:stretch;padding-bottom:2px;}',
    '.ghK-dpad{flex:0 0 58%;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(2,1fr);gap:6px;}',
    '.ghK-dir{border:1px solid #263244;border-radius:14px;background:linear-gradient(180deg,#232d3d,#1b2330);',
    'color:#e6edf3;font-size:24px;height:60px;cursor:pointer;padding:0;line-height:1;touch-action:none;}',
    '.ghK-dir:active{background:#2b3a50;border-color:#3b82f6;transform:translateY(1px);}',
    '.ghK-side{flex:1;display:flex;flex-direction:column;gap:6px;min-height:0;}',
    '.ghK-act{flex:1;min-height:0;border:1px solid #263244;border-radius:14px;background:linear-gradient(180deg,#232d3d,#1b2330);',
    'color:#e6edf3;font-size:17px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;padding:0;}',
    '.ghK-act span{font-size:12px;color:#8b98a5;font-weight:600;}',
    '.ghK-act:active{background:#2b3a50;border-color:#3b82f6;}'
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

  registerGame({
    id: 'sokoban',
    name: '推箱子',
    icon: '📦',
    desc: '12 关手工关卡 · 手势操作',
    order: 12,
    mount: function (root, api) {
      /* ---------------- DOM ---------------- */
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var wrap = document.createElement('div');
      wrap.className = 'ghK-wrap';
      wrap.innerHTML = [
        '<div class="ghK-hud">',
        '  <button type="button" class="ghK-nav" data-act="prev" aria-label="上一关">‹</button>',
        '  <div class="ghK-lv">第 <b data-k="lv">1</b> / ' + LEVELS.length + ' 关</div>',
        '  <button type="button" class="ghK-nav" data-act="next" aria-label="下一关">›</button>',
        '  <div class="ghK-name" data-k="name"></div>',
        '  <div class="ghK-steps">步数 <b data-k="steps">0</b></div>',
        '</div>',
        '<div class="ghK-board"><canvas></canvas></div>',
        '<div class="ghK-foot">',
        '  <div class="ghK-dpad">',
        '    <span></span>',
        '    <button type="button" class="ghK-dir" data-dir="up" aria-label="上">▲</button>',
        '    <span></span>',
        '    <button type="button" class="ghK-dir" data-dir="left" aria-label="左">◀</button>',
        '    <button type="button" class="ghK-dir" data-dir="down" aria-label="下">▼</button>',
        '    <button type="button" class="ghK-dir" data-dir="right" aria-label="右">▶</button>',
        '  </div>',
        '  <div class="ghK-side">',
        '    <button type="button" class="ghK-act" data-act="undo">↶<span>撤销</span></button>',
        '    <button type="button" class="ghK-act" data-act="reset">↻<span>重开</span></button>',
        '  </div>',
        '</div>'
      ].join('');
      root.appendChild(wrap);

      var boardWrap = wrap.querySelector('.ghK-board');
      var canvas = boardWrap.querySelector('canvas');
      var ctx = canvas.getContext('2d');
      var lvEl = wrap.querySelector('[data-k="lv"]');
      var nameEl = wrap.querySelector('[data-k="name"]');
      var stepEl = wrap.querySelector('[data-k="steps"]');

      /* ---------------- 状态 ---------------- */
      var li = 0;
      var lvW = 0, lvH = 0;
      var map = [];
      var goals = [];
      var boxes = [];
      var player = 0;
      var steps = 0;
      var pushes = 0;
      var history = [];
      var won = false;
      var sessionSteps = 0;
      var tile = 24, cw = 0, ch = 0;
      var ro = null;
      var pendingTimer = 0;
      var pointer = { active: false, id: -1, x: 0, y: 0 };

      /* ---------------- 关卡加载 ---------------- */
      function loadLevel(idx) {
        if (idx < 0 || idx >= LEVELS.length) return;
        li = idx;
        if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = 0; }
        api.closeOverlays();
        var rows = LEVELS[idx].grid;
        lvH = rows.length;
        lvW = 0;
        for (var r = 0; r < lvH; r++) lvW = Math.max(lvW, rows[r].length);
        map = [];
        goals = [];
        boxes = [];
        player = 0;
        steps = 0;
        pushes = 0;
        history = [];
        won = false;
        for (r = 0; r < lvH; r++) {
          var line = rows[r];
          for (var c = 0; c < lvW; c++) {
            var ch = c < line.length ? line[c] : ' ';
            var i = r * lvW + c;
            if (ch === '#') { map[i] = WALL; goals[i] = false; continue; }
            if (ch === ' ' || ch === '.' || ch === '$' || ch === '@' || ch === '*' || ch === '+') {
              map[i] = FLOOR;
              goals[i] = (ch === '.' || ch === '*' || ch === '+');
              if (ch === '$' || ch === '*') boxes.push(i);
              if (ch === '@' || ch === '+') player = i;
            } else {
              map[i] = VOID;
              goals[i] = false;
            }
          }
        }
        layout();
        draw();
        updateHud();
        nameEl.textContent = LEVELS[li].name;
        if (li === 0) api.setStatus('滑动屏幕或点方向键推箱子');
      }

      /* ---------------- 画布 ---------------- */
      function layout() {
        var availW = boardWrap.clientWidth || 320;
        var availH = boardWrap.clientHeight || 320;
        if (availW < 40 || availH < 40) { availW = 320; availH = 320; }
        tile = Math.floor(Math.min((availW - 4) / lvW, (availH - 4) / lvH));
        if (tile < 8) tile = 8;
        cw = tile * lvW;
        ch = tile * lvH;
        var dpr = Math.min(window.devicePixelRatio || 1, 3);
        canvas.style.width = cw + 'px';
        canvas.style.height = ch + 'px';
        canvas.width = Math.max(1, Math.round(cw * dpr));
        canvas.height = Math.max(1, Math.round(ch * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        draw();
      }

      function drawFloor(px, py) {
        ctx.fillStyle = '#141d29';
        roundRectPath(ctx, px + 1, py + 1, tile - 2, tile - 2, Math.max(2, tile * 0.14));
        ctx.fill();
      }

      function drawWall(px, py) {
        ctx.fillStyle = '#2c3a4e';
        roundRectPath(ctx, px + 0.5, py + 0.5, tile - 1, tile - 1, Math.max(2, tile * 0.12));
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.055)';
        roundRectPath(ctx, px + 1.5, py + 1.5, tile - 3, Math.max(2, tile * 0.28), Math.max(1, tile * 0.1));
        ctx.fill();
      }

      function drawGoal(px, py) {
        var r = Math.max(3, tile * 0.2);
        ctx.strokeStyle = 'rgba(34,197,94,.9)';
        ctx.lineWidth = Math.max(1.5, tile * 0.09);
        ctx.beginPath();
        ctx.arc(px + tile / 2, py + tile / 2, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(34,197,94,.35)';
        ctx.beginPath();
        ctx.arc(px + tile / 2, py + tile / 2, Math.max(1.2, tile * 0.06), 0, Math.PI * 2);
        ctx.fill();
      }

      function drawBox(px, py, onGoal) {
        var pad = Math.max(1, tile * 0.1);
        var x = px + pad, y = py + pad, w = tile - pad * 2;
        var r = Math.max(2, tile * 0.16);
        ctx.fillStyle = onGoal ? '#15803d' : '#b45309';
        roundRectPath(ctx, x, y, w, w, r);
        ctx.fill();
        ctx.strokeStyle = onGoal ? 'rgba(134,239,172,.95)' : 'rgba(253,186,116,.9)';
        ctx.lineWidth = Math.max(1, tile * 0.045);
        roundRectPath(ctx, x + 0.8, y + 0.8, w - 1.6, w - 1.6, r);
        ctx.stroke();
        ctx.strokeStyle = onGoal ? 'rgba(134,239,172,.55)' : 'rgba(120,53,15,.7)';
        ctx.lineWidth = Math.max(1, tile * 0.04);
        ctx.beginPath();
        ctx.moveTo(x + w * 0.24, y + w * 0.24);
        ctx.lineTo(x + w * 0.76, y + w * 0.76);
        ctx.moveTo(x + w * 0.76, y + w * 0.24);
        ctx.lineTo(x + w * 0.24, y + w * 0.76);
        ctx.stroke();
      }

      function drawPlayer(px, py) {
        var cx = px + tile / 2, cy = py + tile / 2;
        var r = Math.max(3, tile * 0.32);
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#93c5fd';
        ctx.lineWidth = Math.max(1, tile * 0.05);
        ctx.stroke();
        ctx.fillStyle = '#dbeafe';
        var er = Math.max(1, tile * 0.055);
        ctx.beginPath();
        ctx.arc(cx - r * 0.34, cy - r * 0.18, er, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.34, cy - r * 0.18, er, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(219,234,254,.85)';
        ctx.lineWidth = Math.max(1, tile * 0.045);
        ctx.beginPath();
        ctx.arc(cx, cy + r * 0.16, r * 0.34, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }

      function draw() {
        if (!ctx) return;
        ctx.clearRect(0, 0, cw, ch);
        for (var y = 0; y < lvH; y++) {
          for (var x = 0; x < lvW; x++) {
            var i = y * lvW + x;
            if (map[i] === VOID) continue;
            var px = x * tile, py = y * tile;
            if (map[i] === WALL) drawWall(px, py);
            else {
              drawFloor(px, py);
              if (goals[i]) drawGoal(px, py);
            }
          }
        }
        for (var b = 0; b < boxes.length; b++) {
          var bi = boxes[b];
          drawBox((bi % lvW) * tile, ((bi / lvW) | 0) * tile, !!goals[bi]);
        }
        drawPlayer((player % lvW) * tile, ((player / lvW) | 0) * tile);
      }

      /* ---------------- HUD ---------------- */
      function updateHud() {
        lvEl.textContent = String(li + 1);
        stepEl.textContent = String(steps);
        nameEl.textContent = LEVELS[li].name;
        var done = 0;
        for (var i = 0; i < boxes.length; i++) if (goals[boxes[i]]) done++;
        api.setStatus('「' + LEVELS[li].name + '」· 归位 ' + done + '/' + boxes.length);
      }

      /* ---------------- 操作 ---------------- */
      function snapshot() {
        return { p: player, b: boxes.slice(), s: steps, u: pushes };
      }

      function move(dir) {
        if (won) return;
        var d = DIRS[dir];
        if (!d) return;
        var x = player % lvW, y = (player / lvW) | 0;
        var nx = x + d.dx, ny = y + d.dy;
        if (nx < 0 || ny < 0 || nx >= lvW || ny >= lvH) return;
        var ni = ny * lvW + nx;
        if (map[ni] === WALL || map[ni] === VOID) return;
        var bi = boxes.indexOf(ni);
        if (bi >= 0) {
          var bx = nx + d.dx, by = ny + d.dy;
          if (bx < 0 || by < 0 || bx >= lvW || by >= lvH) return;
          var bj = by * lvW + bx;
          if (map[bj] === WALL || map[bj] === VOID || boxes.indexOf(bj) >= 0) return;
          history.push(snapshot());
          boxes[bi] = bj;
          pushes++;
        } else {
          history.push(snapshot());
        }
        player = ni;
        steps++;
        draw();
        updateHud();
        checkWin();
      }

      function undo() {
        if (won) return;
        if (!history.length) { api.toast('没有可撤销的步数'); return; }
        var h = history.pop();
        player = h.p;
        boxes = h.b;
        steps = h.s;
        pushes = h.u;
        draw();
        updateHud();
      }

      function checkWin() {
        if (won) return;
        for (var i = 0; i < boxes.length; i++) if (!goals[boxes[i]]) return;
        won = true;
        sessionSteps += steps;
        api.vibrate(25);
        updateHud();
        pendingTimer = setTimeout(showWin, 280);
      }

      function showWin() {
        pendingTimer = 0;
        var last = li >= LEVELS.length - 1;
        if (last) {
          api.showResult('全部通关！', LEVELS.length + ' 关全部完成 · 总步数 ' + sessionSteps, [
            { label: '再玩一次', primary: true, onClick: function () { sessionSteps = 0; loadLevel(0); } },
            { label: '返回', onClick: function () { api.back(); } }
          ]);
        } else {
          api.showResult('过关！', '第 ' + (li + 1) + ' 关「' + LEVELS[li].name + '」· ' + steps + ' 步', [
            { label: '下一关', primary: true, onClick: function () { loadLevel(li + 1); } },
            { label: '重玩本关', onClick: function () { loadLevel(li); } },
            { label: '返回', onClick: function () { api.back(); } }
          ]);
        }
      }

      function resetLevel() {
        loadLevel(li);
        api.toast('已重开本关');
      }

      function prevLevel() {
        if (li <= 0) { api.toast('已经是第一关'); return; }
        loadLevel(li - 1);
      }

      function nextLevel() {
        if (li >= LEVELS.length - 1) { api.toast('已经是最后一关'); return; }
        loadLevel(li + 1);
      }

      /* ---------------- 事件 ---------------- */
      function onPointerDown(e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        pointer.active = true;
        pointer.id = e.pointerId;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        if (canvas.setPointerCapture) { try { canvas.setPointerCapture(e.pointerId); } catch (err) {} }
      }

      function onPointerUp(e) {
        if (!pointer.active || e.pointerId !== pointer.id) return;
        pointer.active = false;
        pointer.id = -1;
        var dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
        if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
        if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
        else move(dy > 0 ? 'down' : 'up');
      }

      function onPointerCancel() {
        pointer.active = false;
        pointer.id = -1;
      }

      function onKey(e) {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        var k = e.key;
        var map2 = {
          ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
          w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right'
        };
        if (map2[k]) { e.preventDefault(); move(map2[k]); return; }
        if (k === 'z' || k === 'Z') { e.preventDefault(); undo(); }
        if (k === 'r' || k === 'R') { e.preventDefault(); resetLevel(); }
      }

      function onTap(e) {
        var node = e.target;
        while (node && node !== wrap && !(node.getAttribute && (node.getAttribute('data-dir') || node.getAttribute('data-act')))) node = node.parentNode;
        if (!node || node === wrap) return;
        var dir = node.getAttribute('data-dir');
        if (dir) { move(dir); return; }
        var act = node.getAttribute('data-act');
        if (act === 'undo') undo();
        else if (act === 'reset') resetLevel();
        else if (act === 'prev') prevLevel();
        else if (act === 'next') nextLevel();
      }

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerCancel);
      wrap.addEventListener('click', onTap);
      window.addEventListener('keydown', onKey);
      window.addEventListener('resize', layout);
      if (window.ResizeObserver) {
        ro = new ResizeObserver(function () { layout(); });
        ro.observe(boardWrap);
      }

      /* ---------------- 启动 ---------------- */
      loadLevel(0);
      layout();
      api.setScore('');
      pendingTimer = setTimeout(layout, 80);

      return {
        destroy: function () {
          if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = 0; }
          if (ro && ro.disconnect) { try { ro.disconnect(); } catch (e) {} ro = null; }
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointercancel', onPointerCancel);
          wrap.removeEventListener('click', onTap);
          window.removeEventListener('keydown', onKey);
          window.removeEventListener('resize', layout);
          try { api.closeOverlays(); } catch (e) {}
          if (style.parentNode) style.parentNode.removeChild(style);
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        }
      };
    }
  });
})();
