/* 数独 —— 9×9，随机生成唯一解题目，候选数 / 冲突标红 / 提示 / 计时 / 暂停 */
(function () {
  'use strict';

  /* ================= 数独生成器（随机终盘 + 挖洞验证唯一解） ================= */
  var ALL = 511;
  var POP = (function () {
    var p = [0], i, x, n;
    for (i = 1; i < 512; i++) { x = i; n = 0; while (x) { n += x & 1; x >>= 1; } p[i] = n; }
    return p;
  })();

  function boxOf(i) { return ((i / 9 | 0) / 3 | 0) * 3 + ((i % 9) / 3 | 0); }
  function bitOf(v) { return 1 << (v - 1); }
  function digitOf(bit) { var v = 1; while (!(bit & 1)) { bit >>= 1; v++; } return v; }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.random() * (i + 1) | 0, t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /** 随机生成一个完整解 */
  function fullSolution() {
    var g = new Array(81), rows = new Array(9).fill(0), cols = new Array(9).fill(0), bx = new Array(9).fill(0);
    function dfs(pos) {
      if (pos >= 81) return true;
      var r = pos / 9 | 0, c = pos % 9, b = boxOf(pos);
      var avail = ALL & ~(rows[r] | cols[c] | bx[b]);
      var cand = [], v;
      for (v = 1; v <= 9; v++) if (avail & bitOf(v)) cand.push(v);
      shuffle(cand);
      for (var k = 0; k < cand.length; k++) {
        v = cand[k];
        var m = bitOf(v);
        g[pos] = v; rows[r] |= m; cols[c] |= m; bx[b] |= m;
        if (dfs(pos + 1)) return true;
        g[pos] = 0; rows[r] ^= m; cols[c] ^= m; bx[b] ^= m;
      }
      return false;
    }
    dfs(0);
    return g;
  }

  /** 数解个数（最多数到 limit 个），用于唯一解验证 */
  function countSolutions(g, limit) {
    var rows = new Array(9).fill(0), cols = new Array(9).fill(0), bx = new Array(9).fill(0), i;
    for (i = 0; i < 81; i++) {
      var v = g[i];
      if (!v) continue;
      var m = bitOf(v), r = i / 9 | 0, c = i % 9, b = boxOf(i);
      if ((rows[r] | cols[c] | bx[b]) & m) return 0;
      rows[r] |= m; cols[c] |= m; bx[b] |= m;
    }
    var count = 0;
    function dfs() {
      if (count >= limit) return;
      var best = -1, bestMask = 0, bestN = 10, j;
      for (var k = 0; k < 81; k++) {
        if (g[k]) continue;
        var rr = k / 9 | 0, cc = k % 9, bb = boxOf(k);
        var avail = ALL & ~(rows[rr] | cols[cc] | bx[bb]);
        var n = POP[avail];
        if (!n) return;
        if (n < bestN) { bestN = n; best = k; bestMask = avail; if (n === 1) break; }
      }
      if (best < 0) { count++; return; }
      var r2 = best / 9 | 0, c2 = best % 9, b2 = boxOf(best), mask = bestMask;
      while (mask) {
        var bit = mask & -mask; mask ^= bit;
        g[best] = digitOf(bit); rows[r2] |= bit; cols[c2] |= bit; bx[b2] |= bit;
        dfs();
        g[best] = 0; rows[r2] ^= bit; cols[c2] ^= bit; bx[b2] ^= bit;
        if (count >= limit) return;
      }
    }
    dfs();
    return count;
  }

  /** 随机挖洞到目标提示数，保证唯一解 */
  function makePuzzle(clues) {
    var sol = fullSolution();
    var puzzle = sol.slice();
    var order = [], remaining = 81, i;
    for (i = 0; i < 81; i++) order.push(i);
    shuffle(order);
    for (i = 0; i < order.length; i++) {
      if (remaining <= clues) break;
      var idx = order[i], bak = puzzle[idx];
      puzzle[idx] = 0;
      if (countSolutions(puzzle, 2) !== 1) puzzle[idx] = bak; else remaining--;
    }
    return { puzzle: puzzle, solution: sol, clues: remaining };
  }

  function fmt(sec) {
    var t = Math.max(0, Math.floor(sec));
    var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    var mm = (m < 10 ? '0' : '') + m, ss = (s < 10 ? '0' : '') + s;
    return h ? (h + ':' + mm + ':' + ss) : (mm + ':' + ss);
  }

  /* ================= 样式 ================= */
  var CSS = [
    '.ghS-wrap{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;',
    'padding:0 10px calc(8px + env(safe-area-inset-bottom,0px));gap:6px;}',
    '.ghS-hud{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding-top:2px;}',
    '.ghS-seg{display:flex;padding:2px;border:1px solid #263244;border-radius:10px;background:#141b24;}',
    '.ghS-seg button{border:0;background:transparent;color:#8b98a5;font-size:13px;font-weight:700;padding:6px 13px;border-radius:8px;cursor:pointer;line-height:1.2;}',
    '.ghS-seg button.on{background:#3b82f6;color:#fff;}',
    '.ghS-ico{margin-left:auto;height:34px;padding:0 13px;border:1px solid #263244;border-radius:10px;',
    'background:#1b2330;color:#e6edf3;font-size:15px;font-weight:600;cursor:pointer;line-height:1.2;}',
    '.ghS-ico:active{background:#26344a;}',
    '.ghS-board-wrap{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:2px 0;}',
    '.ghS-board{display:grid;grid-template-columns:repeat(9,1fr);grid-template-rows:repeat(9,1fr);',
    'background:#0f151d;border:2px solid #5b7090;border-radius:10px;overflow:hidden;',
    'font-size:22px;font-variant-numeric:tabular-nums;}',
    '.ghS-cell{position:relative;display:flex;align-items:center;justify-content:center;line-height:1;',
    'border-right:1px solid #253545;border-bottom:1px solid #253545;color:#7cbcff;font-weight:600;',
    'cursor:pointer;overflow:hidden;transition:background .06s;}',
    '.ghS-cell:nth-child(9n){border-right:0;}',
    '.ghS-cell:nth-child(n+73){border-bottom:0;}',
    '.ghS-cell.bR{border-right:2px solid #5b7090;}',
    '.ghS-cell.bB{border-bottom:2px solid #5b7090;}',
    '.ghS-cell.given{color:#e6edf3;font-weight:700;}',
    '.ghS-cell.peer{background:#1c2838;}',
    '.ghS-cell.same{background:#253a54;}',
    '.ghS-cell.sel{background:#1f4370;box-shadow:inset 0 0 0 3px #3b82f6;}',
    '.ghS-cell.hint{color:#34d399;}',
    '.ghS-cell.conflict{color:#ff6b6b;background:rgba(239,68,68,.22);}',
    '.ghS-notes{position:absolute;inset:0;display:grid;grid-template-columns:repeat(3,1fr);',
    'grid-template-rows:repeat(3,1fr);font-size:.42em;color:#8296ad;font-weight:600;}',
    '.ghS-notes i{display:flex;align-items:center;justify-content:center;font-style:normal;line-height:1;}',
    '.ghS-mask{position:absolute;inset:0;z-index:9;display:none;align-items:center;justify-content:center;',
    'background:rgba(6,9,14,.88);border-radius:16px;}',
    '.ghS-wrap.paused .ghS-mask{display:flex;}',
    '.ghS-mask-box{display:flex;flex-direction:column;align-items:center;gap:14px;}',
    '.ghS-mask-box b{font-size:24px;letter-spacing:2px;}',
    '.ghS-mask-box button{border:0;border-radius:12px;background:#3b82f6;color:#fff;font-size:16px;',
    'font-weight:700;padding:12px 42px;cursor:pointer;}',
    '.ghS-tools{flex:0 0 auto;display:flex;gap:6px;}',
    '.ghS-tool{flex:1;height:38px;display:flex;align-items:center;justify-content:center;gap:4px;',
    'border:1px solid #263244;border-radius:10px;background:#1b2330;color:#c3cedb;font-size:13px;',
    'font-weight:600;cursor:pointer;padding:0 4px;white-space:nowrap;}',
    '.ghS-tool:active{background:#26344a;}',
    '.ghS-tool.on{background:rgba(59,130,246,.18);border-color:#3b82f6;color:#8fc0ff;}',
    '.ghS-tool b{color:#f59e0b;font-weight:700;}',
    '.ghS-pad{flex:0 0 auto;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding-bottom:2px;}',
    '.ghS-key{height:44px;border:1px solid #263244;border-radius:12px;',
    'background:linear-gradient(180deg,#232d3d,#1b2330);color:#e6edf3;font-size:21px;font-weight:700;',
    'font-variant-numeric:tabular-nums;cursor:pointer;padding:0;line-height:1;}',
    '.ghS-key:active{background:#2b3a50;border-color:#3b82f6;}',
    '.ghS-key.erase{font-size:19px;}',
    '.ghS-key.done{color:#4a5a70;background:#161f2b;}'
  ].join('');

  var LEVELS = { easy: { name: '简单', clues: 42 }, medium: { name: '中等', clues: 30 } };
  var HINT_MAX = 3;

  registerGame({
    id: 'sudoku',
    name: '数独',
    icon: '🧩',
    desc: '9×9 随机生成 · 唯一解',
    order: 11,
    mount: function (root, api) {
      /* ---------------- DOM ---------------- */
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var wrap = document.createElement('div');
      wrap.className = 'ghS-wrap';
      wrap.innerHTML = [
        '<div class="ghS-hud">',
        '  <div class="ghS-seg">',
        '    <button type="button" data-lv="easy">简单</button>',
        '    <button type="button" data-lv="medium">中等</button>',
        '  </div>',
        '  <button type="button" class="ghS-ico" data-act="pause">⏸ 暂停</button>',
        '</div>',
        '<div class="ghS-board-wrap"><div class="ghS-board"></div></div>',
        '<div class="ghS-tools">',
        '  <button type="button" class="ghS-tool" data-act="hint">💡 提示 <b data-k="hint">3</b></button>',
        '  <button type="button" class="ghS-tool" data-act="note">✏️ 候选</button>',
        '  <button type="button" class="ghS-tool" data-act="restart">↺ 重开</button>',
        '  <button type="button" class="ghS-tool" data-act="new">＋ 新题</button>',
        '</div>',
        '<div class="ghS-pad">',
        '  <button type="button" class="ghS-key" data-d="1">1</button>',
        '  <button type="button" class="ghS-key" data-d="2">2</button>',
        '  <button type="button" class="ghS-key" data-d="3">3</button>',
        '  <button type="button" class="ghS-key" data-d="4">4</button>',
        '  <button type="button" class="ghS-key" data-d="5">5</button>',
        '  <button type="button" class="ghS-key" data-d="6">6</button>',
        '  <button type="button" class="ghS-key" data-d="7">7</button>',
        '  <button type="button" class="ghS-key" data-d="8">8</button>',
        '  <button type="button" class="ghS-key" data-d="9">9</button>',
        '  <button type="button" class="ghS-key erase" data-act="erase">⌫</button>',
        '</div>',
        '<div class="ghS-mask"><div class="ghS-mask-box">',
        '  <b>已暂停</b>',
        '  <button type="button" data-act="resume">继续</button>',
        '</div></div>'
      ].join('');
      root.appendChild(wrap);

      var boardEl = wrap.querySelector('.ghS-board');
      var boardWrap = wrap.querySelector('.ghS-board-wrap');
      var segBtns = wrap.querySelectorAll('.ghS-seg button');
      var pauseBtn = wrap.querySelector('[data-act="pause"]');
      var hintLabel = wrap.querySelector('[data-k="hint"]');
      var noteBtn = wrap.querySelector('[data-act="note"]');
      var cells = [];

      (function buildCells() {
        for (var i = 0; i < 81; i++) {
          var c = document.createElement('div');
          var cls = 'ghS-cell';
          var r = i / 9 | 0, col = i % 9;
          if (col % 3 === 2 && col < 8) cls += ' bR';
          if (r % 3 === 2 && r < 8) cls += ' bB';
          c.className = cls;
          c.setAttribute('data-i', String(i));
          boardEl.appendChild(c);
          cells.push(c);
        }
      })();

      /* ---------------- 状态 ---------------- */
      var level = 'easy';
      var puzzle0 = [];      // 初始题面（0 = 空）
      var solution = [];
      var grid = [];
      var given = [];
      var notes = [];
      var hintCells = [];
      var sel = -1;
      var hintLeft = HINT_MAX;
      var noteMode = false;
      var paused = false;
      var finished = false;
      var baseSec = 0;
      var runSince = 0;
      var timerId = 0;
      var ro = null;
      var pendingTimer = 0;

      /* ---------------- 冲突 / 渲染 ---------------- */
      function findConflicts() {
        var bad = new Array(81).fill(false), i, v, idx, r, c, b;
        function markGroup(list) {
          var map = {};
          for (var k = 0; k < list.length; k++) {
            var p = list[k], val = grid[p];
            if (!val) continue;
            (map[val] || (map[val] = [])).push(p);
          }
          for (var key in map) {
            if (!map.hasOwnProperty(key)) continue;
            var arr = map[key];
            if (arr.length > 1) for (var j = 0; j < arr.length; j++) bad[arr[j]] = true;
          }
        }
        for (r = 0; r < 9; r++) {
          var row = [], col = [];
          for (c = 0; c < 9; c++) { row.push(r * 9 + c); col.push(c * 9 + r); }
          markGroup(row); markGroup(col);
        }
        var boxList = [];
        for (b = 0; b < 9; b++) {
          var list = [], br = (b / 3 | 0) * 3, bc = (b % 3) * 3;
          for (r = 0; r < 3; r++) for (c = 0; c < 3; c++) list.push((br + r) * 9 + bc + c);
          boxList.push(list);
        }
        for (b = 0; b < 9; b++) markGroup(boxList[b]);
        return bad;
      }

      function notesHTML(mask) {
        var s = '<div class="ghS-notes">';
        for (var d = 1; d <= 9; d++) s += '<i>' + ((mask & bitOf(d)) ? d : '') + '</i>';
        return s + '</div>';
      }

      function renderPad() {
        var cnt = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (var i = 0; i < 81; i++) if (grid[i]) cnt[grid[i]]++;
        var keys = wrap.querySelectorAll('.ghS-key[data-d]');
        for (var k = 0; k < keys.length; k++) {
          var d = +keys[k].getAttribute('data-d');
          keys[k].classList.toggle('done', cnt[d] >= 9);
        }
      }

      function render() {
        var bad = findConflicts();
        var selV = sel >= 0 ? grid[sel] : 0;
        var sr = sel >= 0 ? (sel / 9 | 0) : -1;
        var sc = sel >= 0 ? sel % 9 : -1;
        var sb = sel >= 0 ? boxOf(sel) : -1;
        for (var i = 0; i < 81; i++) {
          var cell = cells[i];
          var peer = sel >= 0 && i !== sel && ((i / 9 | 0) === sr || i % 9 === sc || boxOf(i) === sb);
          cell.classList.toggle('peer', peer);
          cell.classList.toggle('sel', i === sel);
          cell.classList.toggle('same', !!selV && grid[i] === selV && i !== sel);
          cell.classList.toggle('conflict', !!bad[i]);
          cell.classList.toggle('given', !!given[i]);
          cell.classList.toggle('hint', !!hintCells[i]);
          if (grid[i]) cell.textContent = String(grid[i]);
          else if (notes[i]) cell.innerHTML = notesHTML(notes[i]);
          else cell.textContent = '';
        }
        renderPad();
      }

      /* ---------------- 计时 / 状态栏 ---------------- */
      function elapsedNow() {
        return baseSec + (runSince ? (Date.now() - runSince) / 1000 : 0);
      }

      function tick() {
        if (paused || finished) return;
        api.setScore(fmt(elapsedNow()));
      }

      function startTimer() {
        stopTimer();
        baseSec = 0;
        runSince = Date.now();
        timerId = setInterval(tick, 250);
        tick();
      }

      function stopTimer() {
        if (timerId) { clearInterval(timerId); timerId = 0; }
        if (runSince) { baseSec += (Date.now() - runSince) / 1000; runSince = 0; }
      }

      function updateStatus(extra) {
        if (paused) { api.setStatus('已暂停 · 点「继续」恢复'); return; }
        var parts = [LEVELS[level].name, '提示 ' + hintLeft];
        var best = api.storage.get('best_' + level, 0);
        if (best) parts.push('最佳 ' + fmt(best));
        if (extra) parts.push(extra);
        api.setStatus(parts.join(' · '));
      }

      /* ---------------- 计时控制 ---------------- */
      function pause() {
        if (paused || finished) return;
        pauseBtn.textContent = '▶ 继续';
        paused = true;
        stopTimer();
        wrap.classList.add('paused');
        updateStatus();
      }

      function resume() {
        if (!paused) return;
        paused = false;
        pauseBtn.textContent = '⏸ 暂停';
        runSince = Date.now();
        if (!timerId) timerId = setInterval(tick, 250);
        wrap.classList.remove('paused');
        updateStatus();
      }

      /* ---------------- 输入 ---------------- */
      function setDigit(v) {
        if (finished || paused || sel < 0) return;
        if (given[sel]) { api.toast('题目数字不可修改'); return; }
        if (noteMode) {
          if (grid[sel]) return;
          notes[sel] ^= bitOf(v);
          api.vibrate(6);
        } else {
          grid[sel] = v;
          notes[sel] = 0;
          hintCells[sel] = 0;
          var bad = findConflicts();
          if (bad[sel]) api.vibrate(20);
        }
        render();
        checkComplete();
      }

      function erase() {
        if (finished || paused || sel < 0) return;
        if (given[sel]) { api.toast('题目数字不可修改'); return; }
        grid[sel] = 0;
        notes[sel] = 0;
        hintCells[sel] = 0;
        render();
      }

      function hint() {
        if (finished || paused) return;
        if (hintLeft <= 0) { api.toast('提示次数已用完'); return; }
        var target = -1;
        if (sel >= 0 && !grid[sel]) target = sel;
        if (target < 0) {
          var empties = [];
          for (var i = 0; i < 81; i++) if (!grid[i]) empties.push(i);
          if (!empties.length) return;
          target = empties[Math.random() * empties.length | 0];
        }
        grid[target] = solution[target];
        notes[target] = 0;
        hintCells[target] = 1;
        sel = target;
        hintLeft--;
        hintLabel.textContent = String(hintLeft);
        api.vibrate(12);
        render();
        updateStatus();
        checkComplete();
      }

      /* ---------------- 完成 ---------------- */
      function checkComplete() {
        if (finished) return;
        for (var i = 0; i < 81; i++) if (!grid[i]) return;
        var bad = findConflicts();
        for (var j = 0; j < 81; j++) if (bad[j]) return;
        win();
      }

      function win() {
        finished = true;
        stopTimer();
        var used = Math.floor(elapsedNow());
        api.setScore(fmt(used));
        var key = 'best_' + level;
        var prevBest = api.storage.get(key, 0);
        var isNew = !prevBest || used < prevBest;
        if (isNew) api.storage.set(key, used);
        api.vibrate(40);
        api.showResult('完成！', '用时 ' + fmt(used) + ' · 难度 ' + LEVELS[level].name + (isNew ? ' · 新纪录' : ''), [
          { label: '再来一局', primary: true, onClick: function () { newGame(); } },
          { label: '返回', onClick: function () { api.back(); } }
        ]);
      }

      /* ---------------- 开局 ---------------- */
      function newGame() {
        api.closeOverlays();
        var p = makePuzzle(LEVELS[level].clues);
        puzzle0 = p.puzzle;
        solution = p.solution;
        restartPuzzle();
      }

      function restartPuzzle() {
        api.closeOverlays();
        if (timerId) { clearInterval(timerId); timerId = 0; }
        runSince = 0;
        baseSec = 0;
        finished = false;
        paused = false;
        wrap.classList.remove('paused');
        pauseBtn.textContent = '⏸ 暂停';
        sel = -1;
        hintLeft = HINT_MAX;
        hintLabel.textContent = String(HINT_MAX);
        noteMode = false;
        noteBtn.classList.remove('on');
        grid = puzzle0.slice();
        given = [];
        notes = [];
        hintCells = [];
        for (var i = 0; i < 81; i++) {
          given.push(!!puzzle0[i]);
          notes.push(0);
          hintCells.push(0);
        }
        startTimer();
        layout();
        render();
        updateStatus();
        if (api.setScore) api.setScore('00:00');
      }

      function setLevel(lv) {
        if (!LEVELS[lv]) return;
        level = lv;
        api.storage.set('level', lv);
        for (var i = 0; i < segBtns.length; i++) {
          segBtns[i].classList.toggle('on', segBtns[i].getAttribute('data-lv') === lv);
        }
        newGame();
      }

      /* ---------------- 布局 ---------------- */
      function layout() {
        var w = boardWrap.clientWidth || wrap.clientWidth || 320;
        var h = boardWrap.clientHeight || 320;
        var size = Math.floor(Math.min(w, h)) - 2;
        if (size < 200) size = Math.max(200, Math.floor(Math.min(w || 320, h || 320)));
        boardEl.style.width = size + 'px';
        boardEl.style.height = size + 'px';
        boardEl.style.fontSize = Math.max(13, Math.round(size / 9 * 0.52)) + 'px';
      }

      /* ---------------- 事件 ---------------- */
      function onBoardClick(e) {
        var node = e.target;
        while (node && node !== boardEl && !(node.getAttribute && node.getAttribute('data-i') !== null)) node = node.parentNode;
        if (!node || node === boardEl) return;
        var idx = +(node.getAttribute('data-i'));
        if (isNaN(idx)) return;
        if (paused) { api.toast('游戏已暂停'); return; }
        sel = idx;
        render();
      }

      function onPadClick(e) {
        var node = e.target;
        while (node && node !== wrap && !(node.getAttribute && (node.getAttribute('data-d') || node.getAttribute('data-act')))) node = node.parentNode;
        if (!node || node === wrap) return;
        var d = node.getAttribute('data-d');
        if (d) { setDigit(+d); return; }
        var act = node.getAttribute('data-act');
        if (act === 'erase') erase();
        else if (act === 'hint') hint();
        else if (act === 'note') {
          noteMode = !noteMode;
          noteBtn.classList.toggle('on', noteMode);
          api.toast(noteMode ? '候选模式：点数字标记候选' : '候选模式已关闭');
        } else if (act === 'restart') {
          restartPuzzle();
          api.toast('已重新开始本局');
        } else if (act === 'new') {
          newGame();
          api.toast('已生成新题目');
        } else if (act === 'pause') {
          pause();
        } else if (act === 'resume') {
          resume();
        }
      }

      function onSegClick(e) {
        var lv = e.currentTarget.getAttribute('data-lv');
        if (lv === level) return;
        setLevel(lv);
        api.toast('难度：' + LEVELS[lv].name + ' · 已生成新题');
      }

      function onVisibility() {
        if (document.hidden && !paused && !finished) pause();
      }

      boardEl.addEventListener('click', onBoardClick);
      wrap.addEventListener('click', onPadClick);
      for (var si = 0; si < segBtns.length; si++) segBtns[si].addEventListener('click', onSegClick);
      window.addEventListener('resize', layout);
      document.addEventListener('visibilitychange', onVisibility);
      if (window.ResizeObserver) {
        ro = new ResizeObserver(function () { layout(); });
        ro.observe(boardWrap);
      }

      /* ---------------- 启动 ---------------- */
      var savedLevel = 'easy';
      try { savedLevel = api.storage.get('level', 'easy'); } catch (e) {}
      if (!LEVELS[savedLevel]) savedLevel = 'easy';
      setLevel(savedLevel);
      layout();
      pendingTimer = setTimeout(layout, 80);

      return {
        destroy: function () {
          stopTimer();
          if (pendingTimer) { clearTimeout(pendingTimer); pendingTimer = 0; }
          if (ro && ro.disconnect) { try { ro.disconnect(); } catch (e) {} ro = null; }
          boardEl.removeEventListener('click', onBoardClick);
          wrap.removeEventListener('click', onPadClick);
          for (var i = 0; i < segBtns.length; i++) segBtns[i].removeEventListener('click', onSegClick);
          window.removeEventListener('resize', layout);
          document.removeEventListener('visibilitychange', onVisibility);
          try { api.closeOverlays(); } catch (e) {}
          if (style.parentNode) style.parentNode.removeChild(style);
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        }
      };
    }
  });
})();
