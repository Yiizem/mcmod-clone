# -*- coding: utf-8 -*-
"""SQLite 连接与建表 / 首次导入种子数据

学号：24001010430  姓名：孟思颐佳  日期：2026-12-10
"""
import hashlib
import io
import json
import os
import random
import sqlite3
from datetime import datetime, timedelta

BASE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE, 'data', 'mcmod.db')
SCHEMA_PATH = os.path.join(BASE, 'schema.sql')
DATA_DIR = os.path.join(os.path.dirname(BASE), 'assets', 'data')


def connect():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA foreign_keys = ON')
    return conn


def init_schema():
    conn = connect()
    with io.open(SCHEMA_PATH, encoding='utf-8') as f:
        conn.executescript(f.read())
    conn.commit()
    return conn


# ---------- 密码 ----------
def make_password(pwd, salt=None):
    salt = salt or os.urandom(8).hex()
    h = hashlib.pbkdf2_hmac('sha256', pwd.encode('utf-8'), salt.encode('utf-8'), 120000).hex()
    return h, salt


def check_password(pwd, pwd_hash, salt):
    h, _ = make_password(pwd, salt)
    return h == pwd_hash


# ---------- 种子 ----------
def seed(conn):
    n = conn.execute('SELECT COUNT(*) c FROM mods').fetchone()['c']
    if n:
        return False

    mods = json.load(io.open(os.path.join(DATA_DIR, 'modlist.json'), encoding='utf-8'))
    conn.executemany(
        'INSERT OR REPLACE INTO mods(id,name,ename,intro,cover,cats,vers,items) VALUES(?,?,?,?,?,?,?,?)',
        [(m['id'], m.get('name', ''), m.get('ename', ''), m.get('intro', ''), m.get('cover', ''),
          json.dumps(m.get('cats') or [], ensure_ascii=False),
          json.dumps(m.get('vers') or [], ensure_ascii=False),
          json.dumps(m.get('items') or [], ensure_ascii=False)) for m in mods])

    cats = ['冒险', '农业', '实用', '科技', '装饰', '辅助', '魔法', '魔改', 'LIB']
    conn.executemany('INSERT OR IGNORE INTO categories(name,sort) VALUES(?,?)',
                     [(c, i) for i, c in enumerate(cats)])

    # 账号：admin / 123456 ，student / 123456
    for name, role in (('admin', 'admin'), ('student', 'user')):
        h, s = make_password('123456')
        conn.execute('INSERT OR IGNORE INTO users(username,pwd_hash,salt,role) VALUES(?,?,?,?)',
                     (name, h, s, role))

    # 后台内容：取材 admin_posts.json
    ap = json.load(io.open(os.path.join(DATA_DIR, 'admin_posts.json'), encoding='utf-8'))
    for p in ap:
        conn.execute('INSERT INTO posts(title,type,author,status,created_at) VALUES(?,?,?,?,?)',
                     (p['title'], p.get('type', '帖子'), p.get('author', ''), p.get('status', 'ok'),
                      p.get('date', '') + ' 10:00:00'))

    # 短评：真实两条 + 近 6 个月随机补齐（仪表盘趋势图用）
    rnd = random.Random(20261209)
    detail = json.load(io.open(os.path.join(DATA_DIR, 'detail.json'), encoding='utf-8'))
    authors = ['AlexAlpha', 'QQ酱375979', 'Logic_530', '末影公民', '小麦LogicWheat', 'MatterStream',
               '标杆Hyucen', 'RedStone_9', '苦力怕的忧伤', 'MekanismFan', '籽岷の粉', 'Glacio']
    texts = ['管线接线教程很实用，建议补一段转速配比的说明。', '和 AE2 联动做自动合成很舒服，就是前期齿轮材料有点肝。',
             '1.20.1 版本稳定，服务器跑了半年没崩过。', '动态结构做电梯真的香，就是帧数掉得厉害。',
             '求一个黄铜自动化的思路，卡在电子管这一步了。', '整合包里必备，百科资料也很全。',
             '合成表里的干海带方案太妙了，一直没发现。', '希望作者尽快适配新版，等得花儿都谢了。',
             '美术风格统一，和原版几乎无缝。', '教程区那篇思思索引写得很清楚，推荐。',
             '齿轮箱的传动比看得我头大，有没有速查表。', '已经入库，服务器 30 人无压力。']
    now = datetime(2026, 12, 9, 15, 0, 0)
    for i in range(72):
        days = rnd.randint(0, 178)
        t = (now - timedelta(days=days)).strftime('%Y-%m-%d %H:%M:%S')
        conn.execute('INSERT INTO comments(mod_id,author,text,status,created_at) VALUES(?,?,?,?,?)',
                     (2021, rnd.choice(authors), rnd.choice(texts),
                      rnd.choice(['ok', 'ok', 'ok', 'pending', 'reject']), t))
    for c in detail.get('comments', []):
        conn.execute('INSERT INTO comments(mod_id,author,text,status,created_at) VALUES(?,?,?,?,?)',
                     (2021, c['author'], c['text'], 'ok', now.strftime('%Y-%m-%d %H:%M:%S')))

    conn.commit()
    return True


def ensure_ready():
    conn = init_schema()
    seeded = seed(conn)
    return conn, seeded


if __name__ == '__main__':
    conn, seeded = ensure_ready()
    print('DB:', DB_PATH, '| seeded:', seeded)
    for t in ('mods', 'users', 'comments', 'posts', 'categories'):
        print(' ', t, conn.execute('SELECT COUNT(*) c FROM %s' % t).fetchone()['c'])