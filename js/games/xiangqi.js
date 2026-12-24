/* 中国象棋 · 完整走法 + alpha-beta（迭代加深，深度 4~6，单步 ≤ 400ms）
 * 规则：車/馬(蹩马腿)/相象(塞象眼、不过河)/仕士(九宫)/帥將(九宫、飞将)/
 *      炮(隔子吃)/兵卒(过河可横走)；走后被将则非法；将死与困毙都判负。
 */
(function (global) {
  'use strict';

  var KING = 1, ADVISOR = 2, BISHOP = 3, KNIGHT = 4, ROOK = 5, CANNON = 6, PAWN = 7;
  var RED = 1, BLACK = -1;
  var VAL = [0, 10000, 200, 200, 400, 900, 450, 100]; // 子力价值
  var ADJ = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  var KNIGHT_OFF = [[1, 2], [-1, 2], [1, -2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]];
  var BISHOP_OFF = [[2, 2], [2, -2], [-2, 2], [-2, -2]];
  var MATE = 80000, INF = 1000000;

  /* ================= 纯逻辑核心（无 DOM，可单测） ================= */
  function createCore(opts) {
    var jieqiMode = opts === true || !!(opts && opts.jieqi);
    var rng = (opts && opts.rng) || Math.random;
    var board = new Int8Array(90);
    var hidden = new Uint8Array(90);   // 揭棋：1 = 暗子（真身不显示）
    var fake = new Uint8Array(90);     // 揭棋：暗子所在起始位置的兵种（走法/照将按它算）
    var hiddenStack = [];              // make/unmake 用的暗面栈
    var kingRed = 85, kingBlack = 4;
    var deadline = 0, aborted = false, nodes = 0;
    var killers = [];
    var bufs = [];
    var orderBuf = [];

    function reset() {
      board.fill(0);
      hidden.fill(0);
      fake.fill(0);
      hiddenStack.length = 0;
      var back = [ROOK, KNIGHT, BISHOP, ADVISOR, KING, ADVISOR, BISHOP, KNIGHT, ROOK];
      var x;
      for (x = 0; x < 9; x++) {
        board[x] = -back[x];              // 黑方底线 y=0
        board[81 + x] = back[x];          // 红方底线 y=9
      }
      board[2 * 9 + 1] = -CANNON; board[2 * 9 + 7] = -CANNON;
      board[7 * 9 + 1] = CANNON; board[7 * 9 + 7] = CANNON;
      for (x = 0; x < 9; x += 2) {
        board[3 * 9 + x] = -PAWN;
        board[6 * 9 + x] = PAWN;
      }
      kingRed = 9 * 9 + 4;
      kingBlack = 4;
      if (jieqiMode) {
        var i;
        for (i = 0; i < 90; i++) {
          if (board[i] && (board[i] > 0 ? board[i] : -board[i]) !== KING) {
            fake[i] = board[i] > 0 ? board[i] : -board[i];
          }
        }
        shuffleSide(RED);
        shuffleSide(BLACK);
        for (i = 0; i < 90; i++) {
          if (board[i] && (board[i] > 0 ? board[i] : -board[i]) !== KING) hidden[i] = 1;
        }
      }
    }

    function shuffleSide(side) {
      var squares = [], types = [], i, j, t;
      for (i = 0; i < 90; i++) {
        var v = board[i];
        if (v && (v > 0 ? v : -v) !== KING && (v > 0 ? RED : BLACK) === side) {
          squares.push(i);
          types.push(v > 0 ? v : -v);
        }
      }
      for (i = types.length - 1; i > 0; i--) {
        j = Math.floor(rng() * (i + 1));
        t = types[i]; types[i] = types[j]; types[j] = t;
      }
      for (i = 0; i < squares.length; i++) board[squares[i]] = side * types[i];
    }

    function inPalace(x, y, side) {
      if (x < 3 || x > 5) return false;
      return side === RED ? (y >= 7 && y <= 9) : (y >= 0 && y <= 2);
    }

    function sameSide(p, side) { return (p > 0 ? RED : BLACK) === side; }

    /* 揭棋：暗子按所在起始位置的兵种走/照将；初始摆法就决定了这个位置身份。 */
    function effTypeAt(i) {
      var p = board[i];
      if (p === 0) return 0;
      if (jieqiMode && hidden[i]) return fake[i] || (p > 0 ? p : -p);
      return p > 0 ? p : -p;
    }

    /* ---- 伪合法走法（不检查自己是否被将） ---- */
    function genPseudo(side, out) {
      out.length = 0;
      for (var i = 0; i < 90; i++) {
        var p = board[i];
        if (p === 0 || !sameSide(p, side)) continue;
        var t = effTypeAt(i);
        var x = i % 9, y = (i / 9) | 0;
        var d, dx, dy, nx, ny, j, q, cx, cy, screen;

        if (t === ROOK) {
          for (d = 0; d < 4; d++) {
            dx = ADJ[d][0]; dy = ADJ[d][1];
            cx = x + dx; cy = y + dy;
            while (cx >= 0 && cx < 9 && cy >= 0 && cy < 10) {
              j = cy * 9 + cx; q = board[j];
              if (q === 0) out.push(i * 90 + j);
              else { if (!sameSide(q, side)) out.push(i * 90 + j); break; }
              cx += dx; cy += dy;
            }
          }
        } else if (t === CANNON) {
          for (d = 0; d < 4; d++) {
            dx = ADJ[d][0]; dy = ADJ[d][1];
            cx = x + dx; cy = y + dy; screen = false;
            while (cx >= 0 && cx < 9 && cy >= 0 && cy < 10) {
              j = cy * 9 + cx; q = board[j];
              if (!screen) {
                if (q === 0) out.push(i * 90 + j);
                else screen = true;
              } else if (q !== 0) {
                if (!sameSide(q, side)) out.push(i * 90 + j);
                break;
              }
              cx += dx; cy += dy;
            }
          }
        } else if (t === KNIGHT) {
          for (d = 0; d < 8; d++) {
            dx = KNIGHT_OFF[d][0]; dy = KNIGHT_OFF[d][1];
            nx = x + dx; ny = y + dy;
            if (nx < 0 || nx > 8 || ny < 0 || ny > 9) continue;
            q = board[ny * 9 + nx];
            if (q !== 0 && sameSide(q, side)) continue;
            // 蹩马腿
            var legx = Math.abs(dx) === 2 ? x + dx / 2 : x;
            var legy = Math.abs(dy) === 2 ? y + dy / 2 : y;
            if (board[legy * 9 + legx] !== 0) continue;
            out.push(i * 90 + (ny * 9 + nx));
          }
        } else if (t === BISHOP) {
          for (d = 0; d < 4; d++) {
            dx = BISHOP_OFF[d][0]; dy = BISHOP_OFF[d][1];
            nx = x + dx; ny = y + dy;
            if (nx < 0 || nx > 8 || ny < 0 || ny > 9) continue;
            // 相/象不过河；揭棋明象可过河（暗象仍按原位的相走法）
            if (!(jieqiMode && !hidden[i]) && (side === RED ? ny < 5 : ny > 4)) continue;
            q = board[ny * 9 + nx];
            if (q !== 0 && sameSide(q, side)) continue;
            // 塞象眼
            if (board[(y + dy / 2) * 9 + (x + dx / 2)] !== 0) continue;
            out.push(i * 90 + (ny * 9 + nx));
          }
        } else if (t === ADVISOR) {
          for (d = 0; d < 4; d++) {
            dx = DIAG[d][0]; dy = DIAG[d][1];
            nx = x + dx; ny = y + dy;
            // 仕/士九宫；揭棋明士可出宫
            if (!(jieqiMode && !hidden[i]) && !inPalace(nx, ny, side)) continue;
            q = board[ny * 9 + nx];
            if (q !== 0 && sameSide(q, side)) continue;
            out.push(i * 90 + (ny * 9 + nx));
          }
        } else if (t === KING) {
          for (d = 0; d < 4; d++) {
            dx = ADJ[d][0]; dy = ADJ[d][1];
            nx = x + dx; ny = y + dy;
            if (!inPalace(nx, ny, side)) continue;
            q = board[ny * 9 + nx];
            if (q !== 0 && sameSide(q, side)) continue;
            out.push(i * 90 + (ny * 9 + nx));
          }
        } else if (t === PAWN) {
          var fy = side === RED ? y - 1 : y + 1;
          if (fy >= 0 && fy < 10) {
            q = board[fy * 9 + x];
            if (q === 0 || !sameSide(q, side)) out.push(i * 90 + (fy * 9 + x));
          }
          // 过河可横走
          var crossed = side === RED ? y <= 4 : y >= 5;
          if (crossed) {
            for (d = 0; d < 2; d++) {
              nx = x + (d === 0 ? -1 : 1);
              if (nx < 0 || nx > 8) continue;
              q = board[y * 9 + nx];
              if (q === 0 || !sameSide(q, side)) out.push(i * 90 + (y * 9 + nx));
            }
          }
        }
      }
      return out;
    }

    function make(mv) {
      var from = (mv / 90) | 0, to = mv % 90;
      var cap = board[to];
      var p = board[from];
      if (jieqiMode) hiddenStack.push(hidden[from], hidden[to]);
      board[from] = 0;
      board[to] = p;
      hidden[from] = 0;
      hidden[to] = 0;                    // 揭棋：动子即翻开
      if (p === KING) kingRed = to;
      else if (p === -KING) kingBlack = to;
      return cap;
    }

    function unmake(mv, cap) {
      var from = (mv / 90) | 0, to = mv % 90;
      var p = board[to];
      var hf = 0, ht = 0;
      if (jieqiMode) { ht = hiddenStack.pop(); hf = hiddenStack.pop(); }
      board[to] = cap;
      board[from] = p;
      if (jieqiMode) { hidden[from] = hf; hidden[to] = ht; }
      if (p === KING) kingRed = from;
      else if (p === -KING) kingBlack = from;
    }

    /* ---- 是否被将（含将帅照面） ---- */
    function inCheck(side) {
      var kp = side === RED ? kingRed : kingBlack;
      if (board[kp] !== side * KING) return true; // 帅/将被吃（异常局面）
      var kx = kp % 9, ky = (kp / 9) | 0;
      var d, dx, dy, cx, cy, j, q, t, screen;

      // 車 / 将（飞将） / 炮
      for (d = 0; d < 4; d++) {
        dx = ADJ[d][0]; dy = ADJ[d][1];
        cx = kx + dx; cy = ky + dy; screen = false;
        while (cx >= 0 && cx < 9 && cy >= 0 && cy < 10) {
          j = cy * 9 + cx; q = board[j];
          if (q !== 0) {
            if (!screen) {
              if (!sameSide(q, side)) {
                t = effTypeAt(j);
                if (t === ROOK) return true;
                if (t === KING && dx === 0) return true; // 将帅照面
              }
              screen = true;   // 第一个子作为炮架
            } else {
              if (!sameSide(q, side) && effTypeAt(j) === CANNON) return true;
              break;
            }
          }
          cx += dx; cy += dy;
        }
      }

      // 馬
      for (d = 0; d < 8; d++) {
        dx = KNIGHT_OFF[d][0]; dy = KNIGHT_OFF[d][1];
        var nx = kx + dx, ny = ky + dy;
        if (nx < 0 || nx > 8 || ny < 0 || ny > 9) continue;
        q = board[ny * 9 + nx];
        if (q === 0 || sameSide(q, side)) continue;
        if (effTypeAt(ny * 9 + nx) !== KNIGHT) continue;
        var ddx = kx - nx, ddy = ky - ny;
        var legx = Math.abs(ddx) === 2 ? nx + ddx / 2 : nx;
        var legy = Math.abs(ddy) === 2 ? ny + ddy / 2 : ny;
        if (board[legy * 9 + legx] === 0) return true;
      }

      // 兵/卒
      var py = ky - side; // 对方兵前进方向正对帅的位置
      if (py >= 0 && py < 10) {
        q = board[py * 9 + kx];
        if (q !== 0 && !sameSide(q, side) && effTypeAt(py * 9 + kx) === PAWN) return true;
      }
      for (d = 0; d < 2; d++) {
        var ax = kx + (d === 0 ? -1 : 1);
        if (ax < 0 || ax > 8) continue;
        q = board[ky * 9 + ax];
        if (q === 0 || sameSide(q, side)) continue;
        if (effTypeAt(ky * 9 + ax) !== PAWN) continue;
        // 对方兵必须已过河才能横吃
        var crossed = q > 0 ? ky <= 4 : ky >= 5;
        if (crossed) return true;
      }

      // 揭棋：明士可出宫、明象可过河，它们也会照将
      if (jieqiMode) {
        for (d = 0; d < 4; d++) {
          dx = DIAG[d][0]; dy = DIAG[d][1];
          var ax2 = kx + dx, ay2 = ky + dy;
          if (ax2 >= 0 && ax2 < 9 && ay2 >= 0 && ay2 < 10) {
            q = board[ay2 * 9 + ax2];
            if (q !== 0 && !sameSide(q, side) && effTypeAt(ay2 * 9 + ax2) === ADVISOR) return true;
          }
          var bx2 = kx + dx * 2, by2 = ky + dy * 2;
          if (bx2 < 0 || bx2 > 8 || by2 < 0 || by2 > 9) continue;
          q = board[by2 * 9 + bx2];
          if (q !== 0 && !sameSide(q, side) && effTypeAt(by2 * 9 + bx2) === BISHOP &&
            board[(ky + dy) * 9 + (kx + dx)] === 0) return true;
        }
      }
      return false;
    }

    /* ---- 合法走法（过滤自杀） ---- */
    function legalMoves(side) {
      var pseudo = genPseudo(side, []);
      var out = [];
      for (var i = 0; i < pseudo.length; i++) {
        var mv = pseudo[i];
        var cap = make(mv);
        if (!inCheck(side)) out.push(mv);
        unmake(mv, cap);
      }
      return out;
    }

    function hasLegal(side) { return legalMoves(side).length > 0; }

    function movesFrom(from) {
      var p = board[from];
      if (p === 0) return [];
      var side = p > 0 ? RED : BLACK;
      var all = legalMoves(side), out = [];
      for (var i = 0; i < all.length; i++) {
        if (((all[i] / 90) | 0) === from) out.push(all[i] % 90);
      }
      return out;
    }

    /* ---- 评估：子力 + 位置（马炮过河、兵过河加分） ---- */
    function posBonus(t, x, y, side) {
      var adv = side === RED ? (9 - y) : y;   // 0=自家底线，9=对方底线
      var center = 4 - Math.abs(x - 4);       // 0..4
      if (t === KNIGHT) return center * 6 + adv * 4 + (adv >= 5 ? 20 : 0);
      if (t === CANNON) return center * 5 + adv * 3 + (adv >= 5 ? 25 : 0);
      if (t === PAWN) return (adv >= 5 ? 60 : 0) + (adv >= 7 ? 40 : 0) + (center === 4 ? 10 : 0);
      if (t === ROOK) return center * 4 + adv * 3;
      return 0;
    }

    function evaluate(side) {
      var sc = 0;
      for (var i = 0; i < 90; i++) {
        var p = board[i];
        if (p === 0) continue;
        var t = p > 0 ? p : -p;
        var s = p > 0 ? RED : BLACK;
        sc += s * (VAL[t] + posBonus(t, i % 9, (i / 9) | 0, s));
      }
      return side === RED ? sc : -sc;
    }

    /* ---- 着法排序：吃子优先 + killer ---- */
    function scoreMove(mv, killer) {
      var to = mv % 90, cap = board[to];
      if (cap !== 0) {
        var from = (mv / 90) | 0, mp = board[from];
        var cv = VAL[cap > 0 ? cap : -cap];
        var av = VAL[mp > 0 ? mp : -mp];
        return 100000 + cv * 10 - av;
      }
      if (mv === killer) return 90000;
      return 0;
    }

    function orderMoves(moves, ply) {
      var killer = killers[ply] || 0;
      var i, j, mv, s;
      for (i = 0; i < moves.length; i++) orderBuf[i] = scoreMove(moves[i], killer);
      for (i = 1; i < moves.length; i++) {
        mv = moves[i]; s = orderBuf[i];
        j = i - 1;
        while (j >= 0 && orderBuf[j] < s) {
          moves[j + 1] = moves[j]; orderBuf[j + 1] = orderBuf[j];
          j--;
        }
        moves[j + 1] = mv; orderBuf[j + 1] = s;
      }
    }

    /* ---- negamax + alpha-beta ---- */
    function negamax(depth, alpha, beta, side, ply) {
      nodes++;
      if ((nodes & 127) === 0 && Date.now() > deadline) { aborted = true; return 0; }
      if (depth <= 0) return evaluate(side);
      var buf = bufs[ply] || (bufs[ply] = []);
      var moves = genPseudo(side, buf);
      if (moves.length === 0) return -MATE + ply;
      orderMoves(moves, ply);
      var best = -INF, legal = 0, i, mv, cap, sc;
      for (i = 0; i < moves.length; i++) {
        mv = moves[i];
        cap = make(mv);
        if (inCheck(side)) { unmake(mv, cap); continue; }
        legal++;
        sc = -negamax(depth - 1, -beta, -alpha, -side, ply + 1);
        unmake(mv, cap);
        if (aborted) return 0;
        if (sc > best) {
          best = sc;
          if (sc > alpha) alpha = sc;
        }
        if (alpha >= beta) { killers[ply] = mv; break; }
      }
      if (legal === 0) return -MATE + ply; // 将死 / 困毙
      return best;
    }

    /* ---- 迭代加深找最佳着法 ---- */
    function bestMove(side, budget) {
      budget = budget || 360;
      deadline = Date.now() + budget;
      aborted = false;
      nodes = 0;
      killers = [];
      bufs = [];
      var rootMoves = legalMoves(side);
      if (!rootMoves.length) return -1;
      var best = rootMoves[0];
      orderMoves(rootMoves, 0);
      for (var depth = 1; depth <= 6; depth++) {
        var alpha = -INF, localBest = -INF, localMove = -1, i, mv, cap, sc;
        for (i = 0; i < rootMoves.length; i++) {
          mv = rootMoves[i];
          cap = make(mv);
          sc = -negamax(depth - 1, -INF, -alpha, -side, 1);
          unmake(mv, cap);
          if (aborted) break;
          if (sc > localBest) { localBest = sc; localMove = mv; }
          if (sc > alpha) alpha = sc;
        }
        if (aborted) break;
        if (localMove >= 0) {
          best = localMove;
          var pos = rootMoves.indexOf(best);
          if (pos > 0) { rootMoves.splice(pos, 1); rootMoves.unshift(best); }
        }
        if (localBest >= MATE - 100) break;   // 已算到杀棋
        if (Date.now() > deadline - 12) break;
      }
      return best;
    }

    reset();

    return {
      board: board,
      hidden: hidden,
      fake: fake,
      jieqi: jieqiMode,
      isHidden: function (i) { return jieqiMode && hidden[i] === 1; },
      effectiveType: effTypeAt,
      reset: reset,
      legalMoves: legalMoves,
      movesFrom: movesFrom,
      hasLegal: hasLegal,
      inCheck: inCheck,
      apply: make,
      revert: unmake,
      best: bestMove,
      stats: function () { return { nodes: nodes }; }
    };
  }

  /* ================= 页面样式 ================= */
  var CSS = [
    '.ghX-wrap{display:flex;flex-direction:column;height:100%;min-height:0;}',
    '.ghX-hud{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 16px 6px;font-size:12px;color:#8b98a5;}',
    '.ghX-side{display:flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;}',
    '.ghX-side.on{color:#e6edf3;font-weight:600;background:#1b2330;}',
    '.ghX-mode{flex:0 0 auto;padding:5px 11px;border-radius:999px;border:1px solid #2b3543;background:#161b22;color:#9fb0c0;font-size:12px;line-height:1.15;font-family:inherit;cursor:pointer;}',
    '.ghX-mode.on{background:#b91c1c;border-color:#ef4444;color:#fff;font-weight:600;}',
    '.ghX-dot{width:13px;height:13px;border-radius:50%;display:inline-block;flex:0 0 auto;}',
    '.ghX-dot.red{background:#dc2626;border:1px solid #fca5a5;}',
    '.ghX-dot.black{background:#111827;border:1px solid #6b7280;}',
    '.ghX-meta{font-variant-numeric:tabular-nums;}',
    '.ghX-board{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;padding:4px 10px 0;}',
    '.ghX-board canvas{border-radius:14px;box-shadow:0 10px 28px rgba(0,0,0,.45);touch-action:none;display:block;}',
    '.ghX-bar{flex:0 0 auto;display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));}',
    '.ghX-bar .btn{flex:1;font-size:14px;padding:11px 4px;white-space:nowrap;}'
  ].join('');

  var RED_GLYPH = { 1: '帥', 2: '仕', 3: '相', 4: '馬', 5: '車', 6: '炮', 7: '兵' };
  var BLACK_GLYPH = { 1: '將', 2: '士', 3: '象', 4: '馬', 5: '車', 6: '砲', 7: '卒' };
  var TYPE_LABEL = ['', '将帅', '士', '象', '马', '车', '炮', '兵卒'];

  /* ================= 注册游戏 ================= */
  registerGame({
    id: 'xiangqi',
    name: '中国象棋',
    icon: '♟️',
    desc: '完整走法 · 人机 / 双人 / 揭棋',
    order: 4,
    mount: function (root, api) {
      var style = document.createElement('style');
      style.textContent = CSS;
      root.appendChild(style);

      var wrap = document.createElement('div');
      wrap.className = 'ghX-wrap';
      wrap.innerHTML = [
        '<div class="ghX-hud">',
        '  <span class="ghX-side" data-k="you"><i class="ghX-dot red"></i>你 · 红</span>',
        '  <span class="ghX-meta" data-k="info">第 0 手</span>',
        '  <button type="button" class="ghX-mode" data-act="mode">双人</button>',
        '  <span class="ghX-side" data-k="ai"><i class="ghX-dot black"></i>AI · 黑</span>',
        '</div>',
        '<div class="ghX-board"><canvas></canvas></div>',
        '<div class="ghX-bar">',
        '  <button type="button" class="btn ghost" data-act="undo">悔棋</button>',
        '  <button type="button" class="btn ghost" data-act="new">重新开始</button>',
        '</div>'
      ].join('');
      root.appendChild(wrap);

      var boardWrap = wrap.querySelector('.ghX-board');
      var cvs = boardWrap.querySelector('canvas');
      var hudYou = wrap.querySelector('[data-k="you"]');
      var hudAi = wrap.querySelector('[data-k="ai"]');
      var hudInfo = wrap.querySelector('[data-k="info"]');
      var btnUndo = wrap.querySelector('[data-act="undo"]');
      var btnNew = wrap.querySelector('[data-act="new"]');
      var btnMode = wrap.querySelector('[data-act="mode"]');

      var HUMAN = RED, AI = BLACK;
      var mode = api.storage.get('mode', 'pve');   // 'pve' 人机 / 'pvp' 双人同机 / 'jieqi' 揭棋（双人）
      if (mode !== 'pvp' && mode !== 'jieqi') mode = 'pve';
      var core = createCore(mode === 'jieqi');
      var history = [];          // [{mv, cap}]
      var sel = -1;
      var legalList = [];
      var legalSet = {};
      var lastFrom = -1, lastTo = -1;
      var idleMoves = 0;
      var over = false, thinking = false, destroyed = false, timer = null;
      var geo = { cell: 0, margin: 0, w: 0, h: 0 };
      var dpr = Math.min(global.devicePixelRatio || 1, 3);

      /* ---- 当前该谁走：红先，按手数奇偶判断（两种模式通用） ---- */
      function turnSide() { return history.length % 2 === 0 ? RED : BLACK; }
      function sideName(s) { return s === RED ? '红方' : '黑方'; }
      function turnText() { return '轮到' + sideName(turnSide()); }

      function refreshHud() {
        var turn = turnSide();
        if (mode !== 'pve') {
          hudYou.innerHTML = '<i class="ghX-dot red"></i>红方';
          hudAi.innerHTML = '<i class="ghX-dot black"></i>黑方';
          hudYou.classList.toggle('on', turn === RED && !over);
          hudAi.classList.toggle('on', turn === BLACK && !over);
        } else {
          hudYou.innerHTML = '<i class="ghX-dot red"></i>你 · 红';
          hudAi.innerHTML = '<i class="ghX-dot black"></i>AI · 黑';
          hudYou.classList.toggle('on', !thinking && !over);
          hudAi.classList.toggle('on', thinking && !over);
        }
        hudInfo.textContent = (mode === 'jieqi' ? '揭棋 · ' : '') + '第 ' + history.length + ' 手';
        btnMode.textContent = mode === 'pve' ? '双人' : mode === 'pvp' ? '揭棋' : '人机';
        btnMode.classList.toggle('on', mode !== 'pve');
      }

      /* ---------------- 尺寸 ---------------- */
      function layout() {
        if (destroyed) return;
        var aw = boardWrap.clientWidth, ah = boardWrap.clientHeight;
        if (aw <= 0 || ah <= 0) return;
        var cell = Math.floor(Math.min((aw - 6) / 9.4, (ah - 6) / 10.4));
        if (cell < 16) cell = 16;
        var margin = Math.round(cell * 0.7);
        var w = 8 * cell + margin * 2, h = 9 * cell + margin * 2;
        if (cell === geo.cell && w === geo.w && h === geo.h) return;
        geo.cell = cell; geo.margin = margin; geo.w = w; geo.h = h;
        cvs.style.width = w + 'px';
        cvs.style.height = h + 'px';
        cvs.width = Math.max(1, Math.round(w * dpr));
        cvs.height = Math.max(1, Math.round(h * dpr));
        draw();
      }

      /* ---------------- 绘制 ---------------- */
      function drawMark(ctx, px, py, cell, skip) {
        var len = cell * 0.22, gap = cell * 0.1;
        var dirs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
        ctx.beginPath();
        for (var i = 0; i < 4; i++) {
          var sx = dirs[i][0], sy = dirs[i][1];
          if (sx < 0 && skip.left) continue;
          if (sx > 0 && skip.right) continue;
          if (sy < 0 && skip.top) continue;
          if (sy > 0 && skip.bottom) continue;
          var bx = px + sx * gap, by = py + sy * gap;
          ctx.moveTo(bx, by + sy * len);
          ctx.lineTo(bx, by);
          ctx.lineTo(bx + sx * len, by);
        }
        ctx.stroke();
      }

      function drawPiece(ctx, px, py, r, p, selected, isHidden) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(px + r * 0.12, py + r * 0.16, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(78,44,8,.28)';
        ctx.fill();
        var g = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.1, px, py, r * 1.05);
        if (isHidden) {
          g.addColorStop(0, '#5a4638');
          g.addColorStop(0.62, '#3a2b21');
          g.addColorStop(1, '#1f1511');
        } else {
          g.addColorStop(0, '#fffdf6');
          g.addColorStop(0.62, '#f4e6c8');
          g.addColorStop(1, '#dcc49a');
        }
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = g;
        ctx.fill();
        var isRed = p > 0;
        if (isHidden) {
          ctx.strokeStyle = 'rgba(245,205,130,.85)';
          ctx.lineWidth = Math.max(1.2, r * 0.075);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(px, py, r * 0.8, 0, Math.PI * 2);
          ctx.lineWidth = Math.max(1, r * 0.045);
          ctx.strokeStyle = 'rgba(245,205,130,.38)';
          ctx.stroke();
          ctx.fillStyle = 'rgba(245,205,130,.95)';
          ctx.font = '700 ' + Math.round(r * 0.92) +
            'px "Kaiti SC","STKaiti","Songti SC","SimSun","PingFang SC",serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('?', px, py + r * 0.04);
        } else {
          ctx.strokeStyle = isRed ? 'rgba(178,50,41,.95)' : 'rgba(30,30,30,.95)';
          ctx.lineWidth = Math.max(1.2, r * 0.075);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(px, py, r * 0.8, 0, Math.PI * 2);
          ctx.lineWidth = Math.max(1, r * 0.045);
          ctx.strokeStyle = isRed ? 'rgba(178,50,41,.6)' : 'rgba(30,30,30,.6)';
          ctx.stroke();
          var glyph = (isRed ? RED_GLYPH : BLACK_GLYPH)[isRed ? p : -p];
          ctx.fillStyle = isRed ? '#b91c1c' : '#151515';
          ctx.font = '700 ' + Math.round(r * 1.14) +
            'px "Kaiti SC","STKaiti","Songti SC","SimSun","PingFang SC",serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(glyph, px, py + r * 0.05);
        }
        if (selected) {
          ctx.beginPath();
          ctx.arc(px, py, r + Math.max(2, r * 0.12), 0, Math.PI * 2);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = Math.max(2, r * 0.1);
          ctx.stroke();
        }
        ctx.restore();
      }

      function draw() {
        if (!geo.cell) return;
        var ctx = cvs.getContext('2d');
        if (!ctx) return;
        var W = geo.w, H = geo.h, cell = geo.cell, m = geo.margin;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        /* 木纹底 */
        var g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#f2d9ad');
        g.addColorStop(0.5, '#e7c68f');
        g.addColorStop(1, '#d8ae6d');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.globalAlpha = 0.06;
        for (var i = 0; i < 24; i++) {
          ctx.strokeStyle = i % 2 ? '#8a5a1c' : '#fff6e0';
          ctx.lineWidth = 1 + (i % 3) * 0.7;
          var yy = (i / 24) * H;
          ctx.beginPath();
          ctx.moveTo(0, yy);
          ctx.bezierCurveTo(W * 0.35, yy + 8, W * 0.65, yy - 8, W, yy + 3);
          ctx.stroke();
        }
        ctx.restore();

        var x0 = m, y0 = m, bw = 8 * cell, bh = 9 * cell;

        /* 外装饰框 */
        ctx.strokeStyle = 'rgba(112,68,20,.9)';
        ctx.lineWidth = Math.max(2, cell * 0.07);
        var off = cell * 0.26;
        ctx.strokeRect(x0 - off, y0 - off, bw + off * 2, bh + off * 2);

        /* 网格 */
        ctx.strokeStyle = 'rgba(78,46,12,.9)';
        ctx.lineWidth = Math.max(1, cell * 0.045);
        var r, c, px, py;
        for (r = 0; r <= 9; r++) {
          py = y0 + r * cell;
          ctx.beginPath(); ctx.moveTo(x0, py); ctx.lineTo(x0 + bw, py); ctx.stroke();
        }
        for (c = 0; c <= 8; c++) {
          px = x0 + c * cell;
          if (c === 0 || c === 8) {
            ctx.beginPath(); ctx.moveTo(px, y0); ctx.lineTo(px, y0 + bh); ctx.stroke();
          } else {
            ctx.beginPath(); ctx.moveTo(px, y0); ctx.lineTo(px, y0 + 4 * cell); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(px, y0 + 5 * cell); ctx.lineTo(px, y0 + bh); ctx.stroke();
          }
        }

        /* 九宫斜线 */
        var dlines = [[3, 0, 5, 2], [5, 0, 3, 2], [3, 7, 5, 9], [5, 7, 3, 9]];
        for (i = 0; i < dlines.length; i++) {
          ctx.beginPath();
          ctx.moveTo(x0 + dlines[i][0] * cell, y0 + dlines[i][1] * cell);
          ctx.lineTo(x0 + dlines[i][2] * cell, y0 + dlines[i][3] * cell);
          ctx.stroke();
        }

        /* 楚河汉界 */
        ctx.save();
        ctx.fillStyle = 'rgba(96,56,12,.85)';
        ctx.font = '600 ' + Math.round(cell * 0.5) +
          'px "Kaiti SC","STKaiti","Songti SC","SimSun",serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var my = y0 + 4.5 * cell;
        ctx.fillText('楚 河', x0 + 2 * cell, my);
        ctx.fillText('漢 界', x0 + 6 * cell, my);
        ctx.restore();

        /* 兵炮位标记 */
        ctx.strokeStyle = 'rgba(96,56,12,.85)';
        ctx.lineWidth = Math.max(1, cell * 0.05);
        var marks = [[1, 2], [7, 2], [1, 7], [7, 7],
          [0, 3], [2, 3], [4, 3], [6, 3], [8, 3],
          [0, 6], [2, 6], [4, 6], [6, 6], [8, 6]];
        for (i = 0; i < marks.length; i++) {
          var mx = marks[i][0], myy = marks[i][1];
          drawMark(ctx, x0 + mx * cell, y0 + myy * cell, cell, {
            left: mx === 0, right: mx === 8, top: myy === 0, bottom: myy === 9
          });
        }

        /* 棋子 */
        for (var idx = 0; idx < 90; idx++) {
          var p = core.board[idx];
          if (!p) continue;
          drawPiece(ctx, x0 + (idx % 9) * cell, y0 + ((idx / 9) | 0) * cell,
            cell * 0.44, p, idx === sel, mode === 'jieqi' && core.hidden[idx] === 1);
        }

        /* 最后一步 */
        function ringAt(qidx, alpha) {
          if (qidx < 0) return;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = Math.max(2, cell * 0.06);
          ctx.beginPath();
          ctx.arc(x0 + (qidx % 9) * cell, y0 + ((qidx / 9) | 0) * cell, cell * 0.47, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ringAt(lastFrom, 0.45);
        ringAt(lastTo, 0.95);

        /* 可走点 */
        if (sel >= 0) {
          for (i = 0; i < legalList.length; i++) {
            var to = legalList[i];
            var tx = x0 + (to % 9) * cell, ty = y0 + ((to / 9) | 0) * cell;
            if (core.board[to] !== 0) {
              ctx.save();
              ctx.strokeStyle = 'rgba(239,68,68,.9)';
              ctx.lineWidth = Math.max(2, cell * 0.07);
              ctx.beginPath();
              ctx.arc(tx, ty, cell * 0.47, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            } else {
              ctx.beginPath();
              ctx.arc(tx, ty, Math.max(3, cell * 0.13), 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(22,163,74,.85)';
              ctx.fill();
            }
          }
        }
        refreshHud();
      }

      /* ---------------- 交互 ---------------- */
      function tapToIdx(e) {
        var rect = cvs.getBoundingClientRect();
        var cx = e.clientX - rect.left, cy = e.clientY - rect.top;
        var col = Math.round((cx - geo.margin) / geo.cell);
        var row = Math.round((cy - geo.margin) / geo.cell);
        if (col < 0 || col > 8 || row < 0 || row > 9) return -1;
        var px = geo.margin + col * geo.cell, py = geo.margin + row * geo.cell;
        if (Math.abs(px - cx) > geo.cell * 0.72 || Math.abs(py - cy) > geo.cell * 0.72) return -1;
        return row * 9 + col;
      }

      function clearSel() {
        sel = -1;
        legalList = [];
        legalSet = {};
      }

      function onTap(e) {
        if (over || thinking || destroyed) return;
        var idx = tapToIdx(e);
        if (idx < 0) return;
        if (sel >= 0 && legalSet[idx]) {
          doMove(sel * 90 + idx);
          return;
        }
        var p = core.board[idx];
        var mySide = mode === 'pve' ? HUMAN : turnSide();
        if (p !== 0 && (p > 0 ? RED : BLACK) === mySide) {  // 选当前该走的一方的子
          sel = idx;
          legalList = core.movesFrom(idx);
          legalSet = {};
          for (var i = 0; i < legalList.length; i++) legalSet[legalList[i]] = true;
          if (mode === 'jieqi') {
            var hint = core.hidden[idx]
              ? sideName(mySide) + ' 选了暗子：按「' + TYPE_LABEL[core.effectiveType(idx)] + '」走，走完翻开'
              : sideName(mySide) + ' ' + (RED_GLYPH[core.effectiveType(idx)] || '') + ' 已选中';
            api.setStatus((core.inCheck(mySide) ? '将军！' : '') + hint);
          }
          draw();
        } else {
          clearSel();
          if (mode === 'jieqi') api.setStatus((core.inCheck(turnSide()) ? '将军！' : '') + turnText());
          draw();
        }
      }

      function updateScore() {
        api.setScore('第 ' + history.length + ' 手');
      }

      function afterHumanMove() {
        updateScore();
        if (core.inCheck(AI)) {
          if (!core.hasLegal(AI)) { finish(HUMAN); return; }
          api.setStatus('将军！AI 思考中…');
        } else if (!core.hasLegal(AI)) {
          finish(HUMAN);
          return;
        } else {
          api.setStatus('AI 思考中…');
        }
        if (idleMoves >= 120) { finish(0); return; }
        thinking = true;
        refreshHud();
        timer = setTimeout(aiTurn, 30);
      }

      /* 双人模式下的接力：只判胜负/将军，不跑 AI */
      function afterPvpMove(side) {
        updateScore();
        var next = -side;
        if (core.inCheck(next)) {
          if (!core.hasLegal(next)) { finish(side); return; }   // 将死
          api.setStatus('将军！' + turnText());
        } else if (!core.hasLegal(next)) {
          finish(side);                                        // 困毙
          return;
        } else {
          api.setStatus(turnText());
        }
        if (idleMoves >= 120) finish(0);
      }

      function doMove(mv) {
        var side = turnSide();
        var wasHidden = mode === 'jieqi' && core.hidden[(mv / 90) | 0] === 1;
        var cap = core.apply(mv);
        history.push({ mv: mv, cap: cap });
        lastFrom = (mv / 90) | 0;
        lastTo = mv % 90;
        idleMoves = cap === 0 ? idleMoves + 1 : 0;
        clearSel();
        api.vibrate(8);
        if (wasHidden) {
          var tt = core.board[lastTo];
          tt = tt > 0 ? tt : -tt;
          api.toast('翻开：' + sideName(side) + ' ' + (side === RED ? RED_GLYPH : BLACK_GLYPH)[tt]);
        }
        draw();
        if (mode !== 'pve') afterPvpMove(side);
        else afterHumanMove();
      }

      /* ---------------- AI ---------------- */
      function aiTurn() {
        timer = null;
        if (mode !== 'pve') return;      // 双人/揭棋模式不跑 AI
        if (destroyed) return;
        var mv = core.best(AI, 360);
        if (destroyed) return;
        if (mv < 0) { thinking = false; finish(HUMAN); return; }
        var cap = core.apply(mv);
        history.push({ mv: mv, cap: cap });
        lastFrom = (mv / 90) | 0;
        lastTo = mv % 90;
        idleMoves = cap === 0 ? idleMoves + 1 : 0;
        thinking = false;
        updateScore();
        draw();
        if (core.inCheck(HUMAN)) {
          if (!core.hasLegal(HUMAN)) { finish(AI); return; }
          api.setStatus('你被将军了，快解将！');
        } else if (!core.hasLegal(HUMAN)) {
          finish(AI);   // 困毙
          return;
        } else {
          api.setStatus('轮到你（红方）');
        }
        if (idleMoves >= 120) finish(0);
      }

      /* ---------------- 结算 ---------------- */
      /* winner: RED / BLACK / 0（和棋） */
      function finish(winner) {
        over = true;
        thinking = false;
        if (timer) { clearTimeout(timer); timer = null; }
        api.vibrate([12, 40, 18]);
        var buttons = [
          { label: '再来一局', primary: true, onClick: newGame },
          { label: '返回', onClick: function () { api.back(); } }
        ];
        if (mode !== 'pve') {
          if (winner === 0) {
            api.setStatus('和棋');
            api.showResult('和棋', '60 回合无吃子，按规则判和。', buttons);
          } else if (winner === RED) {
            api.setStatus('红方胜');
            api.showResult('红方胜', '红方将死黑方，赢下这局。', buttons);
          } else {
            api.setStatus('黑方胜');
            api.showResult('黑方胜', '红帅被困，黑方赢下这局。', buttons);
          }
        } else if (winner === HUMAN) {
          api.setStatus('你赢了');
          api.showResult('将死黑方！', '漂亮的杀招，AI 认输。', buttons);
        } else if (winner === AI) {
          api.setStatus('AI 赢了');
          api.showResult('红帅被将死', '山穷水尽，再来一局扳回来。', buttons);
        } else {
          api.setStatus('和棋');
          api.showResult('和棋', '60 回合无吃子，按规则判和。', buttons);
        }
      }

      /* ---------------- 悔棋 / 重开 ---------------- */
      function undo() {
        if (mode === 'pve' && thinking) { api.toast('AI 正在思考，稍等'); return; }
        if (!history.length) { api.toast('还没有走棋'); return; }
        api.closeOverlays();
        over = false;
        idleMoves = 0;
        var guard = 0, h;
        if (mode !== 'pve') {
          h = history.pop();                // 双人：只退一步（不是两步）
          core.revert(h.mv, h.cap);
        } else {
          while (history.length && guard++ < 3) {
            h = history.pop();
            var mover = core.board[h.mv % 90];
            core.revert(h.mv, h.cap);
            if (mover > 0) break;           // 退到红方（人）走棋
          }
        }
        if (history.length) {
          var last = history[history.length - 1];
          lastFrom = (last.mv / 90) | 0;
          lastTo = last.mv % 90;
        } else {
          lastFrom = -1; lastTo = -1;
        }
        clearSel();
        updateScore();
        draw();
        if (mode !== 'pve') {
          api.setStatus((core.inCheck(turnSide()) ? '将军！' : '') + turnText());
        } else if (core.inCheck(HUMAN)) api.setStatus('你被将军了，快解将！');
        else api.setStatus('轮到你（红方）');
      }

      function newGame() {
        if (timer) { clearTimeout(timer); timer = null; }
        api.closeOverlays();
        core = createCore(mode === 'jieqi');
        history = [];
        idleMoves = 0;
        lastFrom = -1; lastTo = -1;
        over = false;
        thinking = false;
        clearSel();
        updateScore();
        draw();
        api.setStatus(mode === 'pve' ? '轮到你（红方）'
          : mode === 'jieqi' ? '揭棋 · 轮到红方（暗子按原位走法走）' : '轮到红方');
      }

      /* ---------------- 模式切换 ---------------- */
      function toggleMode() {
        mode = mode === 'pve' ? 'pvp' : mode === 'pvp' ? 'jieqi' : 'pve';
        api.storage.set('mode', mode);
        newGame();
        api.toast(mode === 'pve' ? '人机对战：AI 执黑'
          : mode === 'pvp' ? '双人同机：红先，双方轮流走子'
          : '揭棋：暗子按原位走法走，走完翻开；明士出宫、明象过河');
      }

      /* ---------------- 事件 ---------------- */
      function onResize() { layout(); }

      cvs.addEventListener('click', onTap);
      btnUndo.addEventListener('click', undo);
      btnNew.addEventListener('click', newGame);
      btnMode.title = '切换玩法：人机 → 双人 → 揭棋';
      btnMode.addEventListener('click', toggleMode);
      global.addEventListener('resize', onResize);
      global.addEventListener('orientationchange', onResize);

      updateScore();
      refreshHud();
      api.setStatus(mode === 'pve' ? '轮到你（红方）'
        : mode === 'jieqi' ? '揭棋 · 轮到红方（暗子按原位走法走）' : '轮到红方');
      layout();
      setTimeout(layout, 30);

      return {
        destroy: function () {
          destroyed = true;
          if (timer) { clearTimeout(timer); timer = null; }
          cvs.removeEventListener('click', onTap);
          btnUndo.removeEventListener('click', undo);
          btnNew.removeEventListener('click', newGame);
          btnMode.removeEventListener('click', toggleMode);
          global.removeEventListener('resize', onResize);
          global.removeEventListener('orientationchange', onResize);
          try { api.closeOverlays(); } catch (e) {}
        }
      };
    }
  });

  /* 供 node 单测使用（浏览器里 __GAMEHUB_TEST__ 不存在，不暴露任何东西） */
  if (global && global.__GAMEHUB_TEST__) global.__xiangqiCore = createCore;
})(typeof window !== 'undefined' ? window : globalThis);
