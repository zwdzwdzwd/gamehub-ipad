/* 打砖块 —— canvas 三关递进；手指拖动 / 左右按钮控制挡板，掉球扣命，清屏过关 */
(function () {
  'use strict';

  var COLS = 6;
  var LIVES = 3;
  var LEVELS = [
    { rows: 4, speed: 310 },   // 第 1 关：4 行
    { rows: 5, speed: 365 },   // 第 2 关：5 行，球更快
    { rows: 6, speed: 420 }    // 第 3 关：6 行，最快
  ];
  var COLORS = ['#ef4444', '#f59e0b', '#eab308', '#22c55e', '#3b82f6', '#a855f7'];

  var CSS = [
    '.ghB-wrap{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;padding:2px 12px calc(12px + env(safe-area-inset-bottom,0px));}',
    '.ghB-hud{flex:0 0 auto;display:flex;align-items:center;gap:16px;padding:2px 2px 8px;}',
    '.ghB-stat{display:flex;flex-direction:column;line-height:1.15;min-width:44px;}',
    '.ghB-stat i{font-style:normal;font-size:11px;color:#8b98a5;letter-spacing:.5px;}',
    '.ghB-stat b{font-size:19px;font-weight:700;color:#e6edf3;font-variant-numeric:tabular-nums;}',
    '.ghB-lives .on{color:#ef4444;letter-spacing:1px;}',
    '.ghB-lives .off{color:#3a4557;letter-spacing:1px;}',
    '.ghB-acts{display:flex;gap:8px;margin-left:auto;}',
    '.ghB-ic{width:42px;height:42px;border-radius:12px;border:1px solid #263244;background:#1b2330;color:#e6edf3;',
    'font-size:17px;line-height:1;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;touch-action:manipulation;}',
    '.ghB-ic:active{background:#2b3a50;border-color:#3b82f6;}',
    '.ghB-board{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:2px 0;}',
    '.ghB-board canvas{border-radius:16px;background:#0b0f15;display:block;touch-action:none;cursor:pointer;}',
    '.ghB-ctrl{flex:0 0 auto;display:flex;gap:10px;padding-top:10px;}',
    '.ghB-move{flex:1;height:62px;border:1px solid #263244;border-radius:16px;background:linear-gradient(180deg,#222c3c,#1b2330);',
    'color:#e6edf3;font-size:24px;line-height:1;display:flex;align-items:center;justify-content:center;gap:6px;padding:0;',
    'cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none;}',
    '.ghB-move span{font-size:11px;color:#8b98a5;font-weight:600;letter-spacing:1px;}',
    '.ghB-move:active{background:#2b3a50;border-color:#3b82f6;transform:translateY(1px);}'
  ].join('');

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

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

  function repeatStr(s, n) {
    var out = '';
    for (var i = 0; i < n; i++) out += s;
    return out;
  }

  registerGame({
    id: 'breakout',
    name: '打砖块',
    icon: '🧱',
    desc: '经典打砖块，三关递进',
    order: 14,
    mount: function (root, api) {
      /* ---------------- DOM ---------------- */
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var wrap = document.createElement('div');
      wrap.className = 'ghB-wrap';
      wrap.innerHTML = [
        '<div class="ghB-hud">',
        '  <div class="ghB-stat"><i>分数</i><b data-k="score">0</b></div>',
        '  <div class="ghB-stat"><i>生命</i><b class="ghB-lives" data-k="lives"><span class="on">❤❤❤</span></b></div>',
        '  <div class="ghB-stat"><i>关卡</i><b data-k="level">1/3</b></div>',
        '  <div class="ghB-acts">',
        '    <button type="button" class="ghB-ic" data-act="pause" aria-label="暂停">⏸</button>',
        '    <button type="button" class="ghB-ic" data-act="restart" aria-label="重新开始">↻</button>',
        '  </div>',
        '</div>',
        '<div class="ghB-board"><canvas></canvas></div>',
        '<div class="ghB-ctrl">',
        '  <button type="button" class="ghB-move" data-dir="-1" aria-label="挡板左移">◀<span>左移</span></button>',
        '  <button type="button" class="ghB-move" data-dir="1" aria-label="挡板右移">▶<span>右移</span></button>',
        '</div>'
      ].join('');
      root.appendChild(wrap);

      var board = wrap.querySelector('.ghB-board');
      var cv = wrap.querySelector('canvas');
      var pauseBtn = wrap.querySelector('[data-act="pause"]');
      var restartBtn = wrap.querySelector('[data-act="restart"]');
      var moveBtns = wrap.querySelectorAll('.ghB-move');
      var hud = {
        score: wrap.querySelector('[data-k="score"]'),
        lives: wrap.querySelector('[data-k="lives"]'),
        level: wrap.querySelector('[data-k="level"]')
      };

      /* ---------------- 状态 ---------------- */
      var W = 0, H = 0;
      var ctx = null;
      var paddle = { x: 0, y: 0, w: 100, h: 14 };
      var ball = { x: 0, y: 0, r: 8, vx: 0, vy: 0 };
      var bricks = [];
      var score = 0;
      var lives = LIVES;
      var levelIdx = 0;
      var state = 'serve';      // serve | play | clear | over
      var paused = false;
      var over = false;
      var ready = false;
      var dragging = false;
      var hold = { left: false, right: false };
      var raf = 0;
      var lastT = 0;
      var timers = [];
      var resizeTimer = 0;
      var best = 0;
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
        timers = [];
      }

      function levelSpeed() {
        // 按屏幕高度微调，保证不同机型上手感一致
        var k = clamp(H / 900, 0.85, 1.3);
        return LEVELS[levelIdx].speed * k;
      }

      /* ---------------- 画面尺寸 ---------------- */
      function measure() {
        var w = board.clientWidth || 0;
        var h = board.clientHeight || 0;
        if (!w || !h) return false;
        if (w === W && h === H) return true;
        var oldW = W, oldH = H;
        W = w;
        H = h;
        var dpr = Math.min(window.devicePixelRatio || 1, 3);
        cv.style.width = W + 'px';
        cv.style.height = H + 'px';
        cv.width = Math.max(1, Math.round(W * dpr));
        cv.height = Math.max(1, Math.round(H * dpr));
        ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (ready && oldW > 0 && oldH > 0) rescale(oldW, oldH);
        return true;
      }

      // 屏幕尺寸变化（横竖屏切换等）时按比例缩放，保留当前进度
      function rescale(oldW, oldH) {
        var sx = W / oldW, sy = H / oldH;
        paddle.w *= sx;
        paddle.h *= sy;
        paddle.x = clamp(paddle.x * sx, 0, W - paddle.w);
        paddle.y = H - 44;
        ball.x *= sx;
        ball.y *= sy;
        ball.r *= (sx + sy) / 2;
        ball.vx *= sx;
        ball.vy *= sy;
        for (var i = 0; i < bricks.length; i++) {
          var b = bricks[i];
          b.x *= sx; b.y *= sy; b.w *= sx; b.h *= sy;
        }
      }

      /* ---------------- 关卡 ---------------- */
      function setupGeometry() {
        var cfg = LEVELS[levelIdx];
        paddle.w = clamp(W * 0.27, 84, 150);
        paddle.h = 14;
        paddle.y = H - 44;
        paddle.x = (W - paddle.w) / 2;

        bricks = [];
        var padX = 10, gap = 6;
        var bw = (W - padX * 2 - gap * (COLS - 1)) / COLS;
        var bh = clamp(bw * 0.3, 18, 28);
        var top = Math.max(36, Math.round(H * 0.05));
        for (var r = 0; r < cfg.rows; r++) {
          for (var c = 0; c < COLS; c++) {
            bricks.push({
              x: padX + c * (bw + gap),
              y: top + r * (bh + gap),
              w: bw,
              h: bh,
              alive: true,
              color: COLORS[r % COLORS.length]
            });
          }
        }
        resetBall();
      }

      function resetBall() {
        clearTimers();
        ball.r = clamp(W * 0.016, 7, 10);
        ball.x = paddle.x + paddle.w / 2;
        ball.y = paddle.y - ball.r - 2;
        ball.vx = 0;
        ball.vy = 0;
        state = 'serve';
        later(launch, 1100);
      }

      function launch() {
        if (over || paused || state !== 'serve') return;
        var sp = levelSpeed();
        var a = (Math.random() * 0.7 - 0.35);   // 约 ±20° 斜着出发
        ball.vx = Math.sin(a) * sp;
        ball.vy = -Math.cos(a) * sp;
        state = 'play';
      }

      function newGame() {
        clearTimers();
        api.closeOverlays();
        over = false;
        paused = false;
        pauseBtn.textContent = '⏸';
        score = 0;
        lives = LIVES;
        levelIdx = 0;
        setupGeometry();
        updateHud();
        api.setStatus('第 1 关 · 拖动挡板接球');
      }

      /* ---------------- 逻辑更新 ---------------- */
      function update(dt) {
        var dir = (hold.left ? -1 : 0) + (hold.right ? 1 : 0);
        if (dir) paddle.x = clamp(paddle.x + dir * 640 * dt, 0, W - paddle.w);

        if (state === 'serve') {
          ball.x = paddle.x + paddle.w / 2;
          ball.y = paddle.y - ball.r - 2;
          return;
        }
        if (state !== 'play') return;

        // 左右墙
        ball.x += ball.vx * dt;
        if (ball.x - ball.r < 0) {
          ball.x = ball.r;
          ball.vx = Math.abs(ball.vx);
        } else if (ball.x + ball.r > W) {
          ball.x = W - ball.r;
          ball.vx = -Math.abs(ball.vx);
        }

        // 顶部
        ball.y += ball.vy * dt;
        if (ball.y - ball.r < 0) {
          ball.y = ball.r;
          ball.vy = Math.abs(ball.vy);
        }

        // 挡板反弹：按击中位置改变角度
        if (ball.vy > 0 &&
            ball.y + ball.r >= paddle.y && ball.y - ball.r <= paddle.y + paddle.h &&
            ball.x + ball.r >= paddle.x && ball.x - ball.r <= paddle.x + paddle.w) {
          ball.y = paddle.y - ball.r - 0.5;
          var rel = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
          rel = clamp(rel, -1, 1);
          var sp = levelSpeed();
          var ang = rel * 1.05;                 // 最大约 60°
          ball.vx = Math.sin(ang) * sp;
          ball.vy = -Math.abs(Math.cos(ang) * sp);
        }

        // 砖块碰撞（一帧最多撞一块）
        for (var i = 0; i < bricks.length; i++) {
          var b = bricks[i];
          if (!b.alive) continue;
          if (ball.x + ball.r <= b.x || ball.x - ball.r >= b.x + b.w ||
              ball.y + ball.r <= b.y || ball.y - ball.r >= b.y + b.h) continue;
          var ox = Math.min(ball.x + ball.r - b.x, b.x + b.w - (ball.x - ball.r));
          var oy = Math.min(ball.y + ball.r - b.y, b.y + b.h - (ball.y - ball.r));
          if (ox < oy) {
            ball.vx = -ball.vx;
            ball.x += ball.vx > 0 ? ox : -ox;
          } else {
            ball.vy = -ball.vy;
            ball.y += ball.vy > 0 ? oy : -oy;
          }
          b.alive = false;
          score += 10;
          updateHud();
          break;
        }

        // 掉球
        if (ball.y - ball.r > H) {
          loseLife();
          return;
        }

        // 清屏
        var alive = 0;
        for (var k = 0; k < bricks.length; k++) if (bricks[k].alive) alive++;
        if (alive === 0) levelClear();
      }

      function loseLife() {
        if (over || state === 'clear') return;
        lives--;
        updateHud();
        try { api.vibrate(30); } catch (e) {}
        if (lives <= 0) {
          over = true;
          state = 'over';
          showResult('游戏结束', '得分 ' + score + ' · 到达第 ' + (levelIdx + 1) + ' 关');
          api.setStatus('游戏结束 · 得分 ' + score);
        } else {
          api.setStatus('掉球！还剩 ' + lives + ' 条命');
          resetBall();
        }
      }

      function levelClear() {
        if (over || state !== 'play') return;
        state = 'clear';
        var bonus = 100 * (levelIdx + 1);
        score += bonus;
        updateHud();
        if (levelIdx + 1 < LEVELS.length) {
          api.setStatus('第 ' + (levelIdx + 1) + ' 关通过！+' + bonus + ' 分');
          later(function () {
            levelIdx++;
            setupGeometry();
            updateHud();
            api.setStatus('第 ' + (levelIdx + 1) + ' 关 · 球速加快');
          }, 1200);
        } else {
          api.setStatus('最后一关通过！');
          later(function () {
            over = true;
            state = 'over';
            showResult('全部通关！', '得分 ' + score + ' · 剩余 ' + lives + ' 条命');
            api.setStatus('通关！得分 ' + score);
          }, 900);
        }
      }

      function showResult(title, text) {
        var isNew = api.submitScore(score);
        if (isNew) best = score;
        api.setScore('最高 ' + best);
        var extra = isNew ? ' · 新纪录！' : '';
        api.showResult(title, text + extra, [
          { label: '再来一局', primary: true, onClick: newGame },
          { label: '返回', onClick: function () { api.back(); } }
        ]);
      }

      function updateHud() {
        hud.score.textContent = String(score);
        hud.level.textContent = (levelIdx + 1) + '/' + LEVELS.length;
        var on = Math.max(0, lives);
        var off = Math.max(0, LIVES - lives);
        hud.lives.innerHTML = '<span class="on">' + repeatStr('❤', on) + '</span>' +
          '<span class="off">' + repeatStr('♡', off) + '</span>';
      }

      /* ---------------- 绘制 ---------------- */
      function draw() {
        if (!ctx) return;
        ctx.fillStyle = '#0b0f15';
        ctx.fillRect(0, 0, W, H);

        // 砖块
        for (var i = 0; i < bricks.length; i++) {
          var b = bricks[i];
          if (!b.alive) continue;
          ctx.fillStyle = b.color;
          roundRectPath(ctx, b.x, b.y, b.w, b.h, 5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.24)';
          roundRectPath(ctx, b.x + 1, b.y + 1, Math.max(2, b.w - 2), Math.max(2, b.h * 0.26), 4);
          ctx.fill();
        }

        // 挡板
        var g = ctx.createLinearGradient(0, paddle.y, 0, paddle.y + paddle.h);
        g.addColorStop(0, '#7dd3fc');
        g.addColorStop(1, '#3b82f6');
        ctx.fillStyle = g;
        roundRectPath(ctx, paddle.x, paddle.y, paddle.w, paddle.h, paddle.h / 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.38)';
        roundRectPath(ctx, paddle.x + 3, paddle.y + 2, Math.max(2, paddle.w - 6), 3, 1.5);
        ctx.fill();

        // 球
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(34,211,238,.85)';
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (state === 'serve' && !paused && !over) {
          ctx.fillStyle = 'rgba(230,237,243,.42)';
          ctx.font = '14px -apple-system, "PingFang SC", sans-serif';
          ctx.fillText('点击画面发射', W / 2, H * 0.5);
        }

        if (paused) {
          ctx.fillStyle = 'rgba(6,9,14,.72)';
          ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = '#e6edf3';
          ctx.font = 'bold 24px -apple-system, "PingFang SC", sans-serif';
          ctx.fillText('已暂停', W / 2, H / 2 - 14);
          ctx.fillStyle = '#8b98a5';
          ctx.font = '14px -apple-system, "PingFang SC", sans-serif';
          ctx.fillText('点右上角 ▶ 继续', W / 2, H / 2 + 22);
        }
      }

      /* ---------------- 主循环 ---------------- */
      function loop(t) {
        raf = requestAnimationFrame(loop);
        if (!ready) {
          if (!measure()) return;   // 等布局稳定再开
          ready = true;
          newGame();
        }
        var dt = lastT ? Math.min((t - lastT) / 1000, 0.033) : 0.016;
        lastT = t;
        if (!paused && !over) update(dt);
        draw();
      }

      /* ---------------- 输入 ---------------- */
      function localX(ev) {
        var r = cv.getBoundingClientRect();
        if (!r.width) return W / 2;
        return (ev.clientX - r.left) * (W / r.width);
      }
      function setPaddleCenter(x) {
        paddle.x = clamp(x - paddle.w / 2, 0, W - paddle.w);
      }

      function onPointerDown(ev) {
        if (over) return;
        dragging = true;
        try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
        setPaddleCenter(localX(ev));
        if (state === 'serve' && !paused) launch();
        if (ev.cancelable) ev.preventDefault();
      }
      function onPointerMove(ev) {
        if (!dragging || over) return;
        setPaddleCenter(localX(ev));
        if (ev.cancelable) ev.preventDefault();
      }
      function onPointerUp() { dragging = false; }

      function releaseAll() {
        dragging = false;
        hold.left = false;
        hold.right = false;
      }

      function bindMove(btn) {
        var dir = parseInt(btn.getAttribute('data-dir'), 10) < 0 ? -1 : 1;
        var key = dir < 0 ? 'left' : 'right';
        btn.addEventListener('pointerdown', function (ev) {
          if (over) return;
          hold[key] = true;
          try { btn.setPointerCapture(ev.pointerId); } catch (e) {}
          if (ev.cancelable) ev.preventDefault();
        });
        btn.addEventListener('pointerup', function () { hold[key] = false; });
        btn.addEventListener('pointercancel', function () { hold[key] = false; });
        btn.addEventListener('pointerleave', function () { hold[key] = false; });
        btn.addEventListener('click', function () {
          // 单击也小幅移动，便于快速点按（也方便自动化测试）
          if (W) paddle.x = clamp(paddle.x + dir * 36, 0, W - paddle.w);
        });
      }

      function togglePause() {
        if (over) return;
        paused = !paused;
        pauseBtn.textContent = paused ? '▶' : '⏸';
        if (paused) {
          api.setStatus('已暂停');
        } else {
          api.setStatus('第 ' + (levelIdx + 1) + ' 关 · 拖动挡板接球');
          if (state === 'serve') later(launch, 600);
        }
      }

      function onKeyDown(ev) {
        if (ev.key === 'ArrowLeft') { hold.left = true; ev.preventDefault(); }
        else if (ev.key === 'ArrowRight') { hold.right = true; ev.preventDefault(); }
        else if (ev.key === ' ' || ev.key === 'Spacebar') { togglePause(); ev.preventDefault(); }
      }
      function onKeyUp(ev) {
        if (ev.key === 'ArrowLeft') hold.left = false;
        else if (ev.key === 'ArrowRight') hold.right = false;
      }

      function onResize() {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          resizeTimer = 0;
          measure();
        }, 120);
      }

      /* ---------------- 绑定 ---------------- */
      cv.addEventListener('pointerdown', onPointerDown);
      cv.addEventListener('pointermove', onPointerMove);
      cv.addEventListener('pointerup', onPointerUp);
      cv.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('pointerup', releaseAll);
      window.addEventListener('pointercancel', releaseAll);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', onResize);

      pauseBtn.addEventListener('click', togglePause);
      restartBtn.addEventListener('click', function () { newGame(); });
      for (var bi = 0; bi < moveBtns.length; bi++) bindMove(moveBtns[bi]);

      if (best) api.setScore('最高 ' + best);
      updateHud();

      /* ---------------- 启动 ---------------- */
      raf = requestAnimationFrame(loop);

      return {
        destroy: function () {
          if (raf) { cancelAnimationFrame(raf); raf = 0; }
          clearTimers();
          clearTimeout(resizeTimer);
          cv.removeEventListener('pointerdown', onPointerDown);
          cv.removeEventListener('pointermove', onPointerMove);
          cv.removeEventListener('pointerup', onPointerUp);
          cv.removeEventListener('pointercancel', onPointerUp);
          window.removeEventListener('pointerup', releaseAll);
          window.removeEventListener('pointercancel', releaseAll);
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('resize', onResize);
          window.removeEventListener('orientationchange', onResize);
        }
      };
    }
  });
})();
