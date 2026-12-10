/* 后台：未登录鉴权拦截 + 表格分页
   学号：24001010430  姓名：孟思颐佳  日期：2026-12-10
   —— 前端拦截只是体验层，真正的权限校验在 server/app.py 的 require_admin（无 token 返回 401 / 非管理员 403）*/
(function () {
  var API = 'http://127.0.0.1:5000';
  var PER_PAGE = 4;

  /* ---------- 1. 鉴权门 ---------- */
  function gate(title, text, tip) {
    var box = document.createElement('div');
    box.className = 'meng-gate';
    box.innerHTML =
      '<div class="meng-gate-box">' +
      '<div class="gi">' +
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>' +
      '</div>' +
      '<h2>' + title + '</h2>' +
      '<p>' + text + '</p>' +
      (tip ? '<p class="sub">' + tip + '</p>' : '') +
      '<div class="acts"><a class="meng-btn solid" href="login.html?next=admin.html">去登录</a>' +
      '<a class="meng-btn" href="index.html">返回首页</a></div>' +
      '</div>';
    document.body.appendChild(box);
    document.body.style.overflow = 'hidden';
  }

  var auth = null;
  try { auth = window.__mengAuth ? window.__mengAuth.read() : null; } catch (e) { auth = null; }

  if (!auth) {
    gate('请先登录', '后台管理仅对管理员开放，未检测到登录状态。', '正在为你跳转到登录页…');
    setTimeout(function () { location.replace('login.html?next=admin.html'); }, 1500);
    return;
  }
  if (auth.role && auth.role !== 'admin') {
    gate('没有管理权限', '当前账号「' + auth.name + '」不是管理员，无法进入后台。',
         '请使用管理员账号 admin / 123456 登录。');
    return;
  }

  /* 有 token 时向后端确认一次，401 说明会话已失效 */
  if (auth.token && auth.token !== 'local') {
    fetch(API + '/api/me', { headers: { Authorization: 'Bearer ' + auth.token } })
      .then(function (r) {
        if (r.status === 401) {
          try { window.__mengAuth.clear(); } catch (e) { }
          gate('登录已过期', '后端会话已失效，请重新登录。', '正在为你跳转到登录页…');
          setTimeout(function () { location.replace('login.html?next=admin.html'); }, 1500);
        }
      })
      .catch(function () { /* 后端没起：前端演示模式，放行 */ });
  }

  /* 右上角显示当前管理员 */
  try {
    var ua = document.querySelector('.meng-admin-user');
    if (ua) ua.textContent = '管理员：' + auth.name;
  } catch (e) { }

  /* ---------- 2. 表格分页 ---------- */
  var state = {};

  function cellsOf(table) {
    return Array.prototype.filter.call(table.children, function (n) {
      return n.classList && n.classList.contains('td');
    });
  }

  function colsOf(table) {
    var th = Array.prototype.filter.call(table.children, function (n) {
      return n.classList && n.classList.contains('th');
    });
    return Math.max(1, th.length);
  }

  function pagerOf(table, key) {
    var p = table.parentNode.querySelector('.meng-pager[data-for="' + key + '"]');
    if (!p) {
      p = document.createElement('div');
      p.className = 'meng-pager';
      p.setAttribute('data-for', key);
      table.parentNode.insertBefore(p, table.nextSibling);
    }
    return p;
  }

  function renderPager(table, key, page, total) {
    var p = pagerOf(table, key);
    if (total <= 1) { p.innerHTML = '<span class="pg-info">共 ' + cellsOf(table).length / colsOf(table) + ' 条</span>'; return; }
    var html = '<span class="pg-info">共 ' + (cellsOf(table).length / colsOf(table)) + ' 条 · 第 ' + page + '/' + total + ' 页</span>';
    html += '<button class="pg-btn" data-pg="prev"' + (page <= 1 ? ' disabled' : '') + '>上一页</button>';
    for (var i = 1; i <= total; i++) {
      if (total > 7 && i > 2 && i < total - 1 && Math.abs(i - page) > 1) {
        if (i === 3) html += '<span class="pg-gap">…</span>';
        continue;
      }
      html += '<button class="pg-btn' + (i === page ? ' cur' : '') + '" data-pg="' + i + '">' + i + '</button>';
    }
    html += '<button class="pg-btn" data-pg="next"' + (page >= total ? ' disabled' : '') + '>下一页</button>';
    p.innerHTML = html;
  }

  function paginate(table, key) {
    if (table.hasAttribute('data-remote')) return;  // 后端分页的表由 admin-dash.js 负责
    var cells = cellsOf(table), cols = colsOf(table);
    var rows = Math.ceil(cells.length / cols);
    var total = Math.max(1, Math.ceil(rows / PER_PAGE));
    var page = Math.min(state[key] || 1, total);
    state[key] = page;
    var start = (page - 1) * PER_PAGE * cols, end = page * PER_PAGE * cols;
    cells.forEach(function (el, i) { el.style.display = (i >= start && i < end) ? '' : 'none'; });
    renderPager(table, key, page, total);
  }

  function allTables() {
    return Array.prototype.map.call(document.querySelectorAll('.meng-table'), function (t) {
      var card = t.closest('[data-panel-card]');
      return { table: t, key: card ? card.getAttribute('data-panel-card') : 'x' };
    });
  }

  function repaintAll() {
    allTables().forEach(function (o) { paginate(o.table, o.key); });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('.meng-pager .pg-btn');
    if (!b || b.disabled) return;
    var box = b.closest('.meng-pager'), key = box.getAttribute('data-for');
    var o = allTables().filter(function (x) { return x.key === key; })[0];
    if (!o) return;
    var rows = Math.ceil(cellsOf(o.table).length / colsOf(o.table));
    var total = Math.max(1, Math.ceil(rows / PER_PAGE));
    var v = b.getAttribute('data-pg');
    if (v === 'prev') state[key] = Math.max(1, (state[key] || 1) - 1);
    else if (v === 'next') state[key] = Math.min(total, (state[key] || 1) + 1);
    else state[key] = parseInt(v, 10);
    paginate(o.table, key);
  });

  /* 数据被 localStorage 恢复或行被删除后，重新分页 */
  var _restore = window.__mengRestore;
  window.__mengRestore = function (kind) {
    if (_restore) _restore.apply(this, arguments);
    setTimeout(repaintAll, 0);
  };
  document.addEventListener('click', function (e) {
    if (e.target.closest('.meng-table button[data-act]')) setTimeout(repaintAll, 30);
  });
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-ptab]')) setTimeout(repaintAll, 0);
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', repaintAll);
  else repaintAll();

  /* 供其它脚本调用：后台数据刷新后重新分页 */
  window.__mengRepaginate = repaintAll;
  window.__mengApi = { base: API, token: auth.token };
})();