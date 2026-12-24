/* 杭州麻将 · 单机（你 + 3 个 AI）
 * 规则：136 张（万/筒/条 1-9 ×4 + 东南西北中发白 ×4），白板 = 财神（万能牌，不能被吃碰、不参与杠、平时不能打出）；
 *      纯自摸（点炮不能胡）；可以吃（仅上家）/碰/杠（明杠/暗杠/补杠）；4 面子 + 1 将 或 七对。
 * 飞财：出牌阶段可以把财神「飞」出去（进弃牌堆并标记）；胡牌时手牌没有财神 → 按「无财」算，+1 番（只加 1 次）。
 * 财飘：听牌（13 张、差一张胡）且手里有财神时可以「飘」：消耗 1 张财神，手牌 -1，需多摸 1 张才能胡
 *      （胡牌时动用牌数 = 14 + 飘数）；1/2/3 飘 = 2/3/4 番；飘后未胡按 飘数×2 分赔给胡牌者（流局不赔）；
 *      飘可连飘（最多 3 张）；飘出去的财神不算飞财、不能再打出；飘与飞财互斥。
 * 番数（括号内为无财）：平胡 0(1)、七对 2(3)、杠开 1(2)、豪华七对 3(4)；飘 1/2/3 = 2/3/4；封顶 4 番。
 * 结算：1 番 = 底分翻一倍 —— 庄家自摸三家各付 8×2^番；闲家自摸庄付 8×2^番、两闲各付 1×2^番；
 *      飘后未胡的玩家另按 飘数×2 分赔给胡牌者。分数累计存 localStorage。
 * AI：向听数（支持财神万能）+ 有效牌张数，听牌优先听多张；副露只在能降向听时才动手，杠只在不亏时杠；
 *     听牌后财神多余时飞财、听牌且有财神时按概率（可连）飘。
 * 实现：纯 DOM（深色牌桌），定时器 / 监听全部在 destroy() 清理。
 */
(function () {
  'use strict';

  /* ============================================================
   *  纯逻辑（不碰 DOM，可单独抽出来跑单测）
   * ============================================================ */
  /* CORE-START */
  var JOKER = 33;
  var NUM_CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  var SUIT_CN = ['万', '筒', '条'];
  var HONOR_CN = ['东', '南', '西', '北', '中', '发', '白'];

  function tileMain(t) {
    if (t === JOKER) return '财';
    if (t < 27) return NUM_CN[t % 9];
    return HONOR_CN[t - 27];
  }
  function tileSub(t) {
    if (t === JOKER) return '神';
    if (t < 27) return SUIT_CN[(t / 9) | 0];
    return t <= 30 ? '风' : '';
  }
  function tileName(t) {
    if (t === JOKER) return '财神';
    if (t < 27) return NUM_CN[t % 9] + SUIT_CN[(t / 9) | 0];
    if (t <= 30) return HONOR_CN[t - 27] + '风';
    return t === 31 ? '红中' : '发财';
  }
  function makeWall() {
    var w = [], t, i, j, tmp;
    for (t = 0; t < 34; t++) for (i = 0; i < 4; i++) w.push(t);
    for (i = w.length - 1; i > 0; i--) {
      j = (Math.random() * (i + 1)) | 0;
      tmp = w[i]; w[i] = w[j]; w[j] = tmp;
    }
    return w;
  }
  function sortHand(h) { h.sort(function (a, b) { return a - b; }); return h; }
  function analyze(hand) {
    var cnt = new Array(34).fill(0), jokers = 0, i, t;
    for (i = 0; i < hand.length; i++) { t = hand[i]; if (t === JOKER) jokers++; else cnt[t]++; }
    return { cnt: cnt, jokers: jokers };
  }
  function countOf(hand, t) {
    var n = 0;
    for (var i = 0; i < hand.length; i++) if (hand[i] === t) n++;
    return n;
  }
  function removeCopies(hand, t, n) {
    var h = hand.slice(), i;
    for (i = 0; i < n; i++) {
      var idx = h.indexOf(t);
      if (idx < 0) break;
      h.splice(idx, 1);
    }
    return h;
  }

  /* ---- 和牌判定：4 面子 + 1 将（财神万能）；meldCount = 已副露面子数 ---- */
  function canWinHand(hand, meldCount) {
    var need = 4 - meldCount;
    if (hand.length !== need * 3 + 2) return false;
    if (meldCount === 0 && hand.length === 14 && sevenPairsInfo(hand, 0)) return true;
    var a = analyze(hand);
    return winRec(a.cnt, a.jokers, need, true);
  }
  function winRec(cnt, jk, needM, needP) {
    var i = 0, ok;
    while (i < 34 && cnt[i] === 0) i++;
    if (i === 34) return jk === needM * 3 + (needP ? 2 : 0);
    if (needP) {
      if (cnt[i] >= 2) {
        cnt[i] -= 2; ok = winRec(cnt, jk, needM, false); cnt[i] += 2;
        if (ok) return true;
      }
      if (jk >= 1) {
        cnt[i] -= 1; ok = winRec(cnt, jk - 1, needM, false); cnt[i] += 1;
        if (ok) return true;
      }
      if (jk >= 2) { if (winRec(cnt, jk - 2, needM, false)) return true; }
    }
    if (needM > 0) {
      if (cnt[i] >= 3) {
        cnt[i] -= 3; ok = winRec(cnt, jk, needM - 1, needP); cnt[i] += 3;
        if (ok) return true;
      }
      if (cnt[i] >= 2 && jk >= 1) {
        cnt[i] -= 2; ok = winRec(cnt, jk - 1, needM - 1, needP); cnt[i] += 2;
        if (ok) return true;
      }
      if (cnt[i] >= 1 && jk >= 2) {
        cnt[i] -= 1; ok = winRec(cnt, jk - 2, needM - 1, needP); cnt[i] += 1;
        if (ok) return true;
      }
      if (i < 27 && (i % 9) <= 6) {
        if (cnt[i + 1] > 0 && cnt[i + 2] > 0) {
          cnt[i]--; cnt[i + 1]--; cnt[i + 2]--;
          ok = winRec(cnt, jk, needM - 1, needP);
          cnt[i]++; cnt[i + 1]++; cnt[i + 2]++;
          if (ok) return true;
        }
        if (cnt[i + 1] > 0 && jk >= 1) {
          cnt[i]--; cnt[i + 1]--;
          ok = winRec(cnt, jk - 1, needM - 1, needP);
          cnt[i]++; cnt[i + 1]++;
          if (ok) return true;
        }
        if (cnt[i + 2] > 0 && jk >= 1) {
          cnt[i]--; cnt[i + 2]--;
          ok = winRec(cnt, jk - 1, needM - 1, needP);
          cnt[i]++; cnt[i + 2]++;
          if (ok) return true;
        }
        if (jk >= 2) {
          cnt[i]--;
          ok = winRec(cnt, jk - 2, needM - 1, needP);
          cnt[i]++;
          if (ok) return true;
        }
      }
    }
    return false;
  }

  /* ---- 七对（含豪华七对：每组四张 ×2） ---- */
  function sevenPairsInfo(hand, meldCount) {
    if (meldCount !== 0 || hand.length !== 14) return null;
    var a = analyze(hand), pairs = 0, odd = 0, quads = 0, t;
    for (t = 0; t < 34; t++) {
      pairs += a.cnt[t] >> 1;
      if (a.cnt[t] & 1) odd++;
      if (a.cnt[t] === 4) quads++;
    }
    var useJ = Math.min(odd, a.jokers), left = a.jokers - useJ;
    pairs += useJ;
    if (left & 1) return null;
    pairs += left >> 1;
    if (pairs < 7) return null;
    return { pairs: pairs, quads: quads };
  }

  /* ---- 爆头：13 张 = 4 面子 + 1 张财神（摸任意牌都胡） ---- */
  function isBaoTou(hand13, meldCount) {
    var need = 4 - meldCount;
    if (hand13.length !== need * 3 + 1) return false;
    var a = analyze(hand13);
    return baoRec(a.cnt, a.jokers, need);
  }
  function baoRec(cnt, jk, needM) {
    var i = 0, ok;
    while (i < 34 && cnt[i] === 0) i++;
    if (i === 34) return jk === 1;
    if (needM === 0) return false;
    if (cnt[i] >= 3) { cnt[i] -= 3; ok = baoRec(cnt, jk, needM - 1); cnt[i] += 3; if (ok) return true; }
    if (cnt[i] >= 2 && jk >= 1) { cnt[i] -= 2; ok = baoRec(cnt, jk - 1, needM - 1); cnt[i] += 2; if (ok) return true; }
    if (cnt[i] >= 1 && jk >= 2) { cnt[i] -= 1; ok = baoRec(cnt, jk - 2, needM - 1); cnt[i] += 1; if (ok) return true; }
    if (i < 27 && (i % 9) <= 6) {
      if (cnt[i + 1] > 0 && cnt[i + 2] > 0) {
        cnt[i]--; cnt[i + 1]--; cnt[i + 2]--; ok = baoRec(cnt, jk, needM - 1);
        cnt[i]++; cnt[i + 1]++; cnt[i + 2]++;
        if (ok) return true;
      }
      if (cnt[i + 1] > 0 && jk >= 1) {
        cnt[i]--; cnt[i + 1]--; ok = baoRec(cnt, jk - 1, needM - 1); cnt[i]++; cnt[i + 1]++;
        if (ok) return true;
      }
      if (cnt[i + 2] > 0 && jk >= 1) {
        cnt[i]--; cnt[i + 2]--; ok = baoRec(cnt, jk - 1, needM - 1); cnt[i]++; cnt[i + 2]++;
        if (ok) return true;
      }
      if (jk >= 2) { cnt[i]--; ok = baoRec(cnt, jk - 2, needM - 1); cnt[i]++; if (ok) return true; }
    }
    return false;
  }

  /* ---- 向听数（支持财神万能；meldCount 为已副露面子数） ---- */
  function shanten(hand, meldCount) {
    var need = 4 - meldCount;
    var a = analyze(hand);
    var top = 2 * need + (hand.length >= need * 3 + 2 ? 1 : 0);
    var best = maxScore(a.cnt, a.jokers, need, top);
    var sh = 8 - 2 * meldCount - best;
    if (meldCount === 0) {
      var sh7 = 6 - pairsCount(a.cnt, a.jokers);
      if (sh7 < sh) sh = sh7;
    }
    return sh;
  }
  function pairsCount(cnt, jk) {
    var pairs = 0, odd = 0, t;
    for (t = 0; t < 34; t++) { pairs += cnt[t] >> 1; if (cnt[t] & 1) odd++; }
    var useJ = Math.min(odd, jk), left = jk - useJ;
    return pairs + useJ + (left >> 1);
  }
  function maxScore(cnt, jk0, need, top) {
    var best = 0;
    function endRec(m, t, p, jk) {
      if (best >= top) return;
      if (m + t > need) return;
      var s = 2 * m + t + p;
      if (s > best) best = s;
      if (jk >= 3 && m + t + 1 <= need) endRec(m + 1, t, p, jk - 3);
      if (jk >= 2) {
        if (p === 0) endRec(m, t, 1, jk - 2);
        if (m + t + 1 <= need) endRec(m, t + 1, p, jk - 2);
      }
    }
    function rec(i, jk, m, t, p) {
      if (best >= top) return;
      if (m + t > need) return;
      var cap = need - m - t;
      if (2 * m + t + p + 2 * cap + (p === 0 ? 1 : 0) <= best) return;
      while (i < 34 && cnt[i] === 0) i++;
      if (i === 34) { endRec(m, t, p, jk); return; }
      if (m + t === need) {
        var s = 2 * m + t + p;
        if (p === 0) {
          var has = jk >= 2, k;
          for (k = i; k < 34 && !has; k++) {
            if (cnt[k] >= 2) has = true;
            else if (cnt[k] >= 1 && jk >= 1) has = true;
          }
          if (has) s += 1;
        }
        if (s > best) best = s;
        return;
      }
      var c = cnt[i], r = i < 27 ? (i % 9) : 9;
      cnt[i]--; rec(i, jk, m, t, p); cnt[i]++;
      if (m + t + 1 <= need) {
        if (c >= 3) { cnt[i] -= 3; rec(i, jk, m + 1, t, p); cnt[i] += 3; }
        if (c >= 2 && jk >= 1) { cnt[i] -= 2; rec(i, jk - 1, m + 1, t, p); cnt[i] += 2; }
        if (jk >= 2) { cnt[i] -= 1; rec(i, jk - 2, m + 1, t, p); cnt[i] += 1; }
        if (r <= 6) {
          if (cnt[i + 1] > 0 && cnt[i + 2] > 0) {
            cnt[i]--; cnt[i + 1]--; cnt[i + 2]--; rec(i, jk, m + 1, t, p);
            cnt[i]++; cnt[i + 1]++; cnt[i + 2]++;
          }
          if (cnt[i + 1] > 0 && jk >= 1) { cnt[i]--; cnt[i + 1]--; rec(i, jk - 1, m + 1, t, p); cnt[i]++; cnt[i + 1]++; }
          if (cnt[i + 2] > 0 && jk >= 1) { cnt[i]--; cnt[i + 2]--; rec(i, jk - 1, m + 1, t, p); cnt[i]++; cnt[i + 2]++; }
          if (jk >= 2) { cnt[i]--; rec(i, jk - 2, m + 1, t, p); cnt[i]++; }
        }
      }
      if (p === 0) {
        if (c >= 2) { cnt[i] -= 2; rec(i, jk, m, t, 1); cnt[i] += 2; }
        if (jk >= 1) { cnt[i] -= 1; rec(i, jk - 1, m, t, 1); cnt[i] += 1; }
      }
      if (m + t + 1 <= need) {
        if (c >= 2) { cnt[i] -= 2; rec(i, jk, m, t + 1, p); cnt[i] += 2; }
        if (jk >= 1) { cnt[i] -= 1; rec(i, jk - 1, m, t + 1, p); cnt[i] += 1; }
        if (r <= 7 && cnt[i + 1] > 0) { cnt[i]--; cnt[i + 1]--; rec(i, jk, m, t + 1, p); cnt[i]++; cnt[i + 1]++; }
        if (r <= 6 && cnt[i + 2] > 0) { cnt[i]--; cnt[i + 2]--; rec(i, jk, m, t + 1, p); cnt[i]++; cnt[i + 2]++; }
      }
    }
    rec(0, jk0, 0, 0, 0);
    return best;
  }

  /* ---- 有效牌 / 听牌 ---- */
  function evalHand(hand, meldCount, visible) {
    var sh = shanten(hand, meldCount);
    var inHand = new Array(34).fill(0), cand = new Array(34).fill(false), i, t;
    for (i = 0; i < hand.length; i++) {
      t = hand[i];
      if (t === JOKER) continue;
      inHand[t]++;
      cand[t] = true;
      if (t < 27) {
        var base = (t / 9) | 0, rk = t % 9;
        if (rk >= 2) cand[t - 2] = true;
        if (rk >= 1) cand[t - 1] = true;
        if (rk <= 7) cand[t + 1] = true;
        if (rk <= 6) cand[t + 2] = true;
      }
    }
    cand[JOKER] = true;   /* 摸到财神本身也能成胡/提速，必须算进有效牌 */
    var total = 0, waits = [];
    for (t = 0; t < 34; t++) {
      if (!cand[t]) continue;
      var left = 4 - (visible ? (visible[t] || 0) : 0) - inHand[t];
      if (left <= 0) continue;
      if (shanten(hand.concat([t]), meldCount) < sh) { total += left; waits.push(t); }
    }
    return { shanten: sh, ukeire: total, waits: waits };
  }

  /* ---- 出牌价值（越大越该打：孤张、边张、字牌） ---- */
  function discardValue(t, hand) {
    var same = countOf(hand, t), i, d;
    if (t >= 27) return 6 - same * 12;
    var r = t % 9, base = (t / 9) | 0, nb = 0;
    for (i = 0; i < hand.length; i++) {
      d = hand[i];
      if (d >= 27 || ((d / 9) | 0) !== base) continue;
      var dr = d % 9;
      if (dr === r) continue;
      if (Math.abs(dr - r) === 1) nb += 6;
      else if (Math.abs(dr - r) === 2) nb += 3;
    }
    var v = -same * 14 - nb;
    if (r === 0 || r === 8) v += 5;
    else if (r === 1 || r === 7) v += 2;
    return v;
  }

  /* ---- AI 选打：向听最小 → 有效牌最多 → 孤张优先 ---- */
  function chooseDiscard(hand14, meldCount, visible) {
    var seen = {}, i, t, cands = [];
    for (i = 0; i < hand14.length; i++) {
      t = hand14[i];
      if (seen[t] || t === JOKER) continue;
      seen[t] = 1;
      var h = hand14.slice();
      h.splice(i, 1);
      cands.push({ tile: t, hand: h, sh: shanten(h, meldCount) });
    }
    if (!cands.length) return null;
    var minSh = 99;
    for (i = 0; i < cands.length; i++) if (cands[i].sh < minSh) minSh = cands[i].sh;
    /* 同向听的候选可能很多（尤其带财神）：先按「该打程度」排序，最多评估 6 个，保证单步耗时 */
    var pool = [];
    for (i = 0; i < cands.length; i++) {
      if (cands[i].sh === minSh) { cands[i].dv = discardValue(cands[i].tile, hand14); pool.push(cands[i]); }
    }
    var poolCap = countOf(hand14, JOKER) >= 2 ? 4 : 6;
    if (pool.length > poolCap) {
      pool.sort(function (a, b) { return b.dv - a.dv; });
      pool = pool.slice(0, poolCap);
    }
    var best = null;
    for (i = 0; i < pool.length; i++) {
      var c = pool[i];
      var ev = evalHand(c.hand, meldCount, visible);
      if (!best || ev.ukeire > best.uk || (ev.ukeire === best.uk && c.dv > best.dv)) {
        best = { tile: c.tile, sh: c.sh, uk: ev.ukeire, waits: ev.waits, dv: c.dv };
      }
    }
    return best;
  }

  function bestShantenAfterDiscard(hand14, meldCount) {
    var seen = {}, i, t, best = 99;
    for (i = 0; i < hand14.length; i++) {
      t = hand14[i];
      if (seen[t] || t === JOKER) continue;
      seen[t] = 1;
      var h = hand14.slice();
      h.splice(i, 1);
      var s = shanten(h, meldCount);
      if (s < best) best = s;
    }
    if (best === 99) best = shanten(hand14, meldCount);
    return best;
  }

  /* ---- 可副露判定：永远不含「胡」——点炮不能胡 ---- */
  function listClaims(hand, tile, isNextPlayer) {
    var r = { gang: false, peng: false, chi: [] };
    if (tile === JOKER) return r;       /* 财神不能被吃碰杠 */
    var n = countOf(hand, tile);
    if (n >= 3) r.gang = true;
    if (n >= 2) r.peng = true;
    if (isNextPlayer && tile < 27) {
      var suit = (tile / 9) | 0, rk = tile % 9;
      function has(x) {
        return x >= 0 && x < 27 && ((x / 9) | 0) === suit && countOf(hand, x) > 0;
      }
      if (rk >= 2 && has(tile - 2) && has(tile - 1)) r.chi.push([tile - 2, tile - 1]);
      if (rk >= 1 && rk <= 7 && has(tile - 1) && has(tile + 1)) r.chi.push([tile - 1, tile + 1]);
      if (rk <= 6 && has(tile + 1) && has(tile + 2)) r.chi.push([tile + 1, tile + 2]);
    }
    return r;
  }

  /* ---- 番数 ----
   * 有财（胡牌手牌里还有财神）→ 无财（手牌全是真牌，+1 番，只加一次）：
   *   平胡 0→1、七对 2→3、杠开 1→2、豪华七对 3→4（封顶 4）
   * 飞财就是把财神打掉，好让胡牌变成「无财」；每杠 / 四白板 / 爆头 各 +1 番（等价于原来的 ×2）。
   * 财飘按飘数直接定番：1 飘 2 番、2 飘 3 番、3 飘 4 番（飘出来的财神不作为万能牌）。
   */
  var PIAO_MAX = 3;
  function piaoFan(k) { return Math.min(4, (k | 0) + 1); }
  function waitSize(meldCount) { return 13 - meldCount * 3; }   /* 听牌时手牌数 */
  function winSize(meldCount) { return 14 - meldCount * 3; }    /* 自摸胡牌时手牌数 */

  /* ---- 能否飘：手里有财神 + 已听牌（13 张差一张）；连飘时按「手牌比听牌少几张」放宽 ---- */
  function canPiao(hand, meldCount, piao) {
    piao = piao | 0;
    if (piao >= PIAO_MAX) return false;
    if (countOf(hand, JOKER) === 0) return false;
    var wait = waitSize(meldCount);
    if (hand.length === wait) return shanten(hand, meldCount) === 0;   /* 首次飘：听牌即可 */
    var d = wait - hand.length;                                       /* 已飘掉张数 = 手牌短了几张 */
    if (d <= 0 || d > piao) return false;
    if (shanten(hand, meldCount) > d) return false;                   /* 仍处在「听牌节奏」上 */
    return shanten(removeCopies(hand, JOKER, 1), meldCount) <= d + 1; /* 再飘一张后还能靠摸牌补回来 */
  }

  function calcFan(winHand, melds, preDrawHand, opts) {
    opts = opts || {};
    var meldCount = melds.length, i, kongCount = 0;
    var a = analyze(winHand);
    for (i = 0; i < melds.length; i++) {
      if (melds[i].type === 'gang' || melds[i].type === 'angang' || melds[i].type === 'bugang') kongCount++;
    }
    var is7 = sevenPairsInfo(winHand, meldCount);
    var pattern = is7 ? 2 : 0, quads = is7 ? is7.quads : 0, label;
    if (is7) label = quads > 0 ? (quads > 1 ? '豪华七对 ×' + quads : '豪华七对') : '七对';
    else label = '平胡';
    var piao = opts.piao | 0;
    var noGod = a.jokers === 0;
    var baotou = !!preDrawHand && isBaoTou(preDrawHand, meldCount);
    var parts = [], fan, noGodBonus = 0;
    if (piao > 0) {
      /* 财飘：按飘数定番（2/3/4），不再叠其它番 */
      fan = piaoFan(piao);
      parts.push('财飘 ×' + piao);
    } else {
      fan = pattern + quads + kongCount + (a.jokers >= 4 ? 1 : 0) + (baotou ? 1 : 0) + (noGod ? 1 : 0);
      fan = Math.min(4, fan);
      noGodBonus = noGod ? 1 : 0;
      if (kongCount) parts.push(kongCount + ' 杠');
      if (quads) parts.push('豪华七对');
      if (a.jokers >= 4) parts.push('四白板');
      if (baotou) parts.push('爆头');
      if (noGod) parts.push('无财 +1');
    }
    return {
      fan: fan, base: pattern, label: label, kongs: kongCount, jokers: a.jokers,
      baotou: baotou, seven: !!is7, quads: quads,
      noGod: noGod, noGodBonus: noGodBonus, piao: piao, parts: parts
    };
  }

  /* ---- 自摸胡判定：飘过的玩家必须用真牌成胡（飘出去的财神不再万能） ---- */
  function piaoWinOk(hand, piao) { return !((piao | 0) > 0 && countOf(hand, JOKER) > 0); }
  function canSelfWin(hand, meldCount, piao) {
    return canWinHand(hand, meldCount) && piaoWinOk(hand, piao);
  }

  /* ---- 结算：1 番 = 底分翻倍；飘后未胡按 飘数×2 赔给胡牌者（流局不赔） ---- */
  function settle(winner, dealer, fan, piaoArr) {
    var f = Math.max(0, Math.min(4, fan | 0));
    var unit = Math.pow(2, f), base = 8 * unit;
    var deltas = [0, 0, 0, 0], comp = [0, 0, 0, 0], q, pay;
    if (winner === dealer) {
      for (q = 0; q < 4; q++) if (q !== winner) deltas[q] = -base;
      deltas[winner] = base * 3;
    } else {
      deltas[dealer] = -base;
      deltas[winner] += base;
      for (q = 0; q < 4; q++) {
        if (q !== winner && q !== dealer) { deltas[q] = -unit; deltas[winner] += unit; }
      }
    }
    if (piaoArr) {
      for (q = 0; q < 4; q++) {
        if (q === winner || !piaoArr[q]) continue;
        pay = (piaoArr[q] | 0) * 2;      /* 1 飘赔 2、2 飘赔 4、3 飘赔 6 */
        comp[q] -= pay; comp[winner] += pay;
        deltas[q] -= pay; deltas[winner] += pay;
      }
    }
    return { deltas: deltas, comp: comp, unit: unit, base: base, fan: f };
  }
  /* CORE-END */


  /* ============================================================
   *  界面与对局流程
   * ============================================================ */
  var NAMES = ['你', '下家', '对家', '上家'];
  var WINDS = ['东', '南', '西', '北'];
  var CSS_TEXT = [
    '.mj-wrap{position:absolute;inset:0;display:flex;flex-direction:column;gap:5px;padding:2px 6px 6px;}',
    '.mj-scores{flex:0 0 auto;display:flex;gap:4px;}',
    '.mj-sc{flex:1;min-width:0;background:#151b24;border:1px solid #243044;border-radius:10px;padding:2px 3px;text-align:center;}',
    '.mj-sc .t{display:flex;gap:3px;justify-content:center;align-items:baseline;line-height:1.1;}',
    '.mj-sc .t b{font-size:11px;color:#8b98a5;font-weight:600;white-space:nowrap;}',
    '.mj-sc .t i{font-size:9px;font-style:normal;color:#5b6a7d;white-space:nowrap;}',
    '.mj-sc em{display:block;font-style:normal;font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.25;color:#8b98a5;}',
    '.mj-sc em.pos{color:#22c55e;}.mj-sc em.neg{color:#f87171;}',
    '.mj-sc.on{border-color:#3b82f6;background:#17253a;box-shadow:0 0 10px #3b82f633;}',
    '.mj-sc.on .t b{color:#93c5fd;}',
    '.mj-river{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:1fr 1.55fr 1fr;grid-template-rows:1fr 1.2fr 1fr;gap:4px;}',
    '.mj-rc{background:#101720;border:1px solid #1c2737;border-radius:10px;padding:2px 3px;min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:2px;}',
    '.mj-rc .lbl{font-size:9px;color:#6b7a8c;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:0 0 auto;}',
    '.mj-rc .lbl b{color:#9db0c4;font-weight:700;}',
    '.mj-rc .mrow{display:flex;gap:3px;flex-wrap:wrap;flex:0 0 auto;}',
    '.mj-rc .mg{display:flex;gap:1px;padding:1px;border-radius:3px;background:#1b2534;}',
    '.mj-rc .drow{display:flex;gap:1px;flex-wrap:wrap;align-content:flex-start;overflow:hidden;flex:1 1 auto;min-height:0;}',
    '.mj-rc.blank{background:transparent;border-color:transparent;}',
    '.mj-rc.mid .walln{font-size:30px;font-weight:800;color:#38bdf8;line-height:1;font-variant-numeric:tabular-nums;}',
    '.mj-rc.mid .walll{font-size:9px;color:#64748b;margin-top:2px;}',
    '.mj-rc.mid .rnd{font-size:10px;color:#8b98a5;margin-top:6px;}',
    '.mj-tile{position:relative;border-radius:3px;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;flex:0 0 auto;overflow:hidden;',
    '  background:linear-gradient(168deg,#f8f4ea,#e5ddca);box-shadow:inset 0 -1px 0 #b9ae95,0 1px 1px #0006;}',
    '.mj-tile .mj-tm{font-weight:700;letter-spacing:-.5px;}',
    '.mj-tile .mj-ts{font-weight:600;opacity:.72;margin-top:1px;}',
    '.mj-tile.s0{color:#b91c1c;}.mj-tile.s1{color:#1d4ed8;}.mj-tile.s2{color:#15803d;}.mj-tile.s3{color:#6b21a8;}',
    '.mj-tile.joker{background:linear-gradient(160deg,#fde68a,#f59e0b);color:#7c2d12;box-shadow:inset 0 -1px 0 #b45309,0 0 8px #f59e0b55;}',
    '.mj-tile.s{width:18px;height:25px;}.mj-tile.s .mj-tm{font-size:12px;}.mj-tile.s .mj-ts{font-size:7px;}',
    '.mj-tile.m{width:26px;height:35px;border-radius:4px;}.mj-tile.m .mj-tm{font-size:14px;}.mj-tile.m .mj-ts{font-size:8px;}',
    '.mj-tile.h{width:var(--hw,44px);height:var(--hh,62px);border-radius:6px;transition:transform .09s ease,box-shadow .09s ease;}',
    '.mj-tile.h .mj-tm{font-size:calc(var(--hw,44px) * .44);}',
    '.mj-tile.h .mj-ts{font-size:calc(var(--hw,44px) * .25);}',
    '.mj-tile.h.sel{transform:translateY(-11px);box-shadow:0 0 0 2px #3b82f6,0 6px 14px #000a;}',
    '.mj-tile.h.drawn::after{content:"";position:absolute;top:3px;right:3px;width:5px;height:5px;border-radius:50%;background:#f59e0b;}',
    '.mj-tile.last{box-shadow:0 0 0 2px #f59e0b;z-index:2;}',
    '.mj-tile.back{background:linear-gradient(160deg,#1f3a5f,#16243a);box-shadow:inset 0 -1px 0 #0b1320;}',
    '.mj-hint{flex:0 0 auto;min-height:15px;line-height:15px;font-size:11px;color:#8b98a5;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '.mj-hint b{color:#22d3ee;}',
    '.mj-hand{flex:0 0 auto;display:flex;flex-direction:column;gap:3px;}',
    '.mj-mrow{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;min-height:0;}',
    '.mj-mrow:empty{display:none;}',
    '.mj-mg{display:flex;gap:1px;padding:2px;border-radius:5px;background:#1b2534;}',
    '.mj-hrow{display:grid;grid-template-columns:repeat(var(--pr,7),var(--hw,44px));gap:4px;justify-content:center;align-items:flex-end;padding-top:13px;min-height:20px;}',
    '.mj-act{flex:0 0 auto;display:flex;gap:7px;min-height:48px;padding-top:1px;}',
    '.mj-act .btn{flex:1 1 0;min-width:0;min-height:46px;padding:0 4px;font-size:16px;border-radius:12px;white-space:nowrap;}',
    '.mj-act .btn[disabled]{opacity:.3;}',
    '.mj-act .btn.hot{background:linear-gradient(160deg,#f59e0b,#ef4444);color:#fff;box-shadow:0 0 14px #f59e0b66;}',
    '.mj-act .btn.pick{background:linear-gradient(160deg,#3b82f6,#22d3ee);color:#04121f;font-size:13.5px;font-weight:700;}',
    '.mj-act.demand .btn:not([disabled]){box-shadow:0 0 0 1px #f59e0b inset;}',
    '.mj-tag{font-size:8.5px;line-height:1.15;padding:0 2px;border-radius:3px;background:#7c2d12;color:#fde68a;font-style:normal;font-weight:700;white-space:nowrap;align-self:center;}',
    '.mj-tag.fei{background:#1e3a8a;color:#bfdbfe;}',
    '.mj-tile.fei::after{content:"飞";position:absolute;top:0;right:0;background:#f59e0b;color:#7c2d12;font-size:6.5px;line-height:1;padding:0 1px;border-radius:0 2px 0 3px;font-weight:700;}'
  ].join('');

  function mountGame(root, api) {
    var destroyed = false, timers = [], styleEl = null;
    var G = null;
    var scores = [0, 0, 0, 0];
    var dealer = 0, roundNo = 0;
    var elWrap, elScores, elRiver, elHand, elHint, elAct;
    var cells = {};

    /* ---------- 定时器 ---------- */
    function later(fn, ms) {
      var id = setTimeout(function () { if (!destroyed) fn(); }, ms);
      timers.push(id);
      return id;
    }
    function clearTimers() {
      for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
      timers = [];
    }

    /* ---------- 通用 ---------- */
    function windOf(p) { return WINDS[(p - dealer + 4) % 4]; }
    function nameOf(p) { return NAMES[p]; }
    function aiDelay() { return 360 + ((Math.random() * 200) | 0); }
    function visibleTiles() {
      var v = new Array(34).fill(0), p, i, j, m;
      for (p = 0; p < 4; p++) {
        for (i = 0; i < G.discards[p].length; i++) v[G.discards[p][i]]++;
        for (i = 0; i < G.melds[p].length; i++) {
          m = G.melds[p][i];
          for (j = 0; j < m.tiles.length; j++) v[m.tiles[j]]++;
        }
      }
      return v;
    }
    function waitsName(list) {
      var out = [], i;
      for (i = 0; i < list.length && i < 6; i++) out.push(tileName(list[i]));
      if (list.length > 6) out.push('…');
      return out.join(' / ');
    }

    /* ---------- 牌面 ---------- */
    function tileEl(t, size, extra) {
      var d = document.createElement('div');
      var suit = t === JOKER ? 'joker' : (t < 27 ? 's' + ((t / 9) | 0) : 's3');
      d.className = 'mj-tile ' + size + ' ' + suit + (extra ? ' ' + extra : '');
      var m = document.createElement('span');
      m.className = 'mj-tm';
      m.textContent = tileMain(t);
      d.appendChild(m);
      var sub = tileSub(t);
      if (sub) {
        var s = document.createElement('span');
        s.className = 'mj-ts';
        s.textContent = sub;
        d.appendChild(s);
      }
      d.setAttribute('data-t', t);
      return d;
    }

    /* ---------- 建界面 ---------- */
    function buildUI() {
      styleEl = document.createElement('style');
      styleEl.textContent = CSS_TEXT;
      document.head.appendChild(styleEl);

      elWrap = document.createElement('div');
      elWrap.className = 'mj-wrap';

      elScores = document.createElement('div');
      elScores.className = 'mj-scores';
      elWrap.appendChild(elScores);

      elRiver = document.createElement('div');
      elRiver.className = 'mj-river';
      var keys = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];
      for (var i = 0; i < keys.length; i++) {
        var c = document.createElement('div');
        var blank = (keys[i] === 'tl' || keys[i] === 'tr' || keys[i] === 'bl' || keys[i] === 'br');
        c.className = 'mj-rc' + (keys[i] === 'mc' ? ' mid' : '') + (blank ? ' blank' : '');
        elRiver.appendChild(c);
        cells[keys[i]] = c;
      }
      elWrap.appendChild(elRiver);

      elHint = document.createElement('div');
      elHint.className = 'mj-hint';
      elWrap.appendChild(elHint);

      elHand = document.createElement('div');
      elHand.className = 'mj-hand';
      elWrap.appendChild(elHand);

      elAct = document.createElement('div');
      elAct.className = 'mj-act';
      elWrap.appendChild(elAct);

      root.appendChild(elWrap);

      elHand.addEventListener('click', onHandClick);
      elAct.addEventListener('click', onActClick);
      window.addEventListener('resize', onResize);
    }

    /* ---------- 交互 ---------- */
    function onHandClick(e) {
      if (!G || G.state !== 'myTurn') return;
      var tEl = e.target;
      while (tEl && tEl !== elHand && !(tEl.getAttribute && tEl.getAttribute('data-t'))) tEl = tEl.parentNode;
      if (!tEl || tEl === elHand) return;
      var row = tEl.parentNode;
      if (!row || row.className !== 'mj-hrow') return;
      var idx = Array.prototype.indexOf.call(row.children, tEl);
      if (idx < 0) return;
      var tile = G.hands[0][idx];
      if (tile === undefined) return;
      if (tile === JOKER) { api.toast('财神（白板）不能打出'); return; }
      if (G.selected === idx) { humanDiscard(idx); return; }
      G.selected = idx;
      api.vibrate(8);
      renderHand();
      renderActions();
    }

    function onActClick(e) {
      if (!G) return;
      var node = e.target;
      while (node && node !== elAct && !(node.getAttribute && node.getAttribute('data-act'))) node = node.parentNode;
      if (!node || node === elAct) return;
      var act = node.getAttribute('data-act');
      if (!act || node.disabled) return;
      if (act === 'discard') humanDiscard(G.selected);
      else if (act === 'hu') humanHu();
      else if (act === 'kong') humanKong();
      else if (act === 'fei') humanFeiCai();
      else if (act === 'piao') humanPiao();
      else if (act === 'piaoPass') finishPiaoAsk();
      else if (act.indexOf('claim:') === 0) humanClaim(act.slice(6));
      else if (act === 'pass') humanPass();
      else if (act.indexOf('chisel:') === 0) humanChiPick(+act.slice(7));
      else if (act === 'cancelChi') { G.state = 'claim'; G.chiOpts = null; render(); }
    }

    function onResize() { if (G) { renderHand(); } }

    /* ---------- 一局开始 ---------- */
    function startRound() {
      clearTimers();
      api.closeOverlays && api.closeOverlays();
      roundNo++;
      api.storage.set('round', roundNo);
      G = {
        wall: makeWall(),
        hands: [[], [], [], []],
        melds: [[], [], [], []],
        discards: [[], [], [], []],
        preDraw: [null, null, null, null],
        lastDrawn: [-1, -1, -1, -1],
        drawnIdx: -1,
        lastDiscard: null,
        kongCount: [0, 0, 0, 0],
        fei: [0, 0, 0, 0],
        piao: [0, 0, 0, 0],
        pendingDiscard: null,
        turn: dealer,
        state: 'wait',
        selected: -1,
        claim: null,
        chiOpts: null,
        claimed: false,
        hint: '',
        winner: -1
      };
      var p, i;
      for (p = 0; p < 4; p++) {
        for (i = 0; i < 13; i++) G.hands[p].push(G.wall.pop());
        sortHand(G.hands[p]);
      }
      G.turn = dealer;
      G.preDraw[dealer] = G.hands[dealer].slice();
      G.hands[dealer].push(G.wall.pop());
      sortHand(G.hands[dealer]);
      G.drawnIdx = -1;
      api.setScore('第 ' + roundNo + ' 局');
      render();
      if (dealer === 0) {
        G.state = 'myTurn';
        G.hint = computeHint();
        api.setStatus('你坐庄，先出牌（' + G.hands[0].length + ' 张）');
        render();
      } else {
        G.state = 'aiTurn';
        api.setStatus(nameOf(dealer) + ' 坐庄，先出牌…');
        render();
        later(function () { aiDiscardOnly(dealer); }, 620);
      }
    }

    /* ---------- 摸牌 ---------- */
    function drawTile(p, fromEnd) {
      if (destroyed || !G) return;
      if (!G.wall.length) { drawGame(); return; }
      G.preDraw[p] = G.hands[p].slice();
      var t = fromEnd ? G.wall.pop() : G.wall.shift();
      G.hands[p].push(t);
      sortHand(G.hands[p]);
      G.lastDrawn[p] = t;
      onDrawn(p, t);
    }

    function onDrawn(p, t) {
      G.turn = p;
      G.claimed = false;
      var need = winSize(G.melds[p].length);
      if (G.hands[p].length < need) {
        /* 飘后手牌比重不足：这一手只能摸牌，不能出牌（多摸一张才能胡） */
        if (p === 0) {
          G.state = 'piaoWait';
          G.selected = -1;
          G.drawnIdx = -1;
          G.hint = '飘手中：手牌 ' + G.hands[p].length + ' 张 · 还差 ' + (need - G.hands[p].length) + ' 张';
          api.setStatus('摸到 ' + tileName(t) + ' · 飘手中，还差 ' + (need - G.hands[p].length) + ' 张才够胡');
          render();
          later(function () { passShortTurn(p); }, 640);
        } else {
          G.state = 'aiTurn';
          api.setStatus(nameOf(p) + ' 摸牌…');
          render();
          later(function () { passShortTurn(p); }, aiDelay());
        }
        return;
      }
      if (p === 0) {
        G.state = 'myTurn';
        G.selected = -1;
        G.drawnIdx = G.hands[0].indexOf(t);
        G.hint = computeHint();
        if (myCanWin()) {
          api.setStatus('摸到 ' + tileName(t) + ' · 可以自摸胡！');
          api.vibrate(24);
        } else {
          api.setStatus('你摸到 ' + tileName(t) + '，请出牌');
        }
        render();
      } else {
        G.state = 'aiTurn';
        api.setStatus(nameOf(p) + ' 摸牌…');
        render();
        later(function () { aiAfterDraw(p); }, aiDelay());
      }
    }

    /* ---------- 出牌 ---------- */
    function humanDiscard(idx) {
      if (!G || G.state !== 'myTurn') return;
      if (idx == null || idx < 0 || idx >= G.hands[0].length) { api.toast('先点一张牌选中，再按「打出」'); return; }
      var t = G.hands[0][idx];
      if (t === JOKER) { api.toast('财神（白板）不能打出'); return; }
      G.hands[0].splice(idx, 1);
      G.selected = -1;
      G.drawnIdx = -1;
      doDiscard(0, t);
    }

    function doDiscard(p, t) {
      G.discards[p].push(t);
      G.lastDiscard = { p: p, t: t };
      G.lastDrawn[p] = -1;
      if (p === 0) { G.drawnIdx = -1; G.selected = -1; }
      G.state = 'resolve';
      G.claim = null;
      G.chiOpts = null;
      if (p === 0) { G.hint = computeHint(); }
      api.setStatus(nameOf(p) + ' 打出 ' + tileName(t) + (t === JOKER ? '（飞财）' : ''));
      render();
      /* 出牌后若已听牌且手里还有财神：先给「飘」的机会（可连飘），再结算吃碰杠 */
      if (p === 0) {
        if (tryPiaoOffer()) return;
      } else {
        aiMaybePiao(p);
      }
      later(function () { resolveClaims(p, t, null); }, 340);
    }

    /* ---------- 他家副露 ---------- */
    function resolveClaims(from, tile, skip) {
      if (destroyed || !G) return;
      var cands = [], d, q, cl;
      for (d = 1; d <= 3; d++) {
        q = (from + d) % 4;
        if (skip && skip[q]) continue;
        if (G.hands[q].length < winSize(G.melds[q].length)) continue;   /* 飘中（手牌不足）不能吃碰杠 */
        cl = listClaims(G.hands[q], tile, d === 1);
        if (!cl.gang && !cl.peng && !cl.chi.length) continue;
        if (q === 0) {
          cands.push({ p: 0, d: d, cl: cl, kind: cl.gang ? 'gang' : (cl.peng ? 'peng' : 'chi') });
        } else {
          var want = aiWant(q, tile, cl);
          if (want) cands.push({ p: q, d: d, cl: cl, kind: want });
        }
      }
      if (!cands.length) { nextTurn(from); return; }
      cands.sort(function (a, b) {
        var pa = a.kind === 'gang' ? 3 : (a.kind === 'peng' ? 2 : 1);
        var pb = b.kind === 'gang' ? 3 : (b.kind === 'peng' ? 2 : 1);
        if (pa !== pb) return pb - pa;
        return a.d - b.d;
      });
      var top = cands[0];
      if (top.p === 0) {
        G.state = 'claim';
        G.claim = { from: from, tile: tile, cl: top.cl, skip: skip };
        api.setStatus(nameOf(from) + ' 打出 ' + tileName(tile) + '：可吃/碰/杠');
        api.vibrate(12);
        render();
        return;
      }
      later(function () { executeClaim(top.p, tile, top.kind, top.cl, from); }, aiDelay());
    }

    function nextTurn(from) {
      if (destroyed || !G) return;
      G.turn = (from + 1) % 4;
      drawTile(G.turn, false);
    }

    function executeClaim(q, tile, kind, cl, from, chiPick) {
      if (destroyed || !G) return;
      var hand = G.hands[q], meld, i;
      var dArr = G.discards[from];
      for (i = dArr.length - 1; i >= 0; i--) {
        if (dArr[i] === tile) { dArr.splice(i, 1); break; }
      }
      G.lastDiscard = null;
      G.claim = null;
      G.chiOpts = null;
      G.selected = -1;
      if (kind === 'chi') {
        var pair = chiPick || cl.chi[0];
        var seq = [pair[0], pair[1], tile].sort(function (a, b) { return a - b; });
        for (i = 0; i < 2; i++) hand.splice(hand.indexOf(pair[i]), 1);
        meld = { type: 'chi', tiles: seq, from: from };
        G.melds[q].push(meld);
        api.toast(nameOf(q) + ' 吃 ' + tileName(tile));
      } else if (kind === 'peng') {
        for (i = 0; i < 2; i++) hand.splice(hand.indexOf(tile), 1);
        meld = { type: 'peng', tiles: [tile, tile, tile], from: from };
        G.melds[q].push(meld);
        api.toast(nameOf(q) + ' 碰 ' + tileName(tile));
      } else {
        for (i = 0; i < 3; i++) hand.splice(hand.indexOf(tile), 1);
        meld = { type: 'gang', tiles: [tile, tile, tile, tile], from: from };
        G.melds[q].push(meld);
        G.kongCount[q]++;
        api.toast(nameOf(q) + ' 杠 ' + tileName(tile));
      }
      G.turn = q;
      G.claimed = kind !== 'gang';
      if (kind === 'gang') {
        G.state = 'kongDraw';
        render();
        later(function () { drawTile(q, true); }, q === 0 ? 300 : 420);
      } else if (q === 0) {
        G.state = 'myTurn';
        G.hint = computeHint();
        api.setStatus(kind === 'peng' ? '碰了，请出牌' : '吃了，请出牌');
        render();
      } else {
        G.state = 'aiTurn';
        render();
        later(function () { aiDiscardOnly(q); }, aiDelay());
      }
    }

    /* ---------- 玩家操作 ---------- */
    /* 纯自摸：只有「自己摸上来」或起手 14 张才能胡；吃/碰出来的牌不算 */
    /* 飘过的玩家胡牌必须是真牌（飘出去的财神不再万能） */
    function myCanWin() {
      if (!G || G.claimed) return false;
      return canSelfWin(G.hands[0], G.melds[0].length, G.piao[0]);
    }
    function humanHu() {
      if (!G || G.state !== 'myTurn') return;
      if (G.claimed) { api.toast('吃/碰后不能胡，只能自摸'); return; }
      if (G.piao[0] > 0 && !piaoWinOk(G.hands[0], G.piao[0])) { api.toast('飘后要用真牌成胡：把手里财神也飘掉'); return; }
      if (!canWinHand(G.hands[0], G.melds[0].length)) { api.toast('现在还不能胡（只能自摸）'); return; }
      winRound(0);
    }
    function humanKong() {
      if (!G || G.state !== 'myTurn') return;
      var opts = kongOptions(0);
      if (!opts.length) return;
      doKong(0, opts[0]);
    }

    /* ---------- 飞财：出牌阶段把财神打出去 ---------- */
    function humanFeiCai() {
      if (!G || G.state !== 'myTurn') return;
      if (G.piao[0] > 0) { api.toast('已经飘了，不能再飞财（飘与飞财互斥）'); return; }
      var hand = G.hands[0], idx = hand.indexOf(JOKER);
      if (idx < 0) { api.toast('手里没有财神'); return; }
      hand.splice(idx, 1);
      G.fei[0]++;
      G.selected = -1;
      G.drawnIdx = -1;
      api.vibrate(16);
      api.toast(countOf(hand, JOKER) === 0 ? '飞财！胡牌按「无财」+1 番' : '飞财 ×' + G.fei[0]);
      doDiscard(0, JOKER);
    }

    /* ---------- 财飘：听牌且有财神时飘出手牌 -1，胡牌 2/3/4 番 ---------- */
    function tryPiaoOffer() {
      if (!G || G.fei[0] > 0) return false;                      /* 飘与飞财互斥 */
      if (!canPiao(G.hands[0], G.melds[0].length, G.piao[0])) return false;
      G.state = 'piaoAsk';
      G.pendingDiscard = { from: 0, tile: G.lastDiscard ? G.lastDiscard.t : JOKER };
      G.hint = '已听牌 · 可飘财神（已飘 ' + G.piao[0] + ' 张）';
      api.setStatus('听牌了：可以飘财神（1 飘 2 番 / 2 飘 3 番 / 3 飘 4 番）');
      render();
      return true;
    }
    function humanPiao() {
      if (!G || G.state !== 'piaoAsk') return;
      var hand = G.hands[0], idx = hand.indexOf(JOKER);
      if (idx < 0) { finishPiaoAsk(); return; }
      hand.splice(idx, 1);
      G.piao[0]++;
      G.selected = -1;
      G.drawnIdx = -1;
      api.vibrate(14);
      api.toast('你飘了 ' + G.piao[0] + ' 张财神');
      if (canPiao(hand, G.melds[0].length, G.piao[0])) {
        G.hint = '可继续飘（已飘 ' + G.piao[0] + ' 张）';
        api.setStatus('你飘了 ' + G.piao[0] + ' 张财神，手牌 ' + hand.length + ' 张 · 未胡要赔 ' + (G.piao[0] * 2) + ' 分');
        render();
        return;
      }
      finishPiaoAsk();
    }
    function finishPiaoAsk() {
      if (!G) return;
      var pd = G.pendingDiscard;
      G.pendingDiscard = null;
      G.claim = null;
      G.chiOpts = null;
      G.state = 'resolve';
      G.hint = computeHint();
      if (G.piao[0] > 0) {
        api.setStatus('已飘 ' + G.piao[0] + ' 张财神 · 手牌 ' + G.hands[0].length + ' 张 · 需多摸 ' + G.piao[0] + ' 张');
      }
      render();
      if (pd) later(function () { resolveClaims(pd.from, pd.tile, null); }, 260);
    }
    /* 飘后手牌不足：这一手只摸牌，不出牌 */
    function passShortTurn(p) {
      if (destroyed || !G) return;
      nextTurn(p);
    }
    /* AI 飘：听牌 + 有财神时按概率飘（可连飘） */
    function aiMaybePiao(p) {
      if (!G || G.fei[p] > 0) return;
      var m = G.melds[p].length;
      if (!canPiao(G.hands[p], m, G.piao[p])) return;
      if (Math.random() > 0.45) return;
      var did = 0, idx;
      while (G.piao[p] < PIAO_MAX) {
        if (!canPiao(G.hands[p], m, G.piao[p])) break;
        idx = G.hands[p].indexOf(JOKER);
        if (idx < 0) break;
        G.hands[p].splice(idx, 1);
        G.piao[p]++;
        did++;
        if (Math.random() > 0.45) break;      /* 是否继续连飘 */
      }
      if (did) {
        api.toast(nameOf(p) + ' 飘了 ' + G.piao[p] + ' 张财神');
        renderScores();
      }
    }
    function humanClaim(kind) {
      if (!G || G.state !== 'claim') return;
      var c = G.claim;
      if (kind === 'chi') {
        if (c.cl.chi.length > 1) {
          G.chiOpts = c.cl.chi;
          G.state = 'chiChoose';
          render();
          return;
        }
        executeClaim(0, c.tile, 'chi', c.cl, c.from, c.cl.chi[0]);
        return;
      }
      executeClaim(0, c.tile, kind, c.cl, c.from);
    }
    function humanChiPick(i) {
      if (!G || G.state !== 'chiChoose' || !G.claim) return;
      var c = G.claim;
      executeClaim(0, c.tile, 'chi', c.cl, c.from, G.chiOpts[i]);
    }
    function humanPass() {
      if (!G || G.state !== 'claim') return;
      var c = G.claim;
      var skip2 = {};
      for (var k in c.skip) skip2[k] = c.skip[k];
      skip2[0] = true;
      G.state = 'resolve';
      G.claim = null;
      render();
      later(function () { resolveClaims(c.from, c.tile, skip2); }, 140);
    }

    /* ---------- 杠 ---------- */
    function kongOptions(p) {
      var out = [], hand = G.hands[p], cnt = new Array(34).fill(0), i;
      for (i = 0; i < hand.length; i++) if (hand[i] !== JOKER) cnt[hand[i]]++;
      for (i = 0; i < 34; i++) if (cnt[i] === 4) out.push({ type: 'angang', t: i });
      for (i = 0; i < G.melds[p].length; i++) {
        var m = G.melds[p][i];
        if (m.type === 'peng' && countOf(hand, m.t) >= 1) out.push({ type: 'bugang', t: m.t, mi: i });
      }
      return out;
    }

    function doKong(p, opt) {
      var hand = G.hands[p], i;
      if (opt.type === 'angang') {
        for (i = 0; i < 4; i++) hand.splice(hand.indexOf(opt.t), 1);
        G.melds[p].push({ type: 'angang', t: opt.t, tiles: [opt.t, opt.t, opt.t, opt.t], from: p });
      } else {
        hand.splice(hand.indexOf(opt.t), 1);
        var m = G.melds[p][opt.mi];
        m.type = 'bugang';
        m.tiles = [opt.t, opt.t, opt.t, opt.t];
      }
      G.kongCount[p]++;
      G.lastDrawn[p] = -1;
      G.selected = -1;
      G.state = 'kongDraw';
      api.toast(nameOf(p) + ' 杠 ' + tileName(opt.t));
      api.vibrate(14);
      render();
      G.turn = p;
      later(function () { drawTile(p, true); }, p === 0 ? 280 : 400);
    }

    /* ---------- AI ---------- */
    function aiAfterDraw(p) {
      if (destroyed || !G) return;
      var hand = G.hands[p], m = G.melds[p].length;
      /* 手里的财神是多余的（去掉后仍是 13 张听牌）→ 有概率飞财换「无财 +1 番」 */
      if (aiWantsFei(p)) { aiFeiCai(p); return; }
      if (canSelfWin(hand, m, G.piao[p])) { winRound(p); return; }
      var kong = aiChooseKong(p);
      if (kong) { doKong(p, kong); return; }
      aiDiscardOnly(p);
    }

    /* AI 飞财：最后一张财神对听牌没帮助 → 打出去，之后用真牌胡（无财 +1 番） */
    function aiWantsFei(p) {
      if (!G || G.fei[p] > 0 || G.piao[p] > 0) return false;
      var hand = G.hands[p], m = G.melds[p].length;
      var h2 = removeCopies(hand, JOKER, 1);
      if (h2.length !== waitSize(m)) return false;
      if (countOf(h2, JOKER) > 0) return false;          /* 还留着财神就没必要飞 */
      if (shanten(h2, m) !== 0) return false;
      return Math.random() < 0.5;
    }
    function aiFeiCai(p) {
      if (!G) return false;
      var hand = G.hands[p], idx = hand.indexOf(JOKER);
      if (idx < 0) return false;
      hand.splice(idx, 1);
      G.fei[p]++;
      G.lastDrawn[p] = -1;
      G.turn = p;
      api.toast(nameOf(p) + ' 飞财');
      doDiscard(p, JOKER);
      return true;
    }

    function aiChooseKong(p) {
      var opts = kongOptions(p), hand = G.hands[p], n = G.melds[p].length;
      if (!opts.length) return null;
      var cur = bestShantenAfterDiscard(hand, n), i;
      for (i = 0; i < opts.length; i++) {
        var o = opts[i], s;
        if (o.type === 'angang') {
          s = shanten(removeCopies(hand, o.t, 4), n + 1);
        } else {
          s = shanten(removeCopies(hand, o.t, 1), n);
        }
        if (s <= cur) return o;
      }
      return null;
    }

    function aiDiscardOnly(p) {
      if (destroyed || !G) return;
      var pick = chooseDiscard(G.hands[p], G.melds[p].length, visibleTiles());
      if (!pick) return;
      var idx = G.hands[p].indexOf(pick.tile);
      if (idx < 0) return;
      G.hands[p].splice(idx, 1);
      doDiscard(p, pick.tile);
    }

    function aiWant(q, tile, cl) {
      var hand = G.hands[q], n = G.melds[q].length;
      var cur = shanten(hand, n);
      var opts = [];
      if (cl.gang) opts.push({ k: 'gang', v: shanten(removeCopies(hand, tile, 3), n + 1) });
      if (cl.peng) opts.push({ k: 'peng', v: bestShantenAfterDiscard(removeCopies(hand, tile, 2), n + 1) });
      if (cl.chi.length) {
        var bv = 99, i;
        for (i = 0; i < cl.chi.length; i++) {
          var h = removeCopies(removeCopies(hand, cl.chi[i][0], 1), cl.chi[i][1], 1);
          var v = bestShantenAfterDiscard(h, n + 1);
          if (v < bv) bv = v;
        }
        opts.push({ k: 'chi', v: bv });
      }
      var best = null;
      for (i = 0; i < opts.length; i++) {
        var o = opts[i];
        if (o.k === 'gang') { if (o.v > cur) continue; }
        else if (o.v >= cur) continue;
        if (!best || o.v < best.v || (o.v === best.v && rankOf(o.k) > rankOf(best.k))) best = o;
      }
      return best ? best.k : null;
      function rankOf(k) { return k === 'gang' ? 3 : (k === 'peng' ? 2 : 1); }
    }

    /* ---------- 结算 ---------- */
    function winRound(p) {
      if (destroyed || !G) return;
      clearTimers();
      var wasDealer = dealer;
      var info = calcFan(G.hands[p], G.melds[p], G.preDraw[p], { piao: G.piao[p] });
      var fan = info.fan;
      var st = settle(p, wasDealer, fan, G.piao);
      var deltas = st.deltas, q;
      for (q = 0; q < 4; q++) scores[q] += deltas[q];
      api.storage.set('scores', scores);
      if (p !== dealer) { dealer = (dealer + 1) % 4; api.storage.set('dealer', dealer); }
      G.state = 'over';
      G.winner = p;
      G.hint = '';
      render();
      var isMe = p === 0;
      var head = info.label;
      if (G.piao[p] > 0) head += ' · 财飘 ×' + G.piao[p];
      else if (G.fei[p] > 0) head += ' · 飞财' + (G.fei[p] > 1 ? ' ×' + G.fei[p] : '');
      if (info.noGod && G.piao[p] === 0) head += ' · 无财 +1';
      api.setStatus((isMe ? '你' : nameOf(p)) + ' 自摸胡牌！' + head + ' · ' + fan + ' 番');

      var tags = [];
      if (G.piao[p] > 0) tags.push('飘 ' + G.piao[p] + ' 张（番数按飘数）');
      if (info.kongs) tags.push(info.kongs + ' 杠 ×' + Math.pow(2, info.kongs));
      if (info.jokers >= 4) tags.push('四白板 ×2');
      if (info.baotou) tags.push('爆头 ×2');
      var htm = [];
      htm.push('<span style="color:#60a5fa;font-weight:700;font-size:15px">自摸 · ' + head + ' · ' + fan + ' 番</span>');
      if (tags.length) htm.push('<span style="font-size:12px;color:#f59e0b">' + tags.join(' · ') + '</span>');
      for (q = 0; q < 4; q++) {
        var dcol = deltas[q] > 0 ? '#22c55e' : (deltas[q] < 0 ? '#f87171' : '#c9d4e0');
        var line = nameOf(q) + (q === wasDealer ? ' <span style="color:#f59e0b">庄</span>' : '');
        if (q !== p && G.piao[q] > 0 && st.comp[q] < 0) {
          line += ' <span style="color:#fbbf24;font-size:11.5px">飘 ×' + G.piao[q] + ' 赔 ' + (-st.comp[q]) + '</span>';
        }
        line += ' <b style="color:' + dcol + '">' + (deltas[q] > 0 ? '+' : '') + deltas[q] + '</b>' +
          ' <span style="color:#5b6a7d">累计 ' + (scores[q] > 0 ? '+' : '') + scores[q] + '</span>';
        htm.push('<span style="display:block;font-size:12.5px;line-height:1.8;color:#c9d4e0">' + line + '</span>');
      }
      var title = isMe ? '🀄 你自摸' : '🀄 ' + nameOf(p) + ' 自摸';
      api.showResult(title, htm.join(''), [
        { label: '再来一局', primary: true, onClick: function () { startRound(); } },
        { label: '返回', onClick: function () { api.back(); } }
      ]);
    }

    function drawGame() {
      if (!G) return;
      clearTimers();
      var anyPiao = false, q;
      for (q = 0; q < 4; q++) if (G.piao[q] > 0) anyPiao = true;
      G.state = 'over';
      G.hint = '';
      render();
      api.setStatus('荒牌流局' + (anyPiao ? '（飘财未胡，不赔）' : ''));
      var txt = '牌墙摸完，本局无人自摸<br><span style="font-size:12.5px">庄家连庄，再来一局</span>';
      if (anyPiao) txt += '<br><span style="font-size:12px;color:#fbbf24">飘财未胡 · 流局不赔</span>';
      api.showResult('流局', txt, [
        { label: '再来一局', primary: true, onClick: function () { startRound(); } },
        { label: '返回', onClick: function () { api.back(); } }
      ]);
    }

    /* ---------- 提示 ---------- */
    function hintTags() {
      var s = '';
      if (!G) return s;
      if (G.piao[0] > 0) s += ' · 飘 ×' + G.piao[0];
      if (G.fei[0] > 0) s += ' · 已飞财' + (G.fei[0] > 1 ? '×' + G.fei[0] : '');
      return s;
    }
    function computeHint() {
      if (!G) return '';
      var hand = G.hands[0], n = G.melds[0].length, vis = visibleTiles();
      var need = winSize(n);
      if (hand.length < waitSize(n)) return '飘手中：手牌 ' + hand.length + ' 张 · 还差 ' + (waitSize(n) - hand.length + 1) + ' 张' + hintTags();
      if (hand.length === need) {
        if (myCanWin()) return '可以自摸胡了 · 点「胡」' + hintTags();
        var pick = chooseDiscard(hand, n, vis);
        if (!pick) return hintTags();
        if (pick.sh === 0) return '打 <b>' + tileName(pick.tile) + '</b> 听 <b>' + waitsName(pick.waits) + '</b>（剩 ' + pick.uk + ' 张）' + hintTags();
        return '打 <b>' + tileName(pick.tile) + '</b> → 向听 ' + pick.sh + hintTags();
      }
      var ev = evalHand(hand, n, vis);
      if (ev.shanten === 0) return '已听牌：' + waitsName(ev.waits) + '（剩 ' + ev.ukeire + ' 张）' + hintTags();
      if (ev.shanten > 0) return '向听 ' + ev.shanten + hintTags();
      return hintTags();
    }

    /* ---------- 渲染 ---------- */
    function render() {
      if (!G) return;
      elWrap.setAttribute('data-state', G.state);
      elWrap.setAttribute('data-turn', String(G.turn));
      renderScores();
      renderRiver();
      renderHand();
      renderActions();
      if (G.state === 'claim' && G.claim) {
        var cl2 = G.claim.cl;
        elHint.innerHTML = '<b>' + nameOf(G.claim.from) + ' 打出 ' + tileName(G.claim.tile) + '</b> · 可以' +
          (cl2.gang ? '杠 / ' : '') + (cl2.peng ? '碰 / ' : '') + (cl2.chi.length ? '吃 / ' : '') + '不要';
      } else if (G.state === 'chiChoose') {
        elHint.innerHTML = '<b>选一种吃法</b>';
      } else if (G.state === 'piaoAsk') {
        elHint.innerHTML = '<b>' + (G.piao[0] > 0 ? '已飘 ' + G.piao[0] + ' 张 · 可继续飘' : '已听牌 · 可飘财神') +
          '</b>（飘后手牌 -1、多摸 1 张）';
      } else {
        elHint.innerHTML = G.hint || '';
      }
      elAct.classList.toggle('demand', G.state === 'claim' || G.state === 'chiChoose' || G.state === 'piaoAsk');
    }

    function renderScores() {
      elScores.innerHTML = '';
      for (var p = 0; p < 4; p++) {
        var d = document.createElement('div');
        d.className = 'mj-sc' + (G.turn === p && G.state !== 'over' ? ' on' : '');
        var t = document.createElement('div');
        t.className = 't';
        var b = document.createElement('b');
        b.textContent = NAMES[p];
        var i2 = document.createElement('i');
        i2.textContent = windOf(p) + (p === dealer ? '庄' : '');
        t.appendChild(b);
        t.appendChild(i2);
        if (G.piao[p] > 0) {
          var tp = document.createElement('span');
          tp.className = 'mj-tag';
          tp.textContent = '飘' + G.piao[p];
          t.appendChild(tp);
        }
        if (G.fei[p] > 0) {
          var tf = document.createElement('span');
          tf.className = 'mj-tag fei';
          tf.textContent = '飞';
          t.appendChild(tf);
        }
        var em = document.createElement('em');
        em.textContent = (scores[p] > 0 ? '+' : '') + scores[p];
        if (scores[p] > 0) em.className = 'pos';
        else if (scores[p] < 0) em.className = 'neg';
        d.appendChild(t);
        d.appendChild(em);
        elScores.appendChild(d);
      }
    }

    function fillRiver(cell, p) {
      cell.innerHTML = '';
      var lbl = document.createElement('div');
      lbl.className = 'lbl';
      var lblTags = '';
      if (G.piao[p] > 0) lblTags += ' · 飘×' + G.piao[p];
      if (G.fei[p] > 0) lblTags += ' · 飞财';
      lbl.innerHTML = '<b>' + NAMES[p] + '</b> ' + windOf(p) + (p === dealer ? '·庄' : '') + ' · ' + G.hands[p].length + '张' + lblTags;
      cell.appendChild(lbl);
      if (G.melds[p].length) {
        var mr = document.createElement('div');
        mr.className = 'mrow';
        for (var i = 0; i < G.melds[p].length; i++) {
          var m = G.melds[p][i], g = document.createElement('div');
          g.className = 'mg';
          for (var k = 0; k < m.tiles.length; k++) {
            var back = (m.type === 'angang' && (k === 0 || k === 3));
            g.appendChild(tileEl(m.tiles[k], 's', back ? 'back' : ''));
          }
          mr.appendChild(g);
        }
        cell.appendChild(mr);
      }
      var dr = document.createElement('div');
      dr.className = 'drow';
      for (var j = 0; j < G.discards[p].length; j++) {
        var last = G.lastDiscard && G.lastDiscard.p === p && j === G.discards[p].length - 1;
        var dt = G.discards[p][j];
        /* 弃牌堆里的财神只可能是「飞财」打出来的 */
        dr.appendChild(tileEl(dt, 's', (last ? 'last' : '') + (dt === JOKER ? ' fei' : '')));
      }
      cell.appendChild(dr);
    }

    function renderRiver() {
      fillRiver(cells.tc, 2);
      fillRiver(cells.ml, 3);
      fillRiver(cells.mr, 1);
      fillRiver(cells.bc, 0);
      cells.tl.innerHTML = '';
      cells.tr.innerHTML = '';
      cells.bl.innerHTML = '';
      cells.br.innerHTML = '';
      var mc = cells.mc;
      mc.innerHTML = '';
      var n = document.createElement('div');
      n.className = 'walln';
      n.textContent = G.wall.length;
      var l = document.createElement('div');
      l.className = 'walll';
      l.textContent = '剩余牌';
      var r = document.createElement('div');
      r.className = 'rnd';
      r.textContent = '第 ' + roundNo + ' 局' + (G.state === 'over' ? ' · 已结束' : '') +
        (G.piao[0] > 0 ? ' · 你飘×' + G.piao[0] : '') + (G.fei[0] > 0 ? ' · 已飞财' : '');
      mc.appendChild(n);
      mc.appendChild(l);
      mc.appendChild(r);
    }

    function renderHand() {
      elHand.innerHTML = '';
      var i, k;
      var mrow = document.createElement('div');
      mrow.className = 'mj-mrow';
      for (i = 0; i < G.melds[0].length; i++) {
        var m = G.melds[0][i], g = document.createElement('div');
        g.className = 'mj-mg';
        for (k = 0; k < m.tiles.length; k++) {
          g.appendChild(tileEl(m.tiles[k], 'm', m.type === 'angang' && (k === 0 || k === 3) ? 'back' : ''));
        }
        mrow.appendChild(g);
      }
      elHand.appendChild(mrow);

      var hand = G.hands[0];
      var row = document.createElement('div');
      row.className = 'mj-hrow';
      var W = elHand.clientWidth || root.clientWidth || 370;
      var perRow = hand.length > 9 ? Math.ceil(hand.length / 2) : Math.max(1, hand.length);
      if (perRow < 1) perRow = 1;
      var hw = Math.floor((W - 10 - (perRow - 1) * 4) / perRow);
      hw = Math.max(26, Math.min(54, hw));
      row.style.setProperty('--pr', perRow);
      row.style.setProperty('--hw', hw + 'px');
      row.style.setProperty('--hh', Math.round(hw * 1.42) + 'px');
      for (i = 0; i < hand.length; i++) {
        var extra = '';
        if (i === G.selected) extra = 'sel';
        if (G.drawnIdx === i && G.turn === 0 && G.state === 'myTurn') extra += ' drawn';
        row.appendChild(tileEl(hand[i], 'h', extra));
      }
      elHand.appendChild(row);
    }

    function renderActions() {
      elAct.innerHTML = '';
      if (!G) return;
      var st = G.state;
      function mk(label, cls, act, disabled, hot) {
        var b = document.createElement('button');
        b.className = 'btn ' + (disabled ? 'ghost' : (cls || '')) + (hot ? ' hot' : '');
        b.textContent = label;
        b.setAttribute('data-act', act);
        b.disabled = !!disabled;
        elAct.appendChild(b);
        return b;
      }
      if (st === 'myTurn') {
        var canHu = myCanWin();
        var kongs = kongOptions(0);
        var hasJoker = countOf(G.hands[0], JOKER) > 0;
        mk('杠', 'ghost', 'kong', kongs.length === 0, false);
        mk('胡', 'primary', 'hu', !canHu, canHu);
        mk('打出', 'primary', 'discard', G.selected < 0);
        if (hasJoker && G.piao[0] === 0) mk('飞财', 'hot', 'fei', false, false);
      } else if (st === 'piaoAsk') {
        mk('飘', 'hot', 'piao', false, true);
        mk('不飘', 'ghost', 'piaoPass', false);
      } else if (st === 'piaoWait') {
        mk('杠', 'ghost', 'kong', true);
        mk('胡', 'ghost', 'hu', true);
        mk('打出', 'ghost', 'discard', true);
      } else if (st === 'claim') {
        var cl = G.claim.cl;
        mk('吃', 'ghost', 'claim:chi', cl.chi.length === 0, cl.chi.length > 0);
        mk('碰', 'ghost', 'claim:peng', !cl.peng, cl.peng);
        mk('杠', 'ghost', 'claim:gang', !cl.gang, cl.gang);
        mk('不要', 'ghost', 'pass', false);
      } else if (st === 'chiChoose') {
        for (var i = 0; i < G.chiOpts.length; i++) {
          var o = G.chiOpts[i];
          mk('吃 ' + tileName(o[0]) + tileName(o[1]), 'pick', 'chisel:' + i);
        }
        mk('取消', 'ghost', 'cancelChi', false);
      } else {
        mk('杠', 'ghost', 'kong', true);
        mk('胡', 'ghost', 'hu', true);
        mk('打出', 'ghost', 'discard', true);
      }
    }

    /* ---------- 启动 ---------- */
    buildUI();
    var sv;
    sv = api.storage.get('scores', [0, 0, 0, 0]);
    if (!(sv instanceof Array) || sv.length !== 4) sv = [0, 0, 0, 0];
    scores = [sv[0] | 0, sv[1] | 0, sv[2] | 0, sv[3] | 0];
    dealer = api.storage.get('dealer', 0) | 0;
    if (dealer < 0 || dealer > 3) dealer = 0;
    roundNo = api.storage.get('round', 0) | 0;
    if (roundNo < 0) roundNo = 0;
    startRound();
    later(function () { if (G) renderHand(); }, 60);

    return {
      destroy: function () {
        destroyed = true;
        clearTimers();
        window.removeEventListener('resize', onResize);
        if (elHand) elHand.removeEventListener('click', onHandClick);
        if (elAct) elAct.removeEventListener('click', onActClick);
        if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
        if (elWrap && elWrap.parentNode) elWrap.parentNode.removeChild(elWrap);
        try { api.closeOverlays(); } catch (e) {}
      }
    };
  }

  registerGame({
    id: 'mahjong',
    name: '杭州麻将',
    icon: '🀄',
    desc: '白板财神 · 飞财财飘 · 四人单机',
    order: 8,
    mount: mountGame
  });
})();
