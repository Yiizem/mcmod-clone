# -*- coding: utf-8 -*-
"""大模型调用 / 无 Key 时回落站内检索

学号：24001010430  姓名：孟思颐佳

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


def _local_reply(q, conn):
    """无 Key 回落：检索 SQLite 的模组名/简介"""
    like = '%' + q + '%'
    rows = conn.execute(
        'SELECT id,name,ename,intro,cats,vers FROM mods '
        'WHERE name LIKE ? OR ename LIKE ? OR intro LIKE ? ORDER BY id LIMIT 3',
        (like, like, like)).fetchall()
    if rows:
        parts = ['站内检索到 %d 个相关模组：' % len(rows)]
        for r in rows:
            cats = json.loads(r['cats'] or '[]')
            parts.append('· %s（%s）分类：%s —— %s' % (
                r['name'], r['ename'] or '—', '/'.join(cats) or '未分类',
                (r['intro'] or '暂无简介')[:40]))
        parts.append('点开详情：detail.html?id=%d' % rows[0]['id'])
        return '\n'.join(parts), 'local'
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