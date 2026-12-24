/* 单机游戏集合 · 核心壳
 * 职责：游戏注册、首页、进入/退出、游戏 API、最高分存储、返回键处理。
 * 约定：所有游戏文件用 registerGame() 注册，不使用 ES module。
 */
(function () {
  'use strict';

  var GAMES = [];
  var active = null;      // { def, instance, api }

  /* ---------------- 存储 ---------------- */
  var STORE_PREFIX = 'gh:';
  function storeKey(id, key) { return STORE_PREFIX + id + ':' + key; }
  var storage = {
    get: function (id, key, def) {
      try {
        var v = localStorage.getItem(storeKey(id, key));
        return v === null ? def : JSON.parse(v);
      } catch (e) { return def; }
    },
    set: function (id, key, val) {
      try { localStorage.setItem(storeKey(id, key), JSON.stringify(val)); } catch (e) {}
    }
  };

  /* ---------------- 工具 ---------------- */
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function $(sel) { return document.querySelector(sel); }

  var toastTimer = null;
  function toast(msg, ms) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 1600);
  }

  function vibrate(ms) {
    try {
      // 无用户手势时（如自动化测试）调用 vibrate 会报 console error，先判断
      if (navigator.userActivation && !navigator.userActivation.isActive) return;
      if (navigator.vibrate) navigator.vibrate(ms || 12);
    } catch (e) {}
  }

  /* ---------------- 游戏 API ---------------- */
  function makeApi(def) {
    return {
      id: def.id,
      setScore: function (n) {
        var s = document.getElementById('score');
        if (s) s.textContent = (n === null || n === undefined || n === '') ? '' : String(n);
      },
      setStatus: function (text) {
        var s = document.getElementById('status');
        if (s) s.textContent = text || '';
      },
      toast: toast,
      vibrate: vibrate,
      back: backToHub,
      storage: {
        get: function (k, d) { return storage.get(def.id, k, d); },
        set: function (k, v) { storage.set(def.id, k, v); }
      },
      /** 记录最高分并返回是否刷新纪录 */
      submitScore: function (score) {
        var best = storage.get(def.id, 'best', 0);
        if (typeof score === 'number' && score > best) {
          storage.set(def.id, 'best', score);
          return true;
        }
        return false;
      },
      bestScore: function () { return storage.get(def.id, 'best', 0); },
      /** 弹出结算层 */
      showResult: function (title, text, buttons) {
        var stage = document.getElementById('stage-inner');
        if (!stage) return;
        var ov = el('div', 'overlay');
        var dlg = el('div', 'dialog');
        dlg.appendChild(el('h2', null, title || '结算'));
        if (text) dlg.appendChild(el('p', null, text));
        var row = el('div', 'row');
        (buttons || []).forEach(function (b) {
          var btn = el('button', 'btn ' + (b.primary ? 'primary' : 'ghost'), b.label);
          btn.addEventListener('click', function () {
            ov.remove();
            if (b.onClick) b.onClick();
          });
          row.appendChild(btn);
        });
        dlg.appendChild(row);
        ov.appendChild(dlg);
        stage.appendChild(ov);
        return ov;
      },
      /** 清除所有 overlay */
      closeOverlays: function () {
        var stage = document.getElementById('stage-inner');
        if (!stage) return;
        Array.prototype.forEach.call(stage.querySelectorAll('.overlay'), function (o) { o.remove(); });
      }
    };
  }

  /* ---------------- 首页 ---------------- */
  function renderHub() {
    active = null;
    var app = document.getElementById('app');
    app.innerHTML = '';

    var hub = el('div', 'hub');
    var head = el('div', 'hub-head');
    head.appendChild(el('h1', null, '单机游戏'));
    head.appendChild(el('p', null, '全部离线 · 无需网络 · ' + GAMES.length + ' 款 · 支持双人同机'));
    hub.appendChild(head);

    var grid = el('div', 'grid');
    GAMES.forEach(function (def) {
      var card = el('div', 'gcard');
      var best = storage.get(def.id, 'best', 0);
      if (best) card.appendChild(el('div', 'gbest', '最高 ' + best));
      card.appendChild(el('div', 'gicon', def.icon || '🎮'));
      card.appendChild(el('div', 'gname', def.name));
      card.appendChild(el('div', 'gdesc', def.desc || ''));
      card.addEventListener('click', function () { openGame(def.id); });
      grid.appendChild(card);
    });
    hub.appendChild(grid);
    app.appendChild(hub);
  }

  /* ---------------- 进入游戏 ---------------- */
  function openGame(id) {
    var def = null;
    for (var i = 0; i < GAMES.length; i++) if (GAMES[i].id === id) { def = GAMES[i]; break; }
    if (!def) { toast('找不到游戏：' + id); return; }

    var app = document.getElementById('app');
    app.innerHTML = '';

    var bar = el('div', 'topbar');
    var back = el('button', 'btn-back', '‹');
    back.setAttribute('aria-label', '返回');
    back.addEventListener('click', backToHub);
    bar.appendChild(back);
    bar.appendChild(el('div', 'title', def.name));
    var score = el('div', 'score', '');
    score.id = 'score';
    bar.appendChild(score);
    app.appendChild(bar);

    var status = el('div', 'status', '');
    status.id = 'status';
    app.appendChild(status);

    var stage = el('div', 'stage');
    var inner = el('div', 'stage-inner');
    inner.id = 'stage-inner';
    stage.appendChild(inner);
    app.appendChild(stage);

    var api = makeApi(def);
    var instance = null;
    try {
      instance = def.mount(inner, api) || {};
    } catch (e) {
      inner.appendChild(el('div', 'center', '<p style="color:#ef4444;padding:24px">游戏加载失败：' + (e && e.message) + '</p>'));
      console.error(e);
    }
    active = { def: def, instance: instance, api: api };
    window.__activeGameId = id;
  }

  /* ---------------- 返回首页 ---------------- */
  function backToHub() {
    if (active) {
      try {
        if (active.instance && typeof active.instance.destroy === 'function') active.instance.destroy();
      } catch (e) { console.error(e); }
      active = null;
    }
    window.__activeGameId = null;
    renderHub();
    // 首页可滚动到顶部
    var hub = document.querySelector('.hub');
    if (hub) hub.scrollTop = 0;
  }

  /* ---------------- 注册 ---------------- */
  function registerGame(def) {
    if (!def || !def.id) { console.error('registerGame 需要 id'); return; }
    if (typeof def.mount !== 'function') { console.error('registerGame 需要 mount()'); return; }
    for (var i = 0; i < GAMES.length; i++) {
      if (GAMES[i].id === def.id) { GAMES[i] = def; return; }
    }
    GAMES.push(def);
  }

  /* ---------------- 返回键 ---------------- */
  window.__back = function () {
    if (active) { backToHub(); return true; }
    return false;   // 交给原生：退出应用
  };

  /* ---------------- 启动 ---------------- */
  function boot() {
    // 游戏按 index.html 中的 script 顺序注册
    GAMES.sort(function (a, b) { return (a.order || 99) - (b.order || 99); });
    renderHub();
    // 支持 #game=gomoku 直接进入（调试用）
    var m = /[#&]game=([\w-]+)/.exec(location.hash || '');
    if (m) openGame(m[1]);
  }

  window.registerGame = registerGame;
  window.GameHub = {
    open: openGame,
    back: backToHub,
    games: function () { return GAMES.map(function (g) { return { id: g.id, name: g.name }; }); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
