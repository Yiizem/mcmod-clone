# -*- coding: utf-8 -*-
"""大模型调用 / 无 Key 时回落站内检索

学号：24001010430  姓名：孟思颐佳  日期：2026-12-10

配置方式（任选其一）：
1. 项目根 .env：
       LLM_API_KEY=sk-xxx
       LLM_BASE_URL=https://api.deepseek.com/v1     # 任意 OpenAI 兼容端点
       LLM_MODEL=deepseek-chat
2. 系统环境变量同名项。

未配置 Key 时不做外网请求，直接走本地 SQLite 的模组检索，保证离线可用。
"""
import json
import os
import re

import requests

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_PATH = os.path.join(BASE, '.env')

SYSTEM_PROMPT = (
    '你是「MC百科」复刻站的站内助手。只用简体中文回答，语气像老玩家。'
    '站点收录了 382 个 Minecraft 模组的列表级资料，其中「机械动力 Create」收录了完整的'
    '物品、合成表、更新日志。回答模组相关问题时优先给出站内可点的相对链接，例如 '
    'detail.html?id=2021、modlist.html?cat=科技、modlist.html?mcver=1.20。'
    '不确定的内容直接说「站内没有收录」，不要编造数据。回答控制在 150 字以内。'
)


def load_env():
    conf = {}
    if os.path.exists(ENV_PATH):
        with open(ENV_PATH, encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith('#') or '=' not in line:
                    continue
                k, v = line.split('=', 1)
                conf[k.strip()] = v.strip().strip('"').strip("'")
    for k in ('LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL'):
        if os.environ.get(k):
            conf[k] = os.environ[k]
    return conf


def llm_enabled():
    return bool(load_env().get('LLM_API_KEY'))


def _parse_intent(q, conn):
    """从提问里抽出版本号与分类名，支撑「1.20 有什么科技模组」这类筛选问法"""
    ver = None
    m = re.search(r'(1\.\d{1,2}(?:\.\d{1,2})?)', q)
    if m:
        ver = m.group(1)
    cat = None
    try:
        cats = [r[0] for r in conn.execute('SELECT name FROM categories')]
    except Exception:
        cats = []
    for c in cats:
        if c and c in q:
            cat = c
            break
    return ver, cat


def _find(q, conn, where, args, limit=3):
    sql = ('SELECT id,name,ename,intro,cats,vers FROM mods'
           + (' WHERE ' + ' AND '.join(where) if where else '')
           + ' ORDER BY id LIMIT %d' % limit)
    return conn.execute(sql, args).fetchall()


def _fmt(rows, tail=''):
    parts = ['站内检索到 %d 个相关模组：' % len(rows)]
    for r in rows:
        cats = json.loads(r['cats'] or '[]')
        parts.append('· %s（%s）分类：%s —— %s' % (
            r['name'], r['ename'] or '—', '/'.join(cats) or '未分类',
            (r['intro'] or '暂无简介')[:40]))
    parts.append(tail or ('点开详情：detail.html?id=%d' % rows[0]['id']))
    return '\n'.join(parts)


def _local_reply(q, conn):
    """无 Key 回落：先按「版本 / 分类」筛选，再按关键词检索 SQLite"""
    ver, cat = _parse_intent(q, conn)

    # 1) 版本 / 分类筛选
    if ver or cat:
        where, args = [], []
        if cat:
            where.append('cats LIKE ?')
            args.append('%%%s%%' % cat)
        if ver:
            where.append('vers LIKE ?')
            args.append('%%"%s%%' % ver)
        rows = _find(q, conn, where, args, 5)
        if rows:
            total = conn.execute(
                'SELECT COUNT(*) c FROM mods'
                + (' WHERE ' + ' AND '.join(where) if where else ''), args).fetchone()['c']
            link = 'modlist.html'
            qs = []
            if cat:
                qs.append('cat=' + cat)
            if ver:
                qs.append('mcver=' + ver)
            if qs:
                link += '?' + '&'.join(qs)
            desc = ' / '.join([x for x in [ver, cat] if x])
            tail = '共 %d 个符合「%s」，全部列表：%s' % (total, desc, link)
            return _fmt(rows, tail), 'local'

    # 2) 整句关键词
    rows = _find(q, conn, ['name LIKE ? OR ename LIKE ? OR intro LIKE ?'],
                 ['%' + q + '%'] * 3)
    if rows:
        return _fmt(rows), 'local'

    # 3) 去掉口语疑问词后再试（「机械动力怎么样」→「机械动力」）
    core = q
    for suf in ('怎么样', '好不好', '是什么', '在哪里', '在哪', '有哪些', '有什么',
                '推荐', '怎么', '吗', '呢', '的', '？', '?', '。'):
        core = core.replace(suf, '')
    core = core.strip()
    if core and core != q:
        rows = _find(core, conn, ['name LIKE ? OR ename LIKE ?'], ['%' + core + '%'] * 2)
        if rows:
            return _fmt(rows), 'local'

    # 4) 页面导航
    nav = {
        '合成表': ('detail.html?id=2021', '机械动力详情页的「合成表」分区'),
        '服务器': ('servers.html', '找服玩页面'),
        '整合包': ('modpacks.html', '整合包检索页面'),
        '教程': ('index.html', '首页的教程帖列表'),
        '个人': ('profile.html', '个人中心'),
        '后台': ('admin.html', '后台管理（需管理员登录）'),
        '登录': ('login.html', '入驻页'),
        '注册': ('register.html', '注册页'),
        '排行榜': ('index.html', '首页的贡献榜模块'),
    }
    for k, (url, desc) in nav.items():
        if k in q:
            return ('相关内容在 %s（%s）。需要我按分类或版本筛模组，'
                    '直接说「1.20 的科技模组」这类问法就行。' % (url, desc)), 'local'

    # 5) 逐词匹配名称
    words = [w for w in re.split(r'[\s,，。？?的了吗呢]+', q) if len(w) >= 2]
    for w in words[:3]:
        rows = _find(w, conn, ['name LIKE ? OR ename LIKE ?'], ['%' + w + '%'] * 2)
        if rows:
            return _fmt(rows), 'local'

    return ('站内暂时没有匹配「%s」的资料。可以试试 modlist.html 的筛选，'
            '或到原站 www.mcmod.cn 全文搜索。' % q[:20]), 'local'


def reply(question, history, conn):
    conf = load_env()
    key = conf.get('LLM_API_KEY')
    if not key:
        return _local_reply(question, conn)

    base = (conf.get('LLM_BASE_URL') or 'https://api.openai.com/v1').rstrip('/')
    model = conf.get('LLM_MODEL') or 'gpt-4o-mini'
    msgs = [{'role': 'system', 'content': SYSTEM_PROMPT}]
    for h in (history or [])[-6:]:
        if h.get('role') in ('user', 'assistant') and h.get('content'):
            msgs.append({'role': h['role'], 'content': str(h['content'])[:500]})
    msgs.append({'role': 'user', 'content': question})

    try:
        r = requests.post(base + '/chat/completions',
                          headers={'Authorization': 'Bearer ' + key,
                                   'Content-Type': 'application/json'},
                          json={'model': model, 'messages': msgs,
                                'temperature': 0.4, 'max_tokens': 400},
                          timeout=25)
        r.raise_for_status()
        text = r.json()['choices'][0]['message']['content'].strip()
        return text, 'llm'
    except Exception:
        text, _ = _local_reply(question, conn)
        return text, 'llm-failed-fallback'