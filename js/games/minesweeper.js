/* 扫雷 —— 三种难度：初级 9×9/10 雷、中级 16×16/40 雷、高级 16×30/99 雷
 * 交互：点按翻开、长按 400ms 插旗（震动反馈）；首点保证不踩雷（周围 3×3 无雷）。
 * 纯 DOM 网格实现，计时 / 剩余雷数 / 最佳用时（按难度分别存储）。
 */
(function () {
  'use strict';

  var DIFFS = [
    { label: '初级', rows: 9, cols: 9, mines: 10 },
    { label: '中级', rows: 16, cols: 16, mines: 40 },
    { label: '高级', rows: 16, cols: 30, mines: 99 }
  ];

  var CSS = [
    '.ghM-wrap{flex:1 1 auto;display:flex;flex-direction:column;min-height:0;padding:0 12px calc(10px + env(safe-area-inset-bottom,0px));gap:8px;}',
    '.ghM-top{flex:0 0 auto;display:flex;align-items:center;gap:6px;padding-top:2px;}',
    '.ghM-diffs{flex:1 1 0;display:flex;gap:6px;min-width:0;}',
    '.ghM-diff{flex:1 1 0;height:38px;border-radius:12px;border:1px solid #263244;background:#1b2330;color:#8b98a5;font-size:13px;font-weight:700;cursor:pointer;touch-action:manipulation;padding:0;}',
    '.ghM-diff.on{background:#1d2a3d;border-color:#3b82f6;color:#e6edf3;}',
    '.ghM-restart{flex:0 0 auto;height:38px;padding:0 13px;border-radius:12px;border:1px solid #263244;background:linear-gradient(180deg,#222c3c,#1b2330);color:#e6edf3;font-size:13px;font-weight:700;cursor:pointer;touch-action:manipulation;}',
    '.ghM-restart:active,.ghM-diff:active{filter:brightness(1.15);}',
    '.ghM-hud{flex:0 0 auto;display:flex;align-items:center;gap:12px;font-size:13px;color:#8b98a5;}',
    '.ghM-hud b{color:#e6edf3;font-variant-numeric:tabular-nums;font-weight:700;}',
    '.ghM-hud .sp{flex:1 1 auto;}',
    '.ghM-hud .best{font-size:12px;color:#8b98a5;}',
    '.ghM-stage{flex:1 1 auto;min-height:0;display:flex;align-items:flex-start;justify-content:center;padding-top:6px;}',
    '.ghM-grid{display:grid;gap:2px;padding:3px;background:#0b0f15;border:1px solid #263244;border-radius:12px;touch-action:none;}',
    '.ghM-cell{width:var(--cs);height:var(--cs);border-radius:4px;background:linear-gradient(180deg,#2b3648,#222c3c);box-shadow:inset 0 -2px 0 rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font-size:calc(var(--cs) * .56);font-weight:800;line-height:1;color:#e6edf3;overflow:hidden;cursor:pointer;}',
    '.ghM-cell.open{background:#151b24;box-shadow:inset 0 0 0 1px #1f2a38;cursor:default;}',
    '.ghM-cell.flag{color:#fbbf24;}',
    '.ghM-cell.n1{color:#60a5fa;}',
    '.ghM-cell.n2{color:#22c55e;}',
    '.ghM-cell.n3{color:#f87171;}',
    '.ghM-cell.n4{color:#a78bfa;}',
    '.ghM-cell.n5{color:#fbbf24;}',
    '.ghM-cell.n6{color:#22d3ee;}',
    '.ghM-cell.n7{color:#f472b6;}',
    '.ghM-cell.n8{color:#cbd5e1;}',
    '.ghM-cell.mine{background:#3a1d22;color:#f87171;}',
    '.ghM-cell.boom{background:#ef4444;color:#fff;}',
    '.ghM-cell.wrong{background:#3a2a1d;color:#fbbf24;}',
    '.ghM-cell:active{filter:brightness(1.18);}',
    '.ghM-cell.open:active{filter:none;}'
  ].join('\n');

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60);
  }

  registerGame({
    id: 'minesweeper',
    name: '扫雷',
    icon: '💣',
    desc: '经典扫雷，三种难度',
    order: 10,
    mount: function (root, api) {
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var wrap = document.createElement('div');
      wrap.className = 'ghM-wrap';
      wrap.innerHTML = [
        '<div class="ghM-top">',
        '  <div class="ghM-diffs">',
        '    <button type="button" class="ghM-diff" data-diff="0">初级</button>',
        '    <button type="button" class="ghM-diff" data-diff="1">中级</button>',
        '    <button type="button" class="ghM-diff" data-diff="2">高级</button>',
        '  </div>',
        '  <button type="button" class="ghM-restart" data-k="restart">重开</button>',
        '</div>',
        '<div class="ghM-hud">',
        '  <span>剩余 <b data-k="mines">0</b> 雷</span>',
        '  <span class="sp"></span>',
        '  <span class="best" data-k="best">最佳 --:--</span>',
        '</div>',
        '<div class="ghM-stage"><div class="ghM-grid" data-k="grid"></div></div>'
      ].join('');
      root.appendChild(wrap);

      var grid = wrap.querySelector('[data-k="grid"]');
      var minesEl = wrap.querySelector('[data-k="mines"]');
      var bestEl = wrap.querySelector('[data-k="best"]');
      var restartBtn = wrap.querySelector('[data-k="restart"]');
      var diffBtns = wrap.querySelectorAll('.ghM-diff');

      var diff = 0;
      var rows = 0, cols = 0, totalMines = 0;
      var cells = [];          // { mine, open, flag, adj, wrong, boom }
      var cellEls = [];
      var minesPlaced = false;
      var over = false;
      var flags = 0;
      var seconds = 0;
      var timerId = null;
      var destroyed = false;

      var press = null;
      var pressTimer = null;
      var suppressClick = false;
      var suppressTimer = null;
      var lastLongAt = 0;

      /* ---------------- 尺寸 ---------------- */
      function layout() {
        var stage = wrap.querySelector('.ghM-stage');
        var availW = stage.clientWidth || root.clientWidth || 340;
        var availH = stage.clientHeight || 480;
        var gap = 2;
        var pad = 8; // 2px 边框 + 6px 内边距
        var csW = (availW - pad - gap * (cols - 1) - 2) / cols;
        var csH = (availH - pad - gap * (rows - 1) - 2) / rows;
        var cs = Math.floor(Math.min(csW, csH));
        if (cs > 58) cs = 58;
        if (cs < 7) cs = 7;
        grid.style.gridTemplateColumns = 'repeat(' + cols + ',' + cs + 'px)';
        grid.style.gridTemplateRows = 'repeat(' + rows + ',' + cs + 'px)';
        grid.style.setProperty('--cs', cs + 'px');
      }

      /* ---------------- 建局 ---------------- */
      function newGame() {
        if (destroyed) return;
        stopTimer();
        api.closeOverlays();
        clearPress();
        var cfg = DIFFS[diff];
        rows = cfg.rows;
        cols = cfg.cols;
        totalMines = cfg.mines;
        minesPlaced = false;
        over = false;
        flags = 0;
        seconds = 0;

        grid.innerHTML = '';
        cells = new Array(rows * cols);
        cellEls = new Array(rows * cols);
        for (var r = 0; r < rows; r++) {
          for (var c = 0; c < cols; c++) {
            var el = document.createElement('div');
            el.className = 'ghM-cell';
            el.setAttribute('data-r', r);
            el.setAttribute('data-c', c);
            grid.appendChild(el);
            cellEls[r * cols + c] = el;
            cells[r * cols + c] = { mine: false, open: false, flag: false, adj: 0, wrong: false, boom: false };
          }
        }
        layout();
        updateDiffButtons();
        updateHud();
        updateBest();
        api.setStatus('点按翻开 · 长按 400ms 插旗（' + cfg.label + ' ' + rows + '×' + cols + '，' + totalMines + ' 雷' +
          (cols >= 20 ? ' · 横屏更爽' : '') + '）');
      }

      function updateDiffButtons() {
        for (var i = 0; i < diffBtns.length; i++) {
          var on = +diffBtns[i].getAttribute('data-diff') === diff;
          diffBtns[i].className = 'ghM-diff' + (on ? ' on' : '');
        }
      }

      /* ---------------- 计时 / HUD ---------------- */
      function startTimer() {
        stopTimer();
        timerId = setInterval(function () {
          if (destroyed || over) return;
          seconds++;
          updateHud();
        }, 1000);
      }

      function stopTimer() {
        if (timerId) { clearInterval(timerId); timerId = null; }
      }

      function updateHud() {
        minesEl.textContent = String(totalMines - flags);
        api.setScore('⏱ ' + fmtTime(seconds));
      }

      function bestKey() { return 'best' + diff; }

      function updateBest() {
        var b = api.storage.get(bestKey(), 0) || 0;
        bestEl.textContent = b ? ('最佳 ' + fmtTime(b)) : '最佳 --:--';
      }

      /* ---------------- 布雷 ---------------- */
      function placeMines(safeR, safeC) {
        var forbidden = {};
        var dr, dc, nr, nc;
        for (dr = -1; dr <= 1; dr++) {
          for (dc = -1; dc <= 1; dc++) {
            nr = safeR + dr;
            nc = safeC + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) forbidden[nr * cols + nc] = 1;
          }
        }
        var pool = [];
        for (var k = 0; k < rows * cols; k++) if (!forbidden[k]) pool.push(k);
        for (var i = pool.length - 1; i > 0; i--) {
          var j = (Math.random() * (i + 1)) | 0;
          var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
        }
        var n = Math.min(totalMines, pool.length);
        for (var m = 0; m < n; m++) cells[pool[m]].mine = true;
        /* 计算周围雷数 */
        for (var idx = 0; idx < rows * cols; idx++) {
          if (cells[idx].mine) continue;
          var r0 = (idx / cols) | 0, c0 = idx % cols;
          var cnt = 0;
          for (dr = -1; dr <= 1; dr++) {
            for (dc = -1; dc <= 1; dc++) {
              if (!dr && !dc) continue;
              nr = r0 + dr; nc = c0 + dc;
              if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && cells[nr * cols + nc].mine) cnt++;
            }
          }
          cells[idx].adj = cnt;
        }
      }

      /* ---------------- 绘制 ---------------- */
      function paintOne(idx) {
        var cell = cells[idx];
        var el = cellEls[idx];
        if (!el) return;
        var cls = 'ghM-cell';
        var txt = '';
        if (cell.boom) {
          cls += ' open boom';
          txt = '💥';
        } else if (cell.wrong) {
          cls += ' wrong';
          txt = '❌';
        } else if (cell.open) {
          cls += ' open';
          if (cell.mine) { cls += ' mine'; txt = '💣'; }
          else if (cell.adj > 0) { cls += ' n' + cell.adj; txt = String(cell.adj); }
        } else if (cell.flag) {
          cls += ' flag';
          txt = '🚩';
        }
        el.className = cls;
        el.textContent = txt;
      }

      /* ---------------- 翻开 ---------------- */
      function reveal(r, c) {
        if (over || destroyed) return;
        var idx = r * cols + c;
        var cell = cells[idx];
        if (!cell || cell.open || cell.flag) return;

        if (!minesPlaced) {
          placeMines(r, c);
          minesPlaced = true;
          startTimer();
          api.setStatus('点按翻开 · 长按 400ms 插旗（' + DIFFS[diff].label + '）');
        }

        if (cell.mine) { boom(r, c); return; }
        floodReveal(r, c);
        checkWin();
      }

      function floodReveal(r0, c0) {
        var stack = [[r0, c0]];
        var dr, dc;
        while (stack.length) {
          var p = stack.pop();
          var r = p[0], c = p[1];
          if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
          var cell = cells[r * cols + c];
          if (!cell || cell.open || cell.flag || cell.mine) continue;
          cell.open = true;
          paintOne(r * cols + c);
          if (cell.adj === 0) {
            for (dr = -1; dr <= 1; dr++) {
              for (dc = -1; dc <= 1; dc++) {
                if (!dr && !dc) continue;
                var nr = r + dr, nc = c + dc;
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                var n = cells[nr * cols + nc];
                if (!n.open && !n.flag && !n.mine) stack.push([nr, nc]);
              }
            }
          }
        }
      }

      function toggleFlag(r, c) {
        if (over || destroyed) return;
        var idx = r * cols + c;
        var cell = cells[idx];
        if (!cell || cell.open) return;
        cell.flag = !cell.flag;
        flags += cell.flag ? 1 : -1;
        paintOne(idx);
        updateHud();
        api.vibrate(15);
      }

      /* ---------------- 结束 ---------------- */
      function boom(r, c) {
        over = true;
        stopTimer();
        var idx = r * cols + c;
        cells[idx].open = true;
        cells[idx].boom = true;
        for (var k = 0; k < rows * cols; k++) {
          var cell = cells[k];
          if (cell.mine && !cell.flag) cell.open = true;
          if (!cell.mine && cell.flag) cell.wrong = true;
          paintOne(k);
        }
        api.vibrate(80);
        api.setStatus('踩雷了 💥');
        api.showResult('踩雷了 💥', DIFFS[diff].label + ' · 用时 ' + fmtTime(seconds), [
          { label: '再来一局', primary: true, onClick: newGame },
          { label: '返回首页', onClick: api.back }
        ]);
      }

      function checkWin() {
        var opened = 0;
        for (var k = 0; k < rows * cols; k++) if (cells[k].open) opened++;
        if (opened !== rows * cols - totalMines) return;

        over = true;
        stopTimer();
        for (var m = 0; m < rows * cols; m++) {
          if (cells[m].mine && !cells[m].flag) {
            cells[m].flag = true;
            flags++;
            paintOne(m);
          }
        }
        updateHud();
        var key = bestKey();
        var prev = api.storage.get(key, 0) || 0;
        var isNew = !prev || seconds < prev;
        if (isNew) api.storage.set(key, seconds);
        updateBest();
        api.vibrate(40);
        api.setStatus('扫雷成功 · 用时 ' + fmtTime(seconds));
        var sub = DIFFS[diff].label + ' · 用时 ' + fmtTime(seconds) +
          (isNew ? ' · 新纪录！' : ' · 最佳 ' + fmtTime(prev));
        api.showResult('扫雷成功 🎉', sub, [
          { label: '再来一局', primary: true, onClick: newGame },
          { label: '返回首页', onClick: api.back }
        ]);
      }

      /* ---------------- 输入 ---------------- */
      function closestCell(node) {
        while (node && node !== grid) {
          if (node.classList && node.classList.contains('ghM-cell')) {
            return {
              r: parseInt(node.getAttribute('data-r'), 10),
              c: parseInt(node.getAttribute('data-c'), 10)
            };
          }
          node = node.parentNode;
        }
        return null;
      }

      function clearPress() {
        if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
        press = null;
      }

      function onPointerDown(e) {
        if (over || destroyed) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        var p = closestCell(e.target);
        if (!p || isNaN(p.r) || isNaN(p.c)) return;
        clearPress();
        press = { r: p.r, c: p.c, x: e.clientX, y: e.clientY, id: e.pointerId, long: false };
        pressTimer = setTimeout(function () {
          pressTimer = null;
          if (!press || over || destroyed) return;
          press.long = true;
          lastLongAt = Date.now();
          toggleFlag(press.r, press.c);
        }, 400);
      }

      function onPointerMove(e) {
        if (!press) return;
        if (Math.abs(e.clientX - press.x) > 12 || Math.abs(e.clientY - press.y) > 12) clearPress();
      }

      function onPointerUp(e) {
        var p = press;
        clearPress();
        if (!p || destroyed) return;
        if (e && e.pointerId !== undefined && p.id !== undefined && e.pointerId !== p.id) return;
        suppressClick = true;
        if (suppressTimer) clearTimeout(suppressTimer);
        suppressTimer = setTimeout(function () {
          suppressTimer = null;
          suppressClick = false;
        }, 350);
        if (!p.long && !over) reveal(p.r, p.c);
      }

      function onClick(e) {
        if (suppressClick || over || destroyed) return;
        var p = closestCell(e.target);
        if (!p || isNaN(p.r) || isNaN(p.c)) return;
        reveal(p.r, p.c);
      }

      function onContextMenu(e) {
        e.preventDefault();
        if (over || destroyed) return;
        /* 长按已触发的场景：别把旗子再翻回去 */
        if (press && press.long) return;
        if (Date.now() - lastLongAt < 800) return;
        var p = closestCell(e.target);
        if (p && !isNaN(p.r) && !isNaN(p.c)) toggleFlag(p.r, p.c);
      }

      function switchDiff(i) {
        if (i === diff) return;
        diff = i;
        api.storage.set('diff', i);
        newGame();
        if (DIFFS[i].cols >= 20) api.toast('高级 16×30，横屏更爽');
      }

      function onRestart() {
        newGame();
        api.toast('已重新开局');
      }

      /* ---------------- 绑定 ---------------- */
      var savedDiff = api.storage.get('diff', 0);
      if (typeof savedDiff !== 'number' || savedDiff < 0 || savedDiff > 2) savedDiff = 0;
      diff = savedDiff;

      for (var di = 0; di < diffBtns.length; di++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            switchDiff(parseInt(btn.getAttribute('data-diff'), 10));
          });
        })(diffBtns[di]);
      }
      restartBtn.addEventListener('click', onRestart);
      grid.addEventListener('pointerdown', onPointerDown);
      grid.addEventListener('click', onClick);
      grid.addEventListener('contextmenu', onContextMenu);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', clearPress);

      var resizeTimer = null;
      function onResize() {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          resizeTimer = null;
          if (!destroyed) layout();
        }, 120);
      }
      window.addEventListener('resize', onResize);

      newGame();

      return {
        destroy: function () {
          destroyed = true;
          stopTimer();
          clearPress();
          if (suppressTimer) { clearTimeout(suppressTimer); suppressTimer = null; }
          if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = null; }
          try { grid.removeEventListener('pointerdown', onPointerDown); } catch (e1) {}
          try { grid.removeEventListener('click', onClick); } catch (e2) {}
          try { grid.removeEventListener('contextmenu', onContextMenu); } catch (e3) {}
          try { window.removeEventListener('pointermove', onPointerMove); } catch (e4) {}
          try { window.removeEventListener('pointerup', onPointerUp); } catch (e5) {}
          try { window.removeEventListener('pointercancel', clearPress); } catch (e6) {}
          try { window.removeEventListener('resize', onResize); } catch (e7) {}
          try { if (style.parentNode) style.parentNode.removeChild(style); } catch (e8) {}
          cells = [];
          cellEls = [];
        }
      };
    }
  });
})();
