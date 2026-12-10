/* 后台数据看板 + 四个管理面板接入真实接口
   学号：24001010430  姓名：孟思颐佳  日期：2026-12-10
   —— 数据源：Flask + SQLite（server/app.py）；接口异常时保持原有静态示例，页面不报错 */
(function () {
  var API = (window.__mengApi && window.__mengApi.base) || 'http://127.0.0.1:5000';
  var TOKEN = (window.__mengApi && window.__mengApi.token) || 'local';
  var SIZE = 8;
  var state = { content: 1, user: 1, comment: 1, cat: 1 };
  var kw = { cat: '' };
  var cache = {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(id) { return document.getElementById(id); }
  function setText(id, v) { var e = $(id); if (e) e.textContent = v; }
  function num(n) { return (n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function get(path, auth) {
    var h = {};
    if (auth) h['Authorization'] = 'Bearer ' + TOKEN;
    return fetch(API + path, { headers: h }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) { return j.data; });
  }

  function send(method, path, payload) {
    return fetch(API + path, {
      method: method,
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + TOKEN },
      body: payload ? JSON.stringify(payload) : undefined
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); });
  }

  /* ---------------- KPI ---------------- */
  function loadKpi() {
    get('/api/stats/overview').then(function (d) {
      setText('kpiMods', num(d.mods));
      setText('kpiPending', num(d.pendingComments + d.pendingPosts));
      setText('kpiUsers', num(d.users));
      setText('kpiCats', num(d.cats));
      setText('dashSrc', '数据源：本地 SQLite · 更新于 ' + d.updatedAt);
    }).catch(function () {
      setText('dashSrc', '后端未启动，以下为页面内置示例数据');
    });
  }

  /* ---------------- 图 1：分类分布（横向条） ---------------- */
  function drawCats(list) {
    var box = $('dashCats'); if (!box) return;
    var max = Math.max.apply(null, list.map(function (x) { return x.value; }).concat([1]));
    box.innerHTML = list.map(function (x) {
      var w = Math.max(4, Math.round(x.value / max * 100));
      return '<div class="dash-bar"><span class="lb">' + esc(x.name) + '</span>' +
        '<span class="track"><span class="fill" style="width:' + w + '%"></span></span>' +
        '<span class="vl">' + x.value + '</span></div>';
    }).join('');
  }

  /* ---------------- 图 2：版本覆盖（竖向柱） ---------------- */
  function drawVers(list) {
    var box = $('dashVers'); if (!box) return;
    var max = Math.max.apply(null, list.map(function (x) { return x.value; }).concat([1]));
    box.innerHTML = '<div class="dash-col">' + list.map(function (x) {
      var h = Math.max(6, Math.round(x.value / max * 130));
      return '<div class="item"><span class="v">' + x.value + '</span>' +
        '<span class="bar" style="height:' + h + 'px"></span>' +
        '<span class="k">' + esc(x.name) + '</span></div>';
    }).join('') + '</div>';
  }

  /* ---------------- 图 3：评论趋势（SVG 折线 + 面积） ---------------- */
  function drawTrend(list) {
    var box = $('dashTrend'); if (!box) return;
    var W = 560, H = 180, PL = 34, PR = 12, PT = 24, PB = 26;
    var raw = Math.max.apply(null, list.map(function (x) { return x.value; }).concat([4]));
    var max = Math.ceil(raw * 1.15);
    var iw = W - PL - PR, ih = H - PT - PB;
    function X(i) { return PL + (list.length === 1 ? iw / 2 : iw * i / (list.length - 1)); }
    function Y(v) { return PT + ih - (v / max) * ih; }

    var grid = '', i;
    for (i = 0; i <= 4; i++) {
      var gy = PT + ih * i / 4;
      var gv = Math.round(max * (4 - i) / 4);
      grid += '<line x1="' + PL + '" y1="' + gy + '" x2="' + (W - PR) + '" y2="' + gy + '" stroke="#eef1f4" stroke-width="1"/>' +
        '<text x="' + (PL - 6) + '" y="' + (gy + 3) + '" text-anchor="end" font-size="10" fill="#b0b5bd">' + gv + '</text>';
    }
    var pts = list.map(function (x, k) { return [X(k), Y(x.value)]; });
    var line = pts.map(function (p, k) { return (k ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var area = line + ' L' + X(list.length - 1).toFixed(1) + ' ' + (PT + ih) + ' L' + X(0).toFixed(1) + ' ' + (PT + ih) + ' Z';
    var dots = pts.map(function (p, k) {
      return '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.4" fill="#fff" stroke="#5f9f2e" stroke-width="2">' +
        '<title>' + list[k].month + '：' + list[k].value + ' 条</title></circle>' +
        '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] - 9).toFixed(1) + '" text-anchor="middle" font-size="10" fill="#5a6570">' + list[k].value + '</text>';
    }).join('');

    box.className = 'dash-chart dash-trend';
    box.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' +
      '<defs><linearGradient id="tgrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#8fc96a" stop-opacity=".38"/><stop offset="100%" stop-color="#8fc96a" stop-opacity="0"/>' +
      '</linearGradient></defs>' + grid +
      '<path d="' + area + '" fill="url(#tgrad)"/>' +
      '<path d="' + line + '" fill="none" stroke="#5f9f2e" stroke-width="2" stroke-linejoin="round"/>' +
      dots + '</svg>' +
      '<div class="dash-legend">' + list.map(function (x) { return '<span>' + x.month.slice(5) + '月</span>'; }).join('') + '</div>';
  }

  function loadCharts() {
    get('/api/stats/cats').then(drawCats).catch(function () { });
    get('/api/stats/vers').then(drawVers).catch(function () { });
    get('/api/stats/trend').then(drawTrend).catch(function () { });
  }

  /* ---------------- 四个面板接后端 ---------------- */
  var MAP = {
    content: { url: '/api/posts', cols: 5, actId: 'id' },
    user: { url: '/api/users', cols: 5, actId: 'id' },
    comment: { url: '/api/comments', cols: 5, actId: 'id' },
    cat: { url: '/api/cats', cols: 5, actId: 'name' }
  };

  function statusTag(st) {
    if (st === 'ok') return '<span class="meng-status ok">已通过</span>';
    if (st === 'pending') return '<span class="meng-status wait">待审核</span>';
    if (st === 'reject') return '<span class="meng-status no">已驳回</span>';
    return '<span class="meng-status">' + esc(st) + '</span>';
  }

  function rowHtml(kind, r) {
    var id = r[MAP[kind].actId];
    var op = '';
    if (kind === 'content') {
      op = (r.status === 'pending'
        ? '<button class="pass" data-act="api-pass" data-kind="content" data-id="' + id + '">通过</button>' +
          '<button data-act="api-reject" data-kind="content" data-id="' + id + '">驳回</button>'
        : statusTag(r.status)) +
        '<button data-act="api-del" data-kind="content" data-id="' + id + '">删除</button>';
      return '<div class="td">' + esc(r.title) + '</div><div class="td">' + esc(r.type) + '</div>' +
        '<div class="td">' + esc(r.author) + '</div><div class="td">' + esc((r.created_at || '').slice(0, 10)) + '</div>' +
        '<div class="td"><div class="meng-op">' + op + '</div></div>';
    }
    if (kind === 'user') {
      return '<div class="td">' + esc(r.username) + '</div>' +
        '<div class="td">' + (r.role === 'admin' ? '管理员' : '普通用户') + '</div>' +
        '<div class="td">' + esc((r.created_at || '').slice(0, 10)) + '</div>' +
        '<div class="td"><span class="meng-status ok">正常</span></div>' +
        '<div class="td"><div class="meng-op">' +
        (r.role === 'admin' ? '' : '<button data-act="api-del" data-kind="user" data-id="' + id + '">删除</button>') +
        '</div></div>';
    }
    if (kind === 'comment') {
      return '<div class="td">' + esc(String(r.text).slice(0, 26)) + '</div>' +
        '<div class="td">' + esc(r.author) + '</div>' +
        '<div class="td">' + (r.mod_id ? '模组 #' + r.mod_id : '站内') + '</div>' +
        '<div class="td">' + esc((r.created_at || '').slice(0, 10)) + '</div>' +
        '<div class="td"><div class="meng-op">' +
        (r.status === 'pending' ? '<button class="pass" data-act="api-pass" data-kind="comment" data-id="' + id + '">通过</button>' : statusTag(r.status)) +
        '<button data-act="api-del" data-kind="comment" data-id="' + id + '">删除</button>' +
        '</div></div>';
    }
    return '<div class="td">' + esc(r.name) + '</div><div class="td">' + (r.count || 0) + '</div>' +
      '<div class="td">' + (r.sort || 0) + '</div>' +
      '<div class="td"><span class="meng-status ok">启用</span></div>' +
      '<div class="td"><div class="meng-op">' +
      '<button data-act="api-edit" data-kind="cat" data-id="' + esc(r.name) + '">编辑</button>' +
      '<button data-act="api-del" data-kind="cat" data-id="' + esc(r.name) + '">删除</button></div></div>';
  }

  function pagerHtml(kind, page, pages, total) {
    if (pages <= 1) return '<span class="pg-info">共 ' + total + ' 条</span>';
    var h = '<span class="pg-info">共 ' + total + ' 条 · 第 ' + page + '/' + pages + ' 页</span>';
    h += '<button class="pg-btn" data-rpg="' + kind + '" data-rnav="prev"' + (page <= 1 ? ' disabled' : '') + '>上一页</button>';
    var start = Math.max(1, page - 2), end = Math.min(pages, start + 4);
    for (var i = start; i <= end; i++) {
      h += '<button class="pg-btn' + (i === page ? ' cur' : '') + '" data-rpg="' + kind + '" data-p="' + i + '">' + i + '</button>';
    }
    h += '<button class="pg-btn" data-rpg="' + kind + '" data-rnav="next"' + (page >= pages ? ' disabled' : '') + '>下一页</button>';
    return h;
  }

  function renderTable(kind, d) {
    var card = document.querySelector('[data-panel-card="' + kind + '"]');
    if (!card) return;
    var table = card.querySelector('.meng-table');
    if (!table) return;
    var items = d.items || [], total = d.total || items.length, pages = d.pages || Math.max(1, Math.ceil(total / SIZE));

    /* 保留 th 行，整体替换 td */
    var ths = Array.prototype.filter.call(table.children, function (n) { return n.classList.contains('th'); });
    table.innerHTML = '';
    ths.forEach(function (t) { table.appendChild(t); });
    items.forEach(function (r) {
      var wrap = document.createElement('div');
      wrap.innerHTML = rowHtml(kind, r);
      while (wrap.firstChild) table.appendChild(wrap.firstChild);
    });
    table.setAttribute('data-remote', '1');

    var pager = card.querySelector('.meng-pager.remote');
    if (!pager) {
      pager = document.createElement('div');
      pager.className = 'meng-pager remote';
      pager.setAttribute('data-for', kind);
      table.parentNode.appendChild(pager);
    }
    pager.innerHTML = pagerHtml(kind, state[kind], pages, total);
    if (window.__mengRepaginate) window.__mengRepaginate();
  }

  function loadTable(kind, page) {
    var m = MAP[kind];
    if (!m) return;
    state[kind] = page || 1;
    var url = m.url + '?page=' + state[kind] + '&size=' + SIZE;
    if (kind === 'cat' && kw.cat) url += '&key=' + encodeURIComponent(kw.cat);
    var p = get(url, kind === 'user');
    p.then(function (d) { cache[kind] = d; renderTable(kind, d); }).catch(function () { /* 后端未启动：保留静态表 */ });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-rpg]');
    if (b && !b.disabled) {
      var kind = b.getAttribute('data-rpg'), nav = b.getAttribute('data-rnav');
      var target = nav === 'prev' ? state[kind] - 1 : nav === 'next' ? state[kind] + 1 : parseInt(b.getAttribute('data-p'), 10);
      loadTable(kind, target);
      return;
    }
    var a = e.target.closest('[data-act^="api-"]');
    if (!a) return;
    var act = a.getAttribute('data-act').slice(4), kind = a.getAttribute('data-kind'), id = a.getAttribute('data-id');
    a.disabled = true;
    var req;
    if (kind === 'cat' && act === 'edit') {
      var cur = ((cache.cat && cache.cat.items) || []).filter(function (x) { return x.name === id; })[0] || {};
      var nn = prompt('分类名称', id);
      if (nn === null) { a.disabled = false; return; }
      var ns = prompt('排序（数字越小越靠前）', cur.sort != null ? cur.sort : 99);
      if (ns === null) { a.disabled = false; return; }
      req = send('PUT', '/api/cats/' + encodeURIComponent(id), {
        name: (nn || '').trim() || id,
        sort: parseInt(ns, 10) || 0
      });
    }
    else if (kind === 'cat') req = send('DELETE', '/api/cats/' + encodeURIComponent(id));
    else if (act === 'pass') req = send('PUT', '/api/' + (kind === 'content' ? 'posts' : 'comments') + '/' + id, { status: 'ok' });
    else if (act === 'reject') req = send('PUT', '/api/posts/' + id, { status: 'reject' });
    else req = send('DELETE', '/api/' + (kind === 'content' ? 'posts' : kind === 'user' ? 'users' : 'comments') + '/' + id);

    req.then(function (res) {
      if (!res.ok) { a.disabled = false; alert((res.j && res.j.message) || '操作失败'); return; }
      loadTable(kind, state[kind]);
      if (kind === 'comment' || kind === 'content') loadKpi();
    }).catch(function () {
      a.disabled = false;
      alert('后端未启动，无法执行该操作。请先运行 python server/app.py');
    });
  });

  /* 分类工具栏：关键词搜索 + 新增 */
  document.addEventListener('input', function (e) {
    var s = e.target.closest('[data-search="cat"]');
    if (!s) return;
    kw.cat = s.value.trim();
    clearTimeout(kw._t);
    kw._t = setTimeout(function () { loadTable('cat', 1); }, 300);
  });

  document.addEventListener('click', function (e) {
    var add = e.target.closest('[data-add="cat"]');
    if (!add) return;
    var nn = prompt('新增分类名称');
    if (nn === null) return;
    nn = nn.trim();
    if (!nn) return;
    var ns = prompt('排序（数字越小越靠前）', 99);
    send('POST', '/api/cats', { name: nn, sort: parseInt(ns, 10) || 0 }).then(function (res) {
      if (!res.ok) { alert((res.j && res.j.message) || '新增失败'); return; }
      loadTable('cat', 1);
    }).catch(function () { alert('后端未启动，无法新增分类。'); });
  });

  /* 切到面板时按需加载 */
  document.addEventListener('click', function (e) {
    var p = e.target.closest('[data-ptab]');
    if (!p) return;
    var k = p.getAttribute('data-panel');
    setTimeout(function () {
      if (MAP[k] && !cache[k]) loadTable(k, 1);
      if (k === 'dash') { loadCharts(); loadKpi(); }
    }, 30);
  });

  function boot() {
    if (!document.querySelector('[data-panel-card]')) return;
    loadKpi();
    loadCharts();
    loadTable('content', 1);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();