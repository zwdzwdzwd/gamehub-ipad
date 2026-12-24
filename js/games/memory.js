/* 记忆翻牌 —— 4×4 共 16 张（8 对 emoji）；单人计时计步，双人轮流翻牌比分数 */
(function () {
  'use strict';

  var SIZE = 4;                 // 4×4
  var PAIRS = 8;                // 8 对 = 16 张
  var GAP = 8;                  // 卡片间距（与 CSS 的 gap 一致）
  var FLIP_MS = 200;            // 翻牌动画时长
  var PEEK_MS = 800;            // 不配对时停留多久再翻回
  var FACES = ['🍎', '🍇', '🍋', '🍉', '🍓', '🍒', '🥝', '🍍'];

  var CSS = [
    '.ghM-wrap{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;padding:2px 12px calc(12px + env(safe-area-inset-bottom,0px));}',
    '.ghM-hud{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:2px 0 10px;}',
    '.ghM-stats{flex:1 1 auto;display:flex;align-items:center;justify-content:space-around;gap:6px;min-width:0;}',
    '.ghM-duo-stats{display:none;}',
    '.ghM-wrap.dual .ghM-solo-stats{display:none;}',
    '.ghM-wrap.dual .ghM-duo-stats{display:flex;}',
    '.ghM-stat{display:flex;flex-direction:column;align-items:center;line-height:1.15;min-width:40px;}',
    '.ghM-stat i{font-style:normal;font-size:11px;color:#8b98a5;letter-spacing:.5px;white-space:nowrap;}',
    '.ghM-stat b{font-size:19px;font-weight:700;color:#e6edf3;font-variant-numeric:tabular-nums;}',
    '.ghM-stat.p1 b{color:#4ade80;transition:color .15s;}',
    '.ghM-stat.p2 b{color:#fb923c;transition:color .15s;}',
    '.ghM-stat.p1.on b{text-shadow:0 0 10px rgba(74,222,128,.85);}',
    '.ghM-stat.p2.on b{text-shadow:0 0 10px rgba(251,146,60,.85);}',
    '.ghM-turn{flex:0 0 auto;font-size:13px;font-weight:700;color:#22d3ee;padding:5px 10px;border-radius:999px;border:1px solid #24344a;background:#141b24;white-space:nowrap;}',
    '.ghM-turn.p1{color:#4ade80;border-color:#14532d;background:rgba(74,222,128,.10);}',
    '.ghM-turn.p2{color:#fb923c;border-color:#7c2d12;background:rgba(251,146,60,.10);}',
    '.ghM-mode{flex:0 0 auto;display:flex;align-items:center;gap:2px;padding:3px;border:1px solid #263244;border-radius:999px;background:#141b24;cursor:pointer;touch-action:manipulation;}',
    '.ghM-mode span{font-size:12px;font-weight:700;color:#8b98a5;padding:5px 9px;border-radius:999px;line-height:1;}',
    '.ghM-mode span.on{background:#3b82f6;color:#fff;}',
    '.ghM-board{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:2px 0 8px;}',
    '.ghM-grid{display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,1fr);gap:8px;font-size:52px;}',
    '.ghM-card{position:relative;padding:0;border:none;background:transparent;font-size:1em;perspective:700px;cursor:pointer;touch-action:none;',
    '-webkit-tap-highlight-color:transparent;}',
    '.ghM-inner{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .2s ease;will-change:transform;}',
    '.ghM-face{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;border-radius:14px;',
    'backface-visibility:hidden;-webkit-backface-visibility:hidden;overflow:hidden;line-height:1;}',
    '.ghM-back{background:linear-gradient(155deg,#1e2a3a,#26374d);border:1px solid #31465f;color:#5b7089;',
    'font-size:.55em;font-weight:800;box-shadow:inset 0 1px 0 rgba(255,255,255,.06);}',
    '.ghM-front{background:linear-gradient(155deg,#f8fafc,#dbe4ee);border:1px solid #c9d6e4;transform:rotateY(180deg);',
    'font-size:.9em;box-shadow:0 2px 6px rgba(0,0,0,.25);}',
    '.ghM-card.up .ghM-inner{transform:rotateY(180deg);}',
    '.ghM-card.done .ghM-front{background:linear-gradient(155deg,#d1fae5,#a7f3d0);border-color:#34d399;}',
    '.ghM-card.done{pointer-events:none;}',
    '.ghM-foot{flex:0 0 auto;display:flex;justify-content:center;padding:2px 0 4px;}',
    '.ghM-restart{border:1px solid #263244;background:#151b24;color:#8b98a5;border-radius:999px;padding:9px 24px;',
    'font-size:13px;cursor:pointer;touch-action:manipulation;}',
    '.ghM-restart:active{color:#e6edf3;border-color:#3b82f6;}'
  ].join('');

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function fmtTime(sec) {
    if (sec >= 60) {
      var m = Math.floor(sec / 60), s = sec - m * 60;
      return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
    }
    return sec.toFixed(1) + 's';
  }

  registerGame({
    id: 'memory',
    name: '记忆翻牌',
    icon: '🎴',
    desc: '翻牌配对，可双人对战',
    order: 13,
    mount: function (root, api) {
      /* ---------------- DOM ---------------- */
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var wrap = document.createElement('div');
      wrap.className = 'ghM-wrap solo';
      wrap.innerHTML = [
        '<div class="ghM-hud">',
        '  <div class="ghM-stats ghM-solo-stats">',
        '    <div class="ghM-stat"><i>用时</i><b data-k="time">0.0s</b></div>',
        '    <div class="ghM-stat"><i>步数</i><b data-k="moves">0</b></div>',
        '    <div class="ghM-stat"><i>配对</i><b data-k="pairs">0/8</b></div>',
        '  </div>',
        '  <div class="ghM-stats ghM-duo-stats">',
        '    <div class="ghM-stat p1" data-k="p1box"><i>P1</i><b data-k="p1">0</b></div>',
        '    <div class="ghM-turn p1" data-k="turn">轮到 P1</div>',
        '    <div class="ghM-stat p2" data-k="p2box"><i>P2</i><b data-k="p2">0</b></div>',
        '  </div>',
        '  <button type="button" class="ghM-mode" aria-label="切换单人双人">',
        '    <span data-m="solo">单人</span><span data-m="pvp">双人</span>',
        '  </button>',
        '</div>',
        '<div class="ghM-board"><div class="ghM-grid"></div></div>',
        '<div class="ghM-foot"><button type="button" class="ghM-restart">重新开始</button></div>'
      ].join('');
      root.appendChild(wrap);

      var board = wrap.querySelector('.ghM-board');
      var gridEl = wrap.querySelector('.ghM-grid');
      var modeBtn = wrap.querySelector('.ghM-mode');
      var restartBtn = wrap.querySelector('.ghM-restart');
      var hud = {
        time: wrap.querySelector('[data-k="time"]'),
        moves: wrap.querySelector('[data-k="moves"]'),
        pairs: wrap.querySelector('[data-k="pairs"]'),
        p1: wrap.querySelector('[data-k="p1"]'),
        p2: wrap.querySelector('[data-k="p2"]'),
        p1box: wrap.querySelector('[data-k="p1box"]'),
        p2box: wrap.querySelector('[data-k="p2box"]'),
        turn: wrap.querySelector('[data-k="turn"]')
      };
      var modeSpans = {
        solo: wrap.querySelector('[data-m="solo"]'),
        pvp: wrap.querySelector('[data-m="pvp"]')
      };

      /* ---------------- 状态 ---------------- */
      var mode = api.storage.get('mode', 'solo') === 'pvp' ? 'pvp' : 'solo';
      var cards = [];        // { el, face, done }
      var open = [];         // 当前翻开的牌索引
      var lock = false;      // 翻牌动画 / 亮牌等待中
      var moves = 0;         // 单人：翻牌尝试次数
      var matched = 0;       // 已配对对数
      var turn = 1;          // 双人：1 = P1，2 = P2
      var score = [0, 0];    // 双人比分
      var running = false;   // 单人计时进行中
      var finished = false;
      var elapsed = 0;       // 秒
      var startedAt = 0;
      var timer = 0;
      var timers = [];
      var rafId = 0;
      var layoutRetry = 0;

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
        timers = [];
        if (timer) { clearInterval(timer); timer = 0; }
      }

      /* ---------------- 布局 ---------------- */
      function layout() {
        rafId = 0;
        var bw = board.clientWidth || 0;
        var bh = board.clientHeight || 0;
        if (!bw || !bh) {
          if (layoutRetry++ < 40) scheduleLayout();
          return;
        }
        layoutRetry = 0;
        var cell = Math.floor(Math.min(
          (bw - GAP * (SIZE - 1)) / SIZE,
          (bh - GAP * (SIZE - 1)) / SIZE
        ));
        cell = Math.max(44, Math.min(cell, 148));
        var full = cell * SIZE + GAP * (SIZE - 1);
        gridEl.style.width = full + 'px';
        gridEl.style.height = full + 'px';
        gridEl.style.fontSize = Math.round(cell * 0.42) + 'px';
      }
      function scheduleLayout() {
        if (rafId) return;
        rafId = requestAnimationFrame(layout);
      }

      /* ---------------- 音/震反馈 ---------------- */
      function buzz(ms) { try { api.vibrate(ms); } catch (e) {} }

      /* ---------------- 渲染 ---------------- */
      function applyModeClass() {
        if (mode === 'pvp') {
          wrap.classList.add('dual');
          wrap.classList.remove('solo');
        } else {
          wrap.classList.remove('dual');
          wrap.classList.add('solo');
        }
        modeSpans.solo.classList.toggle('on', mode !== 'pvp');
        modeSpans.pvp.classList.toggle('on', mode === 'pvp');
      }

      function updateHud() {
        if (mode === 'pvp') {
          hud.p1.textContent = String(score[0]);
          hud.p2.textContent = String(score[1]);
          hud.turn.textContent = '轮到 P' + turn;
          hud.turn.className = 'ghM-turn p' + turn;
          hud.p1box.classList.toggle('on', turn === 1);
          hud.p2box.classList.toggle('on', turn === 2);
          if (!finished) api.setStatus('轮到 P' + turn);
        } else {
          hud.moves.textContent = String(moves);
          hud.pairs.textContent = matched + '/' + PAIRS;
          hud.time.textContent = fmtTime(elapsed);
        }
      }

      /* ---------------- 计时（单人） ---------------- */
      function startTimer() {
        if (running) return;
        running = true;
        startedAt = Date.now();
        timer = setInterval(function () {
          if (!running) return;
          elapsed = (Date.now() - startedAt) / 1000;
          hud.time.textContent = fmtTime(elapsed);
        }, 100);
      }
      function stopTimer() {
        running = false;
        if (timer) { clearInterval(timer); timer = 0; }
      }

      /* ---------------- 开新局 ---------------- */
      function newGame(nextMode) {
        if (nextMode) mode = nextMode;
        clearTimers();
        stopTimer();
        api.closeOverlays();

        turn = 1;
        score = [0, 0];
        moves = 0;
        matched = 0;
        open = [];
        lock = false;
        finished = false;
        running = false;
        elapsed = 0;

        applyModeClass();
        buildCards();
        updateHud();
        api.setStatus(mode === 'pvp' ? '轮到 P1' : '翻开两张相同的牌');
        scheduleLayout();
      }

      function buildCards() {
        gridEl.innerHTML = '';
        cards = [];
        var faces = shuffle(FACES.concat(FACES));
        for (var i = 0; i < faces.length; i++) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ghM-card';
          btn.setAttribute('data-idx', String(i));
          btn.setAttribute('data-face', faces[i]);
          btn.setAttribute('aria-label', '第 ' + (i + 1) + ' 张牌');
          btn.innerHTML = '<span class="ghM-inner">' +
            '<span class="ghM-face ghM-back">?</span>' +
            '<span class="ghM-face ghM-front"></span></span>';
          btn.querySelector('.ghM-front').textContent = faces[i];
          btn.addEventListener('click', onCardClick);
          gridEl.appendChild(btn);
          cards.push({ el: btn, face: faces[i], done: false });
        }
      }

      /* ---------------- 翻牌 ---------------- */
      function onCardClick(ev) {
        var idx = parseInt(ev.currentTarget.getAttribute('data-idx'), 10);
        flip(idx);
      }

      function flip(idx) {
        if (lock || finished) return;
        var c = cards[idx];
        if (!c || c.done || c.el.classList.contains('up')) return;

        if (mode !== 'pvp' && !running && !finished) startTimer();

        c.el.classList.add('up');
        open.push(idx);
        buzz(8);

        if (open.length < 2) {
          if (mode !== 'pvp') api.setStatus('再翻一张看看');
          return;
        }

        // 第二张：本次尝试成立
        moves++;
        var a = cards[open[0]];
        var b = cards[open[1]];

        if (a.face === b.face) {
          // —— 配对了：得分立刻 +1，同一人继续（双人） ——
          lock = true;
          matched++;
          if (mode === 'pvp') {
            score[turn - 1]++;
            updateHud();   // 状态行保持「轮到 PX」（同一人继续），只更新比分
          } else {
            updateHud();
            api.setStatus('配对成功！已找到 ' + matched + '/' + PAIRS + ' 对');
          }
          buzz(18);
          later(function () {
            a.done = b.done = true;
            a.el.classList.add('done');
            b.el.classList.add('done');
            open = [];
            lock = false;
            updateHud();
            checkEnd();
          }, FLIP_MS + 120);
        } else {
          // —— 没配对：立刻换人（双人），亮牌一会儿后翻回 ——
          lock = true;
          buzz(10);
          if (mode === 'pvp') {
            turn = turn === 1 ? 2 : 1;
            updateHud();
          } else {
            api.setStatus('没配对，再试试');
          }
          later(function () {
            a.el.classList.remove('up');
            b.el.classList.remove('up');
            open = [];
            lock = false;
          }, FLIP_MS + PEEK_MS);
        }
      }

      function checkEnd() {
        if (finished || matched < PAIRS) return;
        finished = true;
        stopTimer();
        later(showEnd, 350);
      }

      function showEnd() {
        if (mode === 'pvp') {
          var title = score[0] > score[1] ? 'P1 胜' : (score[1] > score[0] ? 'P2 胜' : '平局');
          api.setStatus(title + ' · P1 ' + score[0] + ' : ' + score[1] + ' P2');
          api.showResult(title, 'P1 ' + score[0] + ' : ' + score[1] + ' P2', [
            { label: '再来一局', primary: true, onClick: function () { newGame(); } },
            { label: '返回', onClick: function () { api.back(); } }
          ]);
        } else {
          var best = api.storage.get('bestTime', 0);
          var isNew = !best || elapsed < best;
          if (isNew) api.storage.set('bestTime', Math.round(elapsed * 10) / 10);
          var timeText = elapsed >= 60 ? fmtTime(elapsed) : (elapsed.toFixed(1) + ' 秒');
          api.setStatus('用时 ' + timeText + ' · ' + moves + ' 步');
          api.showResult('全部配对！', '用时 ' + timeText + ' · 共 ' + moves + ' 步' + (isNew ? ' · 新纪录！' : ''), [
            { label: '再来一局', primary: true, onClick: function () { newGame(); } },
            { label: '返回', onClick: function () { api.back(); } }
          ]);
        }
      }

      /* ---------------- 事件 ---------------- */
      modeBtn.addEventListener('click', function () {
        var next = mode === 'pvp' ? 'solo' : 'pvp';
        api.storage.set('mode', next);
        newGame(next);
      });
      restartBtn.addEventListener('click', function () { newGame(); });

      function onResize() { scheduleLayout(); }

      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', onResize);

      /* ---------------- 启动 ---------------- */
      newGame();

      return {
        destroy: function () {
          stopTimer();
          clearTimers();
          if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
          window.removeEventListener('resize', onResize);
          window.removeEventListener('orientationchange', onResize);
        }
      };
    }
  });
})();
