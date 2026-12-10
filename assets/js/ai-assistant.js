/*!
 * 百科小助手 —— 站内检索式问答（纯前端，无外部请求）
 * 数据：assets/js/ai-index.js（由 _dev/scripts/build_ai_index.py 生成）
 * 能力：分类/版本筛选 · 模组检索问答 · 页面导航 · 兜底搜索
 * 学号：24001010430  姓名：孟思颐佳  日期：2026-12-10
 */
(function () {
  'use strict';
  var D = window.MC_AI;
  var hist = [];   // 多轮对话历史，交给 /api/chat 拼接上下文
  if (!D || !D.mods || window.__mcAiReady) return;
  window.__mcAiReady = 1;

  var MODS = D.mods, PAGES = D.pages || [], CATS = D.catAlias || {}, DH = D.detail || {};
  var TOTAL = MODS.length;

  /* ---------------- 文本工具 ---------------- */
  function norm(s) {
    s = String(s || '');
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c === 0x3000) out += ' ';
      else if (c > 0xff00 && c < 0xff5f) out += String.fromCharCode(c - 0xfee0);
      else out += s.charAt(i);
    }
    return out.toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cut(s, n) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n) + '…' : s;
  }

  /* ---------------- 查询解析 ---------------- */
  var STOP = ['有没有', '有什么', '在哪里', '在哪', '哪个', '哪些', '什么', '怎么样', '怎么', '怎样',
    '如何', '可以', '能不能', '推荐', '介绍', '一下', '看看', '帮我', '我想', '给我', '请问', '找找',
    '模组', 'mod', '游戏', '版本', '支持', '里面', '关于', '相关', '有没', '有', '的', '了', '吗', '呢',
    '吧', '啊', '我', '想', '找', '要', '能', '请', '帮', '给', '和', '与', '个', '类', '里', '是', '在'];

  var NAVSTOP = ['在哪', '哪里', '哪儿', '怎么进', '进入', '入口', '页面', '链接', '打开', '去', '看', '查'];

  function parse(raw) {
    var q = norm(raw);
    // 版本
    var ver = '', vm = q.match(/(\d{1,2})\.(\d{1,2})(?:\.(\d{1,2}))?/);
    if (vm) ver = [vm[1], vm[2], vm[3]].filter(Boolean).join('.');
    // 分类
    var cats = [];
    Object.keys(CATS).forEach(function (c) {
      var hit = CATS[c].some(function (a) { var t = norm(a); return t && q.indexOf(t) >= 0; });
      if (hit && cats.indexOf(c) < 0) cats.push(c);
    });
    // 关键词（去掉停用词、版本号、分类别名）
    var kw = q;
    if (ver) kw = kw.replace(vm[0], ' ');
    // 多字停用词参与切割；单字停用词只过滤独立 token，避免把「功能」切成「功」
    var MULTI = STOP.filter(function (s) { return s.length > 1; }).concat(NAVSTOP)
      .sort(function (a, b) { return b.length - a.length; });
    var SINGLE = STOP.filter(function (s) { return s.length === 1; });
    MULTI.forEach(function (s) { kw = kw.split(s).join(' '); });
    Object.keys(CATS).forEach(function (c) {
      CATS[c].forEach(function (a) { kw = kw.split(norm(a)).join(' '); });
      kw = kw.split(norm(c)).join(' ');
    });
    kw = kw.replace(/[，。！？、,.!?;；:：""''()（）\[\]【】<>《》\-_/\\|*#@$%^&+=~`]/g, ' ')
           .replace(/\s+/g, ' ')
           .trim()
           .split(' ')
           .filter(function (t) { return t && SINGLE.indexOf(t) < 0; })
           .map(function (t) {
             // 剥掉粘在词首/词尾的单字停用词，例如「的加氟」→「加氟」
             var guard = 0;
             while (t.length > 1 && SINGLE.indexOf(t.charAt(0)) >= 0 && guard++ < 3) t = t.slice(1);
             guard = 0;
             while (t.length > 1 && SINGLE.indexOf(t.charAt(t.length - 1)) >= 0 && guard++ < 3) t = t.slice(0, -1);
             return t;
           })
           .filter(Boolean)
           .join(' ')
           .trim();
    // 2-gram
    var grams = [];
    var segs = kw ? kw.split(' ') : [];
    segs.forEach(function (seg) {
      if (!seg) return;
      if (/^[a-z0-9]+$/.test(seg)) { if (seg.length >= 2) grams.push(seg); return; }
      if (seg.length <= 2) { grams.push(seg); return; }
      for (var i = 0; i < seg.length - 1; i++) grams.push(seg.substr(i, 2));
    });
    grams = grams.filter(function (g, i) { return g && grams.indexOf(g) === i; });
    return { q: q, raw: raw, ver: ver, verRaw: vm ? vm[0] : '', cats: cats, kw: kw, grams: grams };
  }

  function verHit(modVers, ver) {
    if (!ver) return true;
    var short = ver.split('.').slice(0, 2).join('.');
    return (modVers || []).some(function (v) {
      return v === ver || v.indexOf(short + '.') === 0 || v === short;
    });
  }

  function score(m, p) {
    var n = norm(m.n), e = norm(m.e), i = norm(m.i), s = 0;
    if (p.kw.length >= 2) {
      if (n === p.kw) s += 22;
      else if (n.indexOf(p.kw) >= 0) s += 13;
      if (e.indexOf(p.kw) >= 0) s += 11;
      if (i.indexOf(p.kw) >= 0) s += 8;
    }
    p.grams.forEach(function (g) {
      if (g.length < 2) return;
      if (/^[a-z0-9]+$/.test(g) && g.length < 3) return;
      if (n.indexOf(g) >= 0) s += 6;
      if (e.indexOf(g) >= 0) s += 3;
      if (i.indexOf(g) >= 0) s += 2;
    });
    return s;
  }

  function pool() {
    var list = MODS.slice();
    if (DH && DH.name) {
      var has = MODS.some(function (m) { return norm(m.n) === norm(DH.name); });
      if (!has) {
        list.unshift({
          id: DH.id, n: DH.name, e: DH.ename,
          i: (DH.tags || []).join('、') + '。' + (DH.intro || ''),
          c: ['科技'], v: ['1.20.1', '1.21.1'], deep: 1
        });
      }
    }
    return list;
  }
  var POOL = pool();

  /* ---------------- 回答 ---------------- */
  function relLink(ver) {
    return 'modlist.html?mcver=' + encodeURIComponent(ver);
  }

  /* 名称命中分：区分「模组名里就有」和「只是简介里提到」 */
  function nameHit(m, p) {
    var n = norm(m.n), e = norm(m.e), s = 0;
    if (p.kw.length >= 2 && n.indexOf(p.kw) >= 0) s += 13;
    p.grams.forEach(function (g) {
      if (g.length < 2) return;
      if (/^[a-z0-9]+$/.test(g) && g.length < 3) return;
      if (n.indexOf(g) >= 0) s += 6;
      if (e.indexOf(g) >= 0) s += 2;
    });
    return s;
  }

  function rank(p) {
    return POOL.map(function (m) {
      return { m: m, s: score(m, p), nm: nameHit(m, p) };
    }).filter(function (x) { return x.s >= 6; })
      .sort(function (a, b) { return (b.nm - a.nm) || (b.s - a.s); });
  }

  function condText(p) {
    var parts = [];
    p.cats.forEach(function (c) { parts.push('「' + c + '」'); });
    if (p.ver) parts.push('「' + p.ver + '」');
    if (p.kw) parts.push('关键词「' + p.kw + '」');
    return parts.join(' + ') || '全部条件';
  }

  function modItems(list) {
    return list.map(function (x) {
      return {
        t: x.m.n + (x.m.e ? ' (' + x.m.e + ')' : ''),
        u: 'detail.html',
        d: cut(x.m.i, 52) || '暂无简介',
        meta: (x.m.c || []).join(' / ') + (x.m.v && x.m.v.length ? ' · 支持 ' + x.m.v.join(' ') : '')
      };
    });
  }

  function findNav(q) {
    var best = null;
    PAGES.some(function (pg) {
      var hitKey = '';
      pg.k.forEach(function (k) {
        var nk = norm(k);
        if (nk && q.indexOf(nk) >= 0 && nk.length > hitKey.length) hitKey = nk;
      });
      if (hitKey) { best = { pg: pg, key: hitKey }; return true; }
    });
    return best;
  }

  function navReply(n) {
    return {
      text: '「' + n.pg.t + '」在这里：' + n.pg.d + '。',
      items: [{ t: '前往 ' + n.pg.t, u: n.pg.u, d: n.pg.d }],
      chips: ['还有什么功能', '回到首页']
    };
  }

  function reply(raw) {
    var p = parse(raw);
    var q = p.q;

    /* 1. 自我介绍 / 帮助 */
    if (/^(你好|您好|hi|hello|嗨|在吗)/.test(q) || q === '怎么用' || q === '帮助' ||
      /(你是谁|你是什么|能做什么|会做什么|有什么功能|使用说明|你的功能)/.test(q)) {
      return {
        text: '我是百科小助手，只用站内已收录的资料回答，不会凭空编模组。现在能帮你做三件事：\n① 按分类和版本筛选模组，例如「1.20 有什么科技模组」\n② 查某个模组的简介、评分和原站条目，例如「机械动力怎么样」\n③ 找到站内功能页面，例如「合成表在哪」\n答不上来的，我会直接给你搜索入口。',
        chips: ['1.20 有什么科技模组', '机械动力怎么样', '合成表在哪']
      };
    }

    /* 2. 机械动力深答 */
    if (DH.name && q.indexOf(norm(DH.name)) >= 0 && !/[:：]/.test(raw)) {
      var extra = [];
      if (DH.score) extra.push('评分 ' + DH.score);
      if (DH.votes) extra.push('好评率 ' + DH.votes + '%');
      if (DH.packs) extra.push('被 ' + DH.packs + ' 个整合包引用');
      if (DH.devN) extra.push('开发者 ' + DH.devN + ' 人');
      var t = '「' + DH.name + '」(' + (DH.ename || '') + ') 是站内收录最完整的条目' +
        (extra.length ? '：' + extra.join('、') + '。' : '。');
      if (DH.tags && DH.tags.length) t += '\n常见标签：' + DH.tags.join('、') + '。';
      if (DH.rating && DH.rating.length) {
        t += '\n玩家评价：' + DH.rating.slice(0, 3).map(function (r) {
          return r.l + ' ' + r.p + '%';
        }).join('、') + '。';
      }
      if (DH.recipeN) t += '\n收录合成表 ' + DH.recipeN + ' 条' + (DH.recipes && DH.recipes.length ? '，例如' + DH.recipes.slice(0, 3).join('、') + '。' : '。');
      return {
        text: t,
        items: [
          { t: '查看完整详情页', u: 'detail.html', d: '简介、物品、合成表、开发者与评价' },
          { t: '原站条目 ↗', u: 'https://www.mcmod.cn/class/' + DH.id + '.html', d: 'mcmod.cn/class/' + DH.id + '.html' }
        ],
        chips: ['机械动力的合成表', '有 1.20 的科技模组吗']
      };
    }

    /* 3. 明确的页面导航（关键词 ≥3 字，避免「信息」这类别名误判） */
    var navStrong = findNav(q);
    if (navStrong && navStrong.key.length >= 3) return navReply(navStrong);

    /* 4. 分类 / 版本筛选 */
    if (p.cats.length || p.ver) {
      var hits = POOL.filter(function (m) {
        var okCat = !p.cats.length || p.cats.some(function (c) { return (m.c || []).indexOf(c) >= 0; });
        var okVer = verHit(m.v, p.ver);
        var okKw = !p.kw || score(m, p) > 0;
        return okCat && okVer && okKw;
      });
      hits.sort(function (a, b) { return score(b, p) - score(a, p); });
      var cond = condText(p);
      if (!hits.length) {
        return {
          text: '按 ' + cond + ' 在站内 ' + TOTAL + ' 个模组里没筛到结果。换个版本或者换个分类试试？',
          items: [{ t: '打开模组列表自己筛', u: 'modlist.html', d: '支持分类、版本、排序组合筛选' }],
          chips: ['换成科技类', '看看 1.20.1 的']
        };
      }
      var pick = hits.slice(0, 5);
      var url = 'modlist.html?' + [
        p.cats.length ? 'cat=' + encodeURIComponent(p.cats[0]) : '',
        p.ver ? 'mcver=' + encodeURIComponent(p.ver) : '',
        p.kw ? 'key=' + encodeURIComponent(p.kw) : ''
      ].filter(Boolean).join('&');
      return {
        text: '按 ' + cond + ' 筛了一遍，站内共 ' + hits.length + ' 个，先看这 ' + pick.length + ' 个：',
        items: pick.map(function (m) {
          return { t: m.n, u: 'detail.html', d: cut(m.i, 46) || '暂无简介', meta: (m.c || []).join(' / ') + (m.v && m.v.length ? ' · ' + m.v.slice(0, 2).join(' ') : '') };
        }),
        more: { t: '查看全部 ' + hits.length + ' 个', u: url },
        chips: [p.ver ? '换成 1.18.2 的' : '限定 1.20.1 看看', '看看魔法类']
      };
    }

    /* 4. 模组检索：先看名字对得上的 */
    var rk = p.grams.length ? rank(p) : [];
    var strong = rk.filter(function (x) { return x.nm > 0; }).slice(0, 3);
    if (strong.length) {
      return {
        text: '和「' + (p.kw || p.raw) + '」对得上的是这些：',
        items: modItems(strong),
        more: { t: '在原站搜索「' + (p.kw || p.raw) + '」', u: 'https://search.mcmod.cn/s?key=' + encodeURIComponent(p.kw || p.raw) },
        chips: ['有没有类似的', '按分类筛一下']
      };
    }

    /* 5. 页面导航（短关键词兜底） */
    if (navStrong) return navReply(navStrong);

    /* 6. 名字没有、但简介里提到 */
    var weak = rk.filter(function (x) { return x.s >= 12; }).slice(0, 2);
    if (weak.length) {
      return {
        text: '站内没有名字直接含「' + (p.kw || p.raw) + '」的模组，不过这几个条目的简介里提到了：',
        items: modItems(weak),
        more: { t: '在原站搜索「' + (p.kw || p.raw) + '」', u: 'https://search.mcmod.cn/s?key=' + encodeURIComponent(p.kw || p.raw) },
        chips: ['换个说法找找', '按分类筛一下']
      };
    }

    /* 6. 兜底 */
    return {
      text: '站内没找到和「' + cut(p.kw || p.raw, 20) + '」直接对得上的收录。我不瞎编，给你两个入口自己找：',
      items: [
        { t: '站内模组搜索', u: 'modlist.html?key=' + encodeURIComponent(p.kw || p.raw), d: '在 ' + TOTAL + ' 个模组里按关键词查找' },
        { t: '原站全文搜索 ↗', u: 'https://search.mcmod.cn/s?key=' + encodeURIComponent(p.kw || p.raw), d: 'mcmod.cn 全站搜索' }
      ],
      chips: ['1.20 有什么科技模组', '合成表在哪']
    };
  }

  /* ---------------- 界面 ---------------- */
  var CSS = '' +
    '#mcAiBall{position:fixed;right:26px;bottom:26px;width:54px;height:54px;border:0;border-radius:50%;cursor:pointer;z-index:9000;' +
    'background:linear-gradient(145deg,#82c94a,#5a9f2b);box-shadow:0 8px 22px rgba(90,160,44,.35);display:flex;align-items:center;justify-content:center;' +
    'transition:transform .22s ease,box-shadow .22s ease}' +
    '#mcAiBall:hover{transform:translateY(-2px) scale(1.05);box-shadow:0 12px 26px rgba(90,160,44,.45)}' +
    '#mcAiBall svg{width:26px;height:26px;fill:#fff;transition:transform .25s ease}' +
    '#mcAiBall.on svg{transform:rotate(45deg)}' +
    '#mcAiPanel{position:fixed;right:26px;bottom:92px;width:382px;height:548px;max-height:calc(100vh - 120px);z-index:9001;' +
    'background:#fff;border-radius:16px;box-shadow:0 20px 52px rgba(20,40,10,.22);display:flex;flex-direction:column;overflow:hidden;' +
    'opacity:0;transform:translateY(14px) scale(.97);pointer-events:none;transition:opacity .22s ease,transform .22s ease;' +
    'font:13px/1.7 -apple-system,"Microsoft YaHei","PingFang SC",sans-serif;color:#2c3328}' +
    '#mcAiPanel.on{opacity:1;transform:none;pointer-events:auto}' +
    '#mcAiPanel *{box-sizing:border-box}' +
    '.mcai-hd{display:flex;align-items:center;gap:10px;padding:13px 14px;background:linear-gradient(135deg,#5f9f2e,#79bd44);color:#fff;flex:0 0 auto}' +
    '.mcai-hd b{font-size:14px;font-weight:600;letter-spacing:.3px}' +
    '.mcai-hd i{display:block;font-style:normal;font-size:11.5px;opacity:.86;margin-top:1px}' +
    '.mcai-dot{width:7px;height:7px;border-radius:50%;background:#c8f0a0;box-shadow:0 0 0 3px rgba(255,255,255,.22)}' +
    '.mcai-x{margin-left:auto;width:26px;height:26px;border:0;border-radius:7px;background:rgba(255,255,255,.16);color:#fff;font-size:15px;cursor:pointer;line-height:1}' +
    '.mcai-x:hover{background:rgba(255,255,255,.3)}' +
    '.mcai-bd{flex:1;overflow-y:auto;padding:14px 14px 6px;background:#f6f9f3;scroll-behavior:smooth}' +
    '.mcai-bd::-webkit-scrollbar{width:6px}.mcai-bd::-webkit-scrollbar-thumb{background:#cddcc2;border-radius:3px}' +
    '.mcai-m{margin-bottom:12px;display:flex;gap:8px}' +
    '.mcai-m.u{justify-content:flex-end}' +
    '.mcai-bub{max-width:86%;padding:9px 12px;border-radius:12px;white-space:pre-wrap;word-break:break-word;' +
    'animation:mcaiIn .26s ease both}' +
    '@keyframes mcaiIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}' +
    '.mcai-m.b .mcai-bub{background:#fff;border:1px solid #e6eee0;border-top-left-radius:4px;box-shadow:0 1px 2px rgba(60,90,40,.04)}' +
    '.mcai-m.u .mcai-bub{background:#5f9f2e;color:#fff;border-top-right-radius:4px}' +
    '.mcai-bar{display:inline-block;width:7px;height:13px;background:#8ec861;vertical-align:-2px;margin-left:2px;animation:mcaiBlink .9s steps(1) infinite}' +
    '@keyframes mcaiBlink{50%{opacity:0}}' +
    '.mcai-it{display:block;margin-top:8px;padding:8px 10px;border-radius:9px;background:#f7faf4;border:1px solid #e6eee0;text-decoration:none;color:inherit;transition:.16s}' +
    '.mcai-it:hover{background:#eef6e7;border-color:#cfe4be;transform:translateX(2px)}' +
    '.mcai-it b{display:block;font-size:12.5px;color:#3d7a1c;font-weight:600}' +
    '.mcai-it span{display:block;font-size:12px;color:#66735e;margin-top:2px}' +
    '.mcai-it em{display:block;font-style:normal;font-size:11px;color:#9aa792;margin-top:3px}' +
    '.mcai-more{display:inline-block;margin-top:9px;font-size:12px;color:#4f8c26;border-bottom:1px dashed #a9cd8c;text-decoration:none}' +
    '.mcai-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}' +
    '.mcai-chip{padding:4px 10px;border-radius:20px;border:1px solid #d5e4c8;background:#fff;color:#4f7a33;font-size:12px;cursor:pointer;transition:.16s}' +
    '.mcai-chip:hover{background:#eaf4e2;border-color:#b5d69b;color:#3d6b22}' +
    '.mcai-typing{display:inline-flex;gap:4px;padding:2px 0}' +
    '.mcai-typing i{width:6px;height:6px;border-radius:50%;background:#a9c894;animation:mcaiBounce 1s infinite}' +
    '.mcai-typing i:nth-child(2){animation-delay:.15s}.mcai-typing i:nth-child(3){animation-delay:.3s}' +
    '@keyframes mcaiBounce{0%,60%,100%{transform:none;opacity:.5}30%{transform:translateY(-4px);opacity:1}}' +
    '.mcai-ft{flex:0 0 auto;border-top:1px solid #eaf0e4;background:#fff;padding:10px 12px;display:flex;gap:8px;align-items:center}' +
    '.mcai-ft input{flex:1;border:1px solid #e2ebdb;background:#f8faf6;border-radius:10px;padding:9px 11px;font-size:13px;outline:none;color:#2c3328;font-family:inherit}' +
    '.mcai-ft input:focus{border-color:#a9cf8c;background:#fff;box-shadow:0 0 0 3px rgba(140,200,97,.14)}' +
    '.mcai-send{width:34px;height:34px;border:0;border-radius:10px;background:#5f9f2e;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;flex:0 0 auto}' +
    '.mcai-send:hover{background:#4f8b23}.mcai-send svg{width:16px;height:16px;fill:#fff}' +
    '@media (max-width:560px){#mcAiPanel{right:12px;left:12px;width:auto;bottom:82px;height:68vh}#mcAiBall{right:16px;bottom:16px;width:50px;height:50px}}' +
    '@media (prefers-reduced-motion:reduce){#mcAiPanel,#mcAiBall,.mcai-bub{transition:none!important;animation:none!important}}';

  var BALL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l1.9 4.6 4.9.5-3.7 3.3 1.1 4.8L12 13.3l-4.2 2.5 1.1-4.8L5.2 7.7l4.9-.5z"/><path d="M4.5 18.2h15v1.6h-15z" opacity=".55"/></svg>';
  var SEND_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20.5l18-8.5L3 3.5l.01 6.6L15 12 3.01 13.9z"/></svg>';

  function build() {
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    var ball = document.createElement('button');
    ball.id = 'mcAiBall';
    ball.type = 'button';
    ball.title = '百科小助手';
    ball.setAttribute('aria-label', '打开百科小助手');
    ball.innerHTML = BALL_SVG;
    document.body.appendChild(ball);

    var panel = document.createElement('section');
    panel.id = 'mcAiPanel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '百科小助手');
    panel.innerHTML =
      '<div class="mcai-hd"><span class="mcai-dot"></span><div><b>百科小助手</b>' +
      '<i>基于站内 ' + TOTAL + ' 个模组资料 · 离线可用</i></div>' +
      '<button class="mcai-x" type="button" aria-label="关闭">×</button></div>' +
      '<div class="mcai-bd" id="mcaiBd"></div>' +
      '<form class="mcai-ft" id="mcaiFt"><input id="mcaiIn" type="text" autocomplete="off" ' +
      'placeholder="问点什么，比如「1.20 有什么科技模组」" aria-label="输入问题">' +
      '<button class="mcai-send" type="submit" aria-label="发送">' + SEND_SVG + '</button></form>';
    document.body.appendChild(panel);

    var bd = panel.querySelector('#mcaiBd');
    var input = panel.querySelector('#mcaiIn');
    var form = panel.querySelector('#mcaiFt');

    function toBottom() { bd.scrollTop = bd.scrollHeight; }
    function open() {
      panel.classList.add('on');
      ball.classList.add('on');
      if (!bd.children.length) hello();
      setTimeout(function () { input.focus(); }, 120);
    }
    function close() {
      panel.classList.remove('on');
      ball.classList.remove('on');
    }
    ball.addEventListener('click', function () {
      panel.classList.contains('on') ? close() : open();
    });
    panel.querySelector('.mcai-x').addEventListener('click', close);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel.classList.contains('on')) close();
    });

    function welcome() {
      addBot('你好，我是百科小助手。可以问我「1.20 有什么科技模组」「机械动力怎么样」「合成表在哪」。',
        null, ['1.20 有什么科技模组', '机械动力怎么样', '合成表在哪']);
    }
    function hello() { welcome(); }

    function addUser(text) {
      var m = document.createElement('div');
      m.className = 'mcai-m u';
      m.innerHTML = '<div class="mcai-bub">' + esc(text) + '</div>';
      bd.appendChild(m);
      toBottom();
    }

    function typingBubble() {
      var m = document.createElement('div');
      m.className = 'mcai-m b';
      m.innerHTML = '<div class="mcai-bub"><span class="mcai-typing"><i></i><i></i><i></i></span></div>';
      bd.appendChild(m);
      toBottom();
      return m;
    }

    function addBot(text, items, chips, more) {
      var m = typingBubble();
      var bub = m.querySelector('.mcai-bub');
      setTimeout(function () {
        bub.innerHTML = '';
        var span = document.createElement('span');
        bub.appendChild(span);
        var bar = document.createElement('span');
        bar.className = 'mcai-bar';
        bub.appendChild(bar);
        var i = 0, step = text.length > 140 ? 4 : text.length > 70 ? 2 : 1;
        var timer = setInterval(function () {
          i += step;
          span.textContent = text.slice(0, i);
          toBottom();
          if (i >= text.length) {
            clearInterval(timer);
            bar.remove();
            renderExtra(bub, items, more, chips);
          }
        }, 22);
      }, 340);
    }

    function renderExtra(bub, items, more, chips) {
      (items || []).forEach(function (it, idx) {
        var a = document.createElement('a');
        a.className = 'mcai-it';
        a.href = it.u;
        if (/^https?:/.test(it.u)) { a.target = '_blank'; a.rel = 'noopener'; }
        a.style.animation = 'mcaiIn .3s ease both';
        a.style.animationDelay = (idx * 50) + 'ms';
        a.innerHTML = '<b>' + esc(it.t) + '</b>' +
          (it.d ? '<span>' + esc(it.d) + '</span>' : '') +
          (it.meta ? '<em>' + esc(it.meta) + '</em>' : '');
        bub.appendChild(a);
      });
      if (more) {
        var l = document.createElement('a');
        l.className = 'mcai-more';
        l.href = more.u;
        if (/^https?:/.test(more.u)) { l.target = '_blank'; l.rel = 'noopener'; }
        l.textContent = more.t + ' →';
        bub.appendChild(l);
      }
      if (chips && chips.length) {
        var box = document.createElement('div');
        box.className = 'mcai-chips';
        chips.forEach(function (c) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'mcai-chip';
          b.textContent = c;
          b.addEventListener('click', function () { ask(c); });
          box.appendChild(b);
        });
        bub.appendChild(box);
      }
      toBottom();
    }

    function ask(text) {
      text = String(text || '').trim();
      if (!text) return;
      addUser(text);
      input.value = '';

      var tip = typingBubble(), done = false;
      function finish(r) {
        if (done) return;
        done = true;
        if (tip && tip.parentNode) tip.parentNode.removeChild(tip);
        addBot(r.text, r.items, r.chips, r.more);
      }
      function local() {
        var r;
        try { r = reply(text); } catch (e) { r = { text: '我这边出了点小问题，换个问法再试试。' }; }
        finish(r);
      }

      /* 先问后端大模型；后端没起或没配 Key 时回落本地规则引擎 */
      if (!window.fetch) { local(); return; }
      var timer = setTimeout(local, 15000);
      try {
        fetch('http://127.0.0.1:5000/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text, history: hist.slice(-6) })
        }).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) {
            clearTimeout(timer);
            var d = j && j.data;
            if (d && d.reply) {
              hist.push({ role: 'user', content: text });
              hist.push({ role: 'assistant', content: d.reply });
              finish({ text: d.reply, items: [], chips: [], more: null });
            } else { local(); }
          }).catch(function () { clearTimeout(timer); local(); });
      } catch (e) { clearTimeout(timer); local(); }
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      ask(input.value);
    });

    // 首次进入自动展开一次（仅本会话）
    try {
      if (!sessionStorage.getItem('mcai_seen')) {
        sessionStorage.setItem('mcai_seen', '1');
        setTimeout(open, 1200);
      }
    } catch (e) { }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();