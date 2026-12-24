/* 贪吃蛇 —— 20×20 网格；单人划动操控，双人同机对战（P1 划动、P2 方向键） */
(function () {
  'use strict';

  var N = 20;
  var P1_COLORS = { head: '#4ade80', tail: '#15803d' };
  var P2_COLORS = { head: '#fb923c', tail: '#9a3412' };
  var DUAL_STEP = 170;
  var SOLO_BASE = 165, SOLO_MIN = 70, SOLO_DEC = 11;

  var CSS = [
    '.ghS-wrap{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;padding:2px 12px calc(10px + env(safe-area-inset-bottom,0px));}',
    '.ghS-hud{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:2px 0 8px;}',
    '.ghS-hud-solo,.ghS-hud-duo{flex:1 1 auto;display:flex;align-items:center;justify-content:space-around;gap:10px;min-width:0;}',
    '.ghS-hud-duo{display:none;}',
    '.ghS-wrap.dual .ghS-hud-solo{display:none;}',
    '.ghS-wrap.dual .ghS-hud-duo{display:flex;}',
    '.ghS-stat{display:flex;flex-direction:column;align-items:center;line-height:1.15;}',
    '.ghS-stat i{font-style:normal;font-size:11px;color:#8b98a5;letter-spacing:.5px;white-space:nowrap;}',
    '.ghS-stat b{font-size:20px;font-weight:700;color:#e6edf3;font-variant-numeric:tabular-nums;}',
    '.ghS-stat b.hi{color:#22d3ee;}',
    '.ghS-stat.p1 b{color:#4ade80;}',
    '.ghS-stat.p2 b{color:#fb923c;}',
    '.ghS-stat b.dead{color:#ef4444;font-size:15px;}',
    '.ghS-mode{flex:0 0 auto;display:flex;align-items:center;gap:2px;padding:3px;border:1px solid #263244;border-radius:999px;background:#141b24;cursor:pointer;touch-action:manipulation;}',
    '.ghS-mode span{font-size:12px;font-weight:700;color:#8b98a5;padding:5px 9px;border-radius:999px;line-height:1;}',
    '.ghS-mode span.on{background:#3b82f6;color:#fff;}',
    '.ghS-board{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:2px 0;}',
    '.ghS-board canvas{border:1px solid #263244;border-radius:16px;background:#0b0f15;}',
    '.ghS-hint{display:none;flex:0 0 auto;text-align:center;font-size:11px;color:#8b98a5;padding-top:8px;letter-spacing:.3px;}',
    '.ghS-wrap.dual .ghS-hint{display:block;}',
    '.ghS-pad{flex:0 0 auto;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding-top:10px;width:100%;max-width:420px;margin:0 auto;grid-template-areas:". up ." "left pause right" ". down .";}',
    '.ghS-wrap.dual .ghS-pad{display:none;}',
    '.ghS-p2pad{display:none;flex:0 0 auto;grid-template-columns:repeat(4,1fr) 58px;gap:8px;width:100%;max-width:460px;margin:6px auto 0;}',
    '.ghS-wrap.dual .ghS-p2pad{display:grid;}',
    '.ghS-btn{height:58px;border:1px solid #263244;border-radius:16px;background:linear-gradient(180deg,#222c3c,#1b2330);',
    'color:#e6edf3;font-size:22px;line-height:1;display:flex;align-items:center;justify-content:center;',
    'padding:0;touch-action:none;cursor:pointer;-webkit-user-select:none;user-select:none;}',
    '.ghS-btn:active{background:#2b3a50;border-color:#3b82f6;transform:translateY(1px);}',
    '.ghS-btn.up{grid-area:up;}',
    '.ghS-btn.down{grid-area:down;}',
    '.ghS-btn.left{grid-area:left;}',
    '.ghS-btn.right{grid-area:right;}',
    '.ghS-btn.pause{grid-area:pause;font-size:20px;}',
    '.ghS-p2pad .ghS-btn{height:62px;font-size:22px;}',
    '.ghS-p2pad .ghS-btn.pz{font-size:19px;}'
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

  function mix(a, b, t) {
    var ca = parseInt(a.slice(1), 16), cb = parseInt(b.slice(1), 16);
    var ar = (ca >> 16) & 255, ag = (ca >> 8) & 255, ab = ca & 255;
    var br = (cb >> 16) & 255, bg = (cb >> 8) & 255, bb = cb & 255;
    return 'rgb(' + Math.round(ar + (br - ar) * t) + ',' +
      Math.round(ag + (bg - ag) * t) + ',' +
      Math.round(ab + (bb - ab) * t) + ')';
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

  function stepFor(lv) { return Math.max(SOLO_MIN, SOLO_BASE - (lv - 1) * SOLO_DEC); }

  registerGame({
    id: 'snake',
    name: '贪吃蛇',
    icon: '🐍',
    desc: '单人 / 双人对战',
    order: 2,
    mount: function (root, api) {
      /* ---------------- DOM ---------------- */
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var wrap = document.createElement('div');
      wrap.className = 'ghS-wrap';
      wrap.innerHTML = [
        '<div class="ghS-hud">',
        '  <div class="ghS-hud-solo">',
        '    <div class="ghS-stat"><i>分数</i><b data-k="score">0</b></div>',
        '    <div class="ghS-stat"><i>最高</i><b data-k="best" class="hi">0</b></div>',
        '    <div class="ghS-stat"><i>等级</i><b data-k="level">1</b></div>',
        '  </div>',
        '  <div class="ghS-hud-duo">',
        '    <div class="ghS-stat p1"><i>P1 长度</i><b data-k="p1len">4</b></div>',
        '    <div class="ghS-stat p2"><i>P2 长度</i><b data-k="p2len">4</b></div>',
        '  </div>',
        '  <button type="button" class="ghS-mode" data-mode="pve" aria-label="切换单人双人">',
        '    <span data-m="pve">单人</span><span data-m="pvp">双人</span>',
        '  </button>',
        '</div>',
        '<div class="ghS-board"><canvas></canvas></div>',
        '<div class="ghS-hint">P1：棋盘上划动　·　P2：点下方方向键</div>',
        '<div class="ghS-pad">',
        '  <button type="button" class="ghS-btn up" data-dir="up" aria-label="向上">▲</button>',
        '  <button type="button" class="ghS-btn left" data-dir="left" aria-label="向左">◀</button>',
        '  <button type="button" class="ghS-btn pause" data-act="pause" aria-label="暂停">⏸</button>',
        '  <button type="button" class="ghS-btn right" data-dir="right" aria-label="向右">▶</button>',
        '  <button type="button" class="ghS-btn down" data-dir="down" aria-label="向下">▼</button>',
        '</div>',
        '<div class="ghS-p2pad">',
        '  <button type="button" class="ghS-btn" data-p2="left" aria-label="P2 向左">◀</button>',
        '  <button type="button" class="ghS-btn" data-p2="up" aria-label="P2 向上">▲</button>',
        '  <button type="button" class="ghS-btn" data-p2="down" aria-label="P2 向下">▼</button>',
        '  <button type="button" class="ghS-btn" data-p2="right" aria-label="P2 向右">▶</button>',
        '  <button type="button" class="ghS-btn pz" data-act="pause" aria-label="暂停">⏸</button>',
        '</div>'
      ].join('');
      root.appendChild(wrap);

      var boardWrap = wrap.querySelector('.ghS-board');
      var boardCv = boardWrap.querySelector('canvas');
      var modeBtn = wrap.querySelector('.ghS-mode');
      var hud = {
        score: wrap.querySelector('[data-k="score"]'),
        best: wrap.querySelector('[data-k="best"]'),
        level: wrap.querySelector('[data-k="level"]'),
        p1len: wrap.querySelector('[data-k="p1len"]'),
        p2len: wrap.querySelector('[data-k="p2len"]')
      };

      /* ---------------- 状态 ---------------- */
      var mode = 'pve';
      var players = [];
      var foods = [];
      var started = false, paused = false, over = false, running = false;
      var level = 1, stepMs = stepFor(1);
      var best = 0;
      try { best = api.bestScore() || 0; } catch (e) { best = 0; }
      var boardW = 0, boardH = 0, cell = 0, ctx = null;
      var raf = 0, lastT = 0, acc = 0, htTimer = 0;
      var ro = null;

      function makePlayer(idx, hx, hy, dir, colors) {
        var body = [], i;
        for (i = 0; i < 4; i++) body.push({ x: hx - dir.x * i, y: hy - dir.y * i });
        return {
          idx: idx,
          body: body,
          dir: { x: dir.x, y: dir.y },
          queue: [],
          alive: true,
          score: 0,
          eaten: 0,
          finalLen: 0,
          colors: colors,
          next: { x: hx, y: hy },
          eatIdx: -1,
          pendingDie: ''
        };
      }

      function occupancyAt(x, y) {
        var i, j, p, f;
        for (i = 0; i < players.length; i++) {
          p = players[i];
          if (!p.alive) continue;
          for (j = 0; j < p.body.length; j++) {
            if (p.body[j].x === x && p.body[j].y === y) return true;
          }
        }
        for (i = 0; i < foods.length; i++) {
          f = foods[i];
          if (f && f.x === x && f.y === y) return true;
        }
        return false;
      }

      function freeCell() {
        var x, y, tries = 0;
        while (tries < 800) {
          tries += 1;
          x = Math.floor(Math.random() * N);
          y = Math.floor(Math.random() * N);
          if (!occupancyAt(x, y)) return { x: x, y: y };
        }
        for (y = 0; y < N; y++) {
          for (x = 0; x < N; x++) {
            if (!occupancyAt(x, y)) return { x: x, y: y };
          }
        }
        return { x: 0, y: 0 };
      }

      /* ---------------- HUD / 模式 ---------------- */
      function updateModeBtn() {
        wrap.classList.toggle('dual', mode === 'pvp');
        modeBtn.setAttribute('data-mode', mode);
        var sp = modeBtn.querySelectorAll('span');
        for (var i = 0; i < sp.length; i++) {
          sp[i].classList.toggle('on', sp[i].getAttribute('data-m') === mode);
        }
      }

      function updateHud() {
        if (mode === 'pvp') {
          var a = players[0], b = players[1];
          var overNow = over || !running;
          hud.p1len.textContent = a.alive ? String(a.body.length)
            : (overNow ? String(a.finalLen) : '出局');
          hud.p2len.textContent = b.alive ? String(b.body.length)
            : (overNow ? String(b.finalLen) : '出局');
          hud.p1len.className = a.alive ? '' : 'dead';
          hud.p2len.className = b.alive ? '' : 'dead';
          api.setScore((a.alive ? a.body.length : a.finalLen) + ' : ' +
            (b.alive ? b.body.length : b.finalLen));
        } else {
          var p = players[0];
          if (!p) return;
          hud.score.textContent = String(p.score);
          hud.best.textContent = String(Math.max(best, p.score));
          hud.level.textContent = String(level);
          api.setScore(p.score);
        }
      }

      function reset() {
        try { api.closeOverlays(); } catch (e) {}
        var dual = mode === 'pvp';
        if (dual) {
          players = [
            makePlayer(0, 4, 15, { x: 1, y: 0 }, P1_COLORS),
            makePlayer(1, 15, 4, { x: -1, y: 0 }, P2_COLORS)
          ];
          foods = [null, null];
        } else {
          players = [makePlayer(0, 10, 10, { x: 1, y: 0 }, P1_COLORS)];
          foods = [null];
        }
        for (var i = 0; i < foods.length; i++) foods[i] = freeCell();
        started = false; paused = false; over = false; running = true;
        acc = 0; level = 1;
        stepMs = dual ? DUAL_STEP : stepFor(1);
        updateHud();
        api.setStatus(dual ? 'P1：划动棋盘 · P2：按方向键开始' : '划动屏幕或按方向键开始');
        draw();
      }

      function setMode(m) {
        m = m === 'pvp' ? 'pvp' : 'pve';
        if (m === mode) return;
        mode = m;
        try { api.storage.set('mode', mode); } catch (e) {}
        updateModeBtn();
        reset();
        api.toast(mode === 'pvp' ? '双人对战 · P1 划动 / P2 方向键' : '单人模式');
      }

      /* ---------------- 核心规则 ---------------- */
      function beginPlay() {
        if (started || over || paused) return;
        started = true;
        acc = 0;
        api.setStatus(mode === 'pvp' ? '对战中 · P1 划动 / P2 方向键' : '游戏中 · 划动转向');
        draw();
      }

      function setDir(pi, nx, ny) {
        if (over || paused) return;
        var p = players[pi];
        if (!p || !p.alive) return;
        if (!started && mode === 'pve' && pi !== 0) return;
        var last = p.queue.length ? p.queue[p.queue.length - 1] : p.dir;
        var same = last.x === nx && last.y === ny;
        var opposite = last.x === -nx && last.y === -ny;
        if (!same && !opposite) {
          if (p.queue.length < 2) p.queue.push({ x: nx, y: ny });
          if (!started) beginPlay();
        } else if (!started && mode === 'pvp') {
          beginPlay();
        }
        draw();
      }

      function killPlayer(p, reason) {
        if (!p.alive) return;
        p.alive = false;
        p.finalLen = p.body.length;
        p.body = [];
        if (mode === 'pvp') {
          var other = players[0] === p ? players[1] : players[0];
          var nm = players[0] === p ? 'P1' : 'P2';
          api.vibrate(70);
          if (other.alive) {
            api.setStatus(nm + ' 出局（' + reason + '）· ' + (players[0] === other ? 'P1' : 'P2') + ' 继续');
            api.toast(nm + ' 出局');
          }
        } else {
          singleDie(reason);
        }
      }

      function singleDie(reason) {
        if (over) return;
        over = true;
        running = false;
        started = false;
        paused = false;
        var p = players[0];
        api.setStatus('游戏结束 · ' + reason);
        api.vibrate(120);
        var isNew = false;
        try { isNew = api.submitScore(p.score); } catch (e) {}
        var bestNow = 0;
        try { bestNow = api.bestScore() || 0; } catch (e) {}
        best = bestNow;
        updateHud();
        api.showResult(isNew ? '新纪录！' : '游戏结束',
          '得分 ' + p.score + ' · 长度 ' + p.finalLen + ' ｜ 最高分 ' + bestNow,
          [
            { label: '再来一局', primary: true, onClick: function () { reset(); } },
            { label: '返回', onClick: function () { api.back(); } }
          ]);
      }

      function finishDual() {
        over = true;
        running = false;
        started = false;
        var a = players[0], b = players[1];
        var la = a.finalLen, lb = b.finalLen;
        var title = la > lb ? 'P1 胜' : (lb > la ? 'P2 胜' : '平局');
        api.setStatus('对局结束 · P1 ' + la + ' : P2 ' + lb + ' · ' + title);
        api.setScore(la + ' : ' + lb);
        api.vibrate(120);
        updateHud();
        api.showResult(title,
          'P1 长度 ' + la + ' · 得分 ' + a.score + ' ｜ P2 长度 ' + lb + ' · 得分 ' + b.score,
          [
            { label: '再来一局', primary: true, onClick: function () { reset(); } },
            { label: '返回', onClick: function () { api.back(); } }
          ]);
      }

      function tick() {
        var dual = mode === 'pvp';
        var i, j, p, q;
        var actives = [];
        for (i = 0; i < players.length; i++) {
          p = players[i];
          if (!p.alive) continue;
          if (p.queue.length) p.dir = p.queue.shift();
          p.next = { x: p.body[0].x + p.dir.x, y: p.body[0].y + p.dir.y };
          p.eatIdx = -1;
          actives.push(p);
        }
        if (!actives.length) return;

        // 吃到食物（两个食物谁先到谁吃）
        for (i = 0; i < actives.length; i++) {
          p = actives[i];
          for (q = 0; q < foods.length; q++) {
            if (foods[q] && p.next.x === foods[q].x && p.next.y === foods[q].y) {
              p.eatIdx = q;
              break;
            }
          }
        }

        // 障碍格：蛇身（蛇头会走、没吃到食物的尾巴也会走）
        var blocked = {};
        for (i = 0; i < actives.length; i++) {
          p = actives[i];
          var len = p.body.length;
          for (j = 1; j < len; j++) {
            if (j === len - 1 && p.eatIdx < 0) continue;
            blocked[p.body[j].x + ',' + p.body[j].y] = p.idx;
          }
        }

        // 撞墙 / 撞身体
        for (i = 0; i < actives.length; i++) {
          p = actives[i];
          p.pendingDie = '';
          var key = p.next.x + ',' + p.next.y;
          if (p.next.x < 0 || p.next.y < 0 || p.next.x >= N || p.next.y >= N) {
            p.pendingDie = '撞到墙了';
          } else if (blocked[key] !== undefined) {
            p.pendingDie = blocked[key] === p.idx
              ? (dual ? '撞到自己了' : '咬到自己了')
              : '撞到对方身体了';
          }
        }
        // 双人：两个蛇头进同一格 → 同归于尽
        if (actives.length === 2 &&
            actives[0].next.x === actives[1].next.x &&
            actives[0].next.y === actives[1].next.y) {
          actives[0].pendingDie = '两个蛇头撞在一起';
          actives[1].pendingDie = '两个蛇头撞在一起';
        }

        // 移动 / 进食
        var dead = [];
        for (i = 0; i < actives.length; i++) {
          p = actives[i];
          if (p.pendingDie) { dead.push({ p: p, reason: p.pendingDie }); continue; }
          p.body.unshift({ x: p.next.x, y: p.next.y });
          if (p.eatIdx >= 0) {
            p.score += 10;
            p.eaten += 1;
            foods[p.eatIdx] = null;
            api.vibrate(8);
            if (!dual) {
              var lv = 1 + Math.floor(p.eaten / 4);
              if (lv > level) {
                level = lv;
                stepMs = stepFor(level);
                api.toast('速度提升 · 等级 ' + level);
                api.vibrate(15);
              }
            }
          } else {
            p.body.pop();
          }
        }
        for (i = 0; i < foods.length; i++) if (!foods[i]) foods[i] = freeCell();
        for (i = 0; i < dead.length; i++) killPlayer(dead[i].p, dead[i].reason);
        updateHud();
        draw();
        if (dual && !players[0].alive && !players[1].alive) finishDual();
      }

      /* ---------------- 渲染 ---------------- */
      function drawSnake(p, s) {
        if (!p.alive || !p.body.length) return;
        var d = p.dir, i, t, seg;
        var pad = s * 0.09;
        for (i = p.body.length - 1; i >= 0; i--) {
          seg = p.body[i];
          t = p.body.length > 1 ? i / (p.body.length - 1) : 0;
          ctx.fillStyle = mix(p.colors.head, p.colors.tail, t);
          roundRectPath(ctx, seg.x * s + pad, seg.y * s + pad, s - pad * 2, s - pad * 2, s * 0.26);
          ctx.fill();
          if (i === 0) {
            var cx = seg.x * s + s / 2;
            var cy = seg.y * s + s / 2;
            var px = -d.y, py = d.x;
            var fwd = s * 0.16, off = s * 0.2;
            ctx.fillStyle = '#0b0f15';
            ctx.beginPath();
            ctx.arc(cx + d.x * fwd + px * off, cy + d.y * fwd + py * off, Math.max(1, s * 0.09), 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(cx + d.x * fwd - px * off, cy + d.y * fwd - py * off, Math.max(1, s * 0.09), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      function draw() {
        if (!ctx || !boardW) return;
        var s = cell, i;
        ctx.clearRect(0, 0, boardW, boardH);
        ctx.fillStyle = '#0b0f15';
        ctx.fillRect(0, 0, boardW, boardH);

        // 网格
        ctx.strokeStyle = 'rgba(255,255,255,.04)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (i = 1; i < N; i++) {
          var p = Math.round(i * s) + 0.5;
          ctx.moveTo(p, 0);
          ctx.lineTo(p, boardH);
          ctx.moveTo(0, p);
          ctx.lineTo(boardW, p);
        }
        ctx.stroke();

        // 食物（呼吸光晕）
        var ph = (Date.now() % 1400) / 1400;
        var pulse = 0.27 + 0.05 * Math.sin(ph * Math.PI * 2);
        for (i = 0; i < foods.length; i++) {
          var f = foods[i];
          if (!f) continue;
          var fx = f.x * s + s / 2;
          var fy = f.y * s + s / 2;
          ctx.save();
          ctx.shadowColor = 'rgba(248,113,113,.85)';
          ctx.shadowBlur = s * 0.8;
          ctx.fillStyle = '#f87171';
          ctx.beginPath();
          ctx.arc(fx, fy, Math.max(2, s * pulse), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = 'rgba(255,255,255,.55)';
          ctx.beginPath();
          ctx.arc(fx - s * 0.09, fy - s * 0.1, Math.max(1, s * 0.08), 0, Math.PI * 2);
          ctx.fill();
        }

        // 蛇（单人一条绿蛇 / 双人绿 + 橙两条）
        for (i = 0; i < players.length; i++) drawSnake(players[i], s);

        // 未开始提示
        if (!started && !over) {
          var txt = mode === 'pvp' ? '划动 / 按方向键 开始' : '划动屏幕开始';
          var bw = Math.min(boardW * (mode === 'pvp' ? 0.78 : 0.62), 260);
          var bh = Math.max(34, boardW * 0.09);
          var bx = (boardW - bw) / 2;
          var by = boardH - bh - boardH * 0.05;
          ctx.fillStyle = 'rgba(13,17,23,.82)';
          roundRectPath(ctx, bx, by, bw, bh, bh / 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(34,211,238,.5)';
          ctx.lineWidth = 1;
          roundRectPath(ctx, bx, by, bw, bh, bh / 2);
          ctx.stroke();
          ctx.fillStyle = '#e6edf3';
          ctx.font = '600 ' + Math.max(11, Math.round(bh * 0.4)) + 'px -apple-system,"PingFang SC",sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(txt, boardW / 2, by + bh / 2);
        }
      }

      function layout() {
        var aw = boardWrap.clientWidth - 8;
        var ah = boardWrap.clientHeight - 8;
        if (!(aw > 40) || !(ah > 40)) { aw = 320; ah = 320; }
        var c = Math.floor(Math.min(aw / N, ah / N));
        c = Math.max(8, c);
        cell = c;
        boardW = c * N;
        boardH = c * N;
        ctx = fitCanvas(boardCv, boardW, boardH);
        draw();
      }

      /* ---------------- 暂停 / 结算 ---------------- */
      function pause() {
        if (over || !running || paused) return;
        if (!started) { api.toast(mode === 'pvp' ? '先按方向键或划动开始' : '先划动屏幕开始'); return; }
        paused = true;
        api.setStatus('已暂停');
        var text = mode === 'pvp'
          ? 'P1 长度 ' + players[0].body.length + ' · P2 长度 ' + players[1].body.length
          : '得分 ' + players[0].score + ' · 等级 ' + level;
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
        api.setStatus(mode === 'pvp' ? '对战中 · P1 划动 / P2 方向键' : '游戏中 · 划动转向');
        draw();
      }

      function togglePause() {
        if (over) return;
        if (paused) resume();
        else pause();
      }

      /* ---------------- 输入 ---------------- */
      function bindDirBtn(btn, pi, nx, ny) {
        btn.addEventListener('pointerdown', function (e) {
          if (e && e.preventDefault) e.preventDefault();
          setDir(pi, nx, ny);
        });
        btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      }

      var dirBtns = wrap.querySelectorAll('.ghS-pad [data-dir]');
      for (var di = 0; di < dirBtns.length; di++) {
        var d = dirBtns[di].getAttribute('data-dir');
        if (d === 'up') bindDirBtn(dirBtns[di], 0, 0, -1);
        else if (d === 'down') bindDirBtn(dirBtns[di], 0, 0, 1);
        else if (d === 'left') bindDirBtn(dirBtns[di], 0, -1, 0);
        else if (d === 'right') bindDirBtn(dirBtns[di], 0, 1, 0);
      }

      var p2Btns = wrap.querySelectorAll('.ghS-p2pad [data-p2]');
      for (var pi2 = 0; pi2 < p2Btns.length; pi2++) {
        var pd = p2Btns[pi2].getAttribute('data-p2');
        if (pd === 'up') bindDirBtn(p2Btns[pi2], 1, 0, -1);
        else if (pd === 'down') bindDirBtn(p2Btns[pi2], 1, 0, 1);
        else if (pd === 'left') bindDirBtn(p2Btns[pi2], 1, -1, 0);
        else if (pd === 'right') bindDirBtn(p2Btns[pi2], 1, 1, 0);
      }

      var pauseBtns = wrap.querySelectorAll('[data-act="pause"]');
      for (var pb = 0; pb < pauseBtns.length; pb++) {
        pauseBtns[pb].addEventListener('pointerdown', function (e) {
          if (e && e.preventDefault) e.preventDefault();
          togglePause();
        });
        pauseBtns[pb].addEventListener('contextmenu', function (e) { e.preventDefault(); });
      }

      modeBtn.addEventListener('click', function (e) {
        if (e && e.preventDefault) e.preventDefault();
        setMode(mode === 'pvp' ? 'pve' : 'pvp');
      });
      modeBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });

      // 划动手势 = P1 操作（两种模式都是 P1）
      var sw = { down: false, x: 0, y: 0, fired: false, t: 0 };
      function onDown(e) {
        if (over || paused) return;
        e.preventDefault();
        sw.down = true;
        sw.x = e.clientX;
        sw.y = e.clientY;
        sw.fired = false;
        sw.t = Date.now();
        try { boardCv.setPointerCapture(e.pointerId); } catch (err) {}
      }
      function onMove(e) {
        if (!sw.down || sw.fired) return;
        e.preventDefault();
        var dx = e.clientX - sw.x;
        var dy = e.clientY - sw.y;
        var th = Math.max(16, cell * 1.1);
        if (Math.abs(dx) < th && Math.abs(dy) < th) return;
        sw.fired = true;
        if (Math.abs(dx) > Math.abs(dy)) setDir(0, dx > 0 ? 1 : -1, 0);
        else setDir(0, 0, dy > 0 ? 1 : -1);
      }
      function onUp(e) {
        if (!sw.down) return;
        sw.down = false;
        if (e && e.preventDefault) e.preventDefault();
        if (!sw.fired && !started && !over && Date.now() - sw.t < 400) beginPlay();
        try { boardCv.releasePointerCapture(e.pointerId); } catch (err) {}
      }
      boardCv.addEventListener('pointerdown', onDown);
      boardCv.addEventListener('pointermove', onMove);
      boardCv.addEventListener('pointerup', onUp);
      boardCv.addEventListener('pointercancel', onUp);

      function onKey(e) {
        var k = e.key;
        var p2 = mode === 'pvp' ? 1 : 0;
        if (k === 'ArrowUp') { e.preventDefault(); setDir(0, 0, -1); }
        else if (k === 'ArrowDown') { e.preventDefault(); setDir(0, 0, 1); }
        else if (k === 'ArrowLeft') { e.preventDefault(); setDir(0, -1, 0); }
        else if (k === 'ArrowRight') { e.preventDefault(); setDir(0, 1, 0); }
        else if (k === 'w' || k === 'W') { e.preventDefault(); setDir(p2, 0, -1); }
        else if (k === 's' || k === 'S') { e.preventDefault(); setDir(p2, 0, 1); }
        else if (k === 'a' || k === 'A') { e.preventDefault(); setDir(p2, -1, 0); }
        else if (k === 'd' || k === 'D') { e.preventDefault(); setDir(p2, 1, 0); }
        else if (k === 'p' || k === 'P' || k === 'Escape') { e.preventDefault(); togglePause(); }
      }
      document.addEventListener('keydown', onKey);

      function onVisibility() {
        if (document.hidden && running && !paused && !over && started) pause();
      }
      document.addEventListener('visibilitychange', onVisibility);

      /* ---------------- 主循环 ---------------- */
      function loop(t) {
        raf = requestAnimationFrame(loop);
        if (!lastT) { lastT = t; return; }
        var dt = t - lastT;
        lastT = t;
        if (!(dt > 0)) dt = 0;
        if (dt > 180) dt = 180;
        if (!running || paused || !started) { draw(); return; }
        acc += dt;
        var guard = 0;
        while (acc >= stepMs && guard < 5) {
          acc -= stepMs;
          guard += 1;
          tick();
          if (!running) return;
        }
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
          if (raf) { cancelAnimationFrame(raf); raf = 0; }
          if (htTimer) { clearTimeout(htTimer); htTimer = 0; }
          if (ro && ro.disconnect) { try { ro.disconnect(); } catch (e) {} ro = null; }
          window.removeEventListener('resize', layout);
          window.removeEventListener('orientationchange', layout);
          document.removeEventListener('keydown', onKey);
          document.removeEventListener('visibilitychange', onVisibility);
          try { api.closeOverlays(); } catch (e) {}
          if (style.parentNode) style.parentNode.removeChild(style);
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        }
      };
    }
  });
})();
